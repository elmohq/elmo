/** Split from onboarding.ts so a client component importing a server function
 * does not transitively pull in drizzle and pg. */

import { countrySchema, DEFAULT_MARKET, languageSchema } from "@workspace/config/markets";
import { slugify } from "@workspace/lib/app-urls";
import { dedupeAliases, dedupeDomains } from "@workspace/lib/citations/domain-categories";
import { db } from "@workspace/lib/db/db";
import type { DbConnection } from "@workspace/lib/db/db-connection";
import { ensureOrganization } from "@workspace/lib/db/provisioning";
import { brands, competitors, prompts } from "@workspace/lib/db/schema";
import { claimNewBrandSlug, findUnusedBrandSlug } from "@workspace/lib/db/unique-names";
import {
	assertCanAddPrompts,
	assertCompetitorCap,
	getBrandOrganizationId,
	withQuotaLock,
} from "@workspace/lib/entitlements";
import { computeSystemTags, sanitizeUserTags } from "@workspace/lib/tag-utils";
import { count, desc, eq, type SQL } from "drizzle-orm";
import { z } from "zod";
import { aliasesInputSchema } from "@/lib/api/schemas/aliases";
import { createMultiplePromptJobSchedulers } from "@/lib/job-scheduler";
import { detectorFor, type PromptLanguageDetector } from "@/server/prompt-language";

export class BrandConflictError extends Error {
	constructor(public readonly brandId: string) {
		super(`Brand "${brandId}" already exists.`);
		this.name = "BrandConflictError";
	}
}

export class BrandNotFoundError extends Error {
	constructor(public readonly brandId: string) {
		super(`Brand "${brandId}" not found.`);
		this.name = "BrandNotFoundError";
	}
}

const competitorInputSchema = z.object({
	name: z.string().min(1),
	domains: z.array(z.string()).optional().default([]),
	aliases: aliasesInputSchema.optional().default([]),
});

const promptInputSchema = z.object({
	value: z.string().min(1),
	tags: z.array(z.string()).optional().default([]),
	enabled: z.boolean().optional().default(true),
});

type CompetitorInput = z.infer<typeof competitorInputSchema>;
type PromptInput = z.infer<typeof promptInputSchema>;

export const createBrandInputSchema = z.object({
	id: z.string().min(1),
	name: z.string().min(1),
	domains: z.array(z.string()).min(1),
	aliases: aliasesInputSchema.optional(),
	competitors: z.array(competitorInputSchema).optional(),
	prompts: z.array(promptInputSchema).optional(),
	country: countrySchema.optional(),
	language: languageSchema.optional(),
	/** Omitted, an admin key provisions a new organization — the only way to
	 * create one over the API. */
	organizationId: z.string().min(1).optional(),
});

export const updateBrandBodySchema = z.object({
	brandName: z.string().min(1).optional(),
	domains: z.array(z.string()).min(1).optional(),
	aliases: aliasesInputSchema.optional(),
	enabled: z.boolean().optional(),
	country: countrySchema.optional(),
	language: languageSchema.optional(),
});

export const wizardOnboardingInputSchema = z.object({
	brandId: z.string().min(1),
	brandName: z.string().min(1).optional(),
	website: z.string().min(1).optional(),
	additionalDomains: z.array(z.string()).optional(),
	aliases: aliasesInputSchema.optional(),
	competitors: z.array(competitorInputSchema).optional(),
	prompts: z.array(promptInputSchema).optional(),
});

export interface CreateBrandInput {
	id: string;
	name: string;
	website: string;
	additionalDomains?: string[];
	aliases?: string[];
	competitors?: CompetitorInput[];
	prompts?: PromptInput[];
	country?: string;
	language?: string;
	/** Null provisions one named after the brand id, which is right for an admin
	 * key standing up a tenant and wrong inside an existing workspace. */
	organizationId?: string | null;
	conn?: DbConnection;
	afterCommit?: (task: () => Promise<unknown>) => void;
}

export interface UpdateBrandInput {
	brandId: string;
	brandName?: string;
	website?: string;
	additionalDomains?: string[];
	aliases?: string[];
	enabled?: boolean;
	country?: string;
	language?: string;
}

export type WizardOnboardingInput = z.infer<typeof wizardOnboardingInputSchema>;

export interface BrandResult {
	id: string;
	name: string;
	organizationId: string;
	domains: string[];
	aliases: string[];
	enabled: boolean;
	onboarded: boolean;
	enabledModels: string[] | null;
	delayOverrideHours: number | null;
	country: string;
	language: string;
	createdAt: Date;
	updatedAt: Date;
}

function validateAndFormatWebsite(url: string): string {
	const trimmed = url.trim();
	const formatted = trimmed.startsWith("http://") || trimmed.startsWith("https://") ? trimmed : `https://${trimmed}`;
	const parsed = new URL(formatted);
	if (!["http:", "https:"].includes(parsed.protocol)) {
		throw new Error("Website URL must use http or https");
	}
	if (!parsed.hostname) {
		throw new Error("Website URL must have a valid hostname");
	}
	return formatted;
}

function hostnameWithoutWww(url: string): string {
	return new URL(url).hostname.replace(/^www\./, "");
}

export function buildBrandResult(row: typeof brands.$inferSelect): BrandResult {
	const websiteHost = hostnameWithoutWww(row.website);
	return {
		id: row.id,
		name: row.name,
		organizationId: row.organizationId,
		domains: [websiteHost, ...row.additionalDomains],
		aliases: row.aliases,
		enabled: row.enabled,
		onboarded: row.onboarded,
		enabledModels: row.enabledModels,
		delayOverrideHours: row.delayOverrideHours,
		country: row.country,
		language: row.language,
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
	};
}

export class InvalidDomainsError extends Error {
	constructor(message = "domains: at least one valid domain is required") {
		super(message);
		this.name = "InvalidDomainsError";
	}
}

function splitDomainsForStorage(domains: string[]): { website: string; additionalDomains: string[] } {
	const cleaned = dedupeDomains(domains);
	if (cleaned.length === 0) throw new InvalidDomainsError();
	const [primary, ...rest] = cleaned;
	return { website: `https://${primary}`, additionalDomains: rest };
}

export function apiCreateInputToInternal(input: z.infer<typeof createBrandInputSchema>): CreateBrandInput {
	const { website, additionalDomains } = splitDomainsForStorage(input.domains);
	return {
		id: input.id,
		name: input.name,
		website,
		additionalDomains,
		aliases: input.aliases,
		competitors: input.competitors,
		prompts: input.prompts,
		country: input.country,
		language: input.language,
		organizationId: input.organizationId ?? null,
	};
}

export function apiUpdateInputToInternal(
	brandId: string,
	input: z.infer<typeof updateBrandBodySchema>,
): UpdateBrandInput {
	const result: UpdateBrandInput = {
		brandId,
		brandName: input.brandName,
		aliases: input.aliases,
		enabled: input.enabled,
		country: input.country,
		language: input.language,
	};
	if (input.domains !== undefined) {
		const { website, additionalDomains } = splitDomainsForStorage(input.domains);
		result.website = website;
		result.additionalDomains = additionalDomains;
	}
	return result;
}

async function insertCompetitors(args: {
	brandId: string;
	websiteHost: string;
	source: { name: string; domains: string[]; aliases: string[] }[];
	conn?: DbConnection;
}): Promise<number> {
	if (args.source.length === 0) return 0;
	const conn = args.conn ?? db;

	const existing = await conn.query.competitors.findMany({
		where: eq(competitors.brandId, args.brandId),
	});
	const existingDomains = new Set(existing.flatMap((c) => c.domains));
	const existingNames = new Set(existing.map((c) => c.name));

	// Mentions are counted by name, so a name suggested twice becomes one competitor with both domains.
	const byName = new Map<string, { brandId: string; name: string; domains: string[]; aliases: string[] }>();
	for (const c of args.source) {
		const name = c.name.trim();
		if (existingNames.has(name)) continue;
		const cleaned = dedupeDomains(c.domains).filter((d) => d !== args.websiteHost);
		if (cleaned.length === 0) continue;
		if (cleaned.some((d) => existingDomains.has(d))) continue;
		const merged = byName.get(name);
		byName.set(name, {
			brandId: args.brandId,
			name,
			domains: dedupeDomains([...(merged?.domains ?? []), ...cleaned]),
			aliases: dedupeAliases([...(merged?.aliases ?? []), ...c.aliases]),
		});
	}
	const toInsert = [...byName.values()];
	if (toInsert.length === 0) return 0;

	await assertCompetitorCap(args.brandId, toInsert.length, conn);

	await conn.insert(competitors).values(toInsert);
	return toInsert.length;
}

async function insertPrompts(args: {
	brandId: string;
	brandName: string;
	website: string;
	source: { value: string; tags: string[]; enabled: boolean }[];
	dedupeAgainstExisting: boolean;
	detectLanguage: PromptLanguageDetector;
	conn?: DbConnection;
	/** The brand row may still be uncommitted, so a lookup would find nothing. */
	organizationId?: string;
}): Promise<string[]> {
	if (args.source.length === 0) return [];
	const conn = args.conn ?? db;

	const seen = new Set<string>();
	if (args.dedupeAgainstExisting) {
		const existing = await conn.query.prompts.findMany({
			where: eq(prompts.brandId, args.brandId),
		});
		for (const p of existing) seen.add(p.value.toLowerCase());
	}

	const rows: Array<{
		brandId: string;
		value: string;
		enabled: boolean;
		tags: string[];
		systemTags: string[];
		language: string | null;
	}> = [];
	for (const p of args.source) {
		const value = p.value.trim();
		if (!value) continue;
		const key = value.toLowerCase();
		if (seen.has(key)) continue;
		seen.add(key);
		rows.push({
			brandId: args.brandId,
			value,
			enabled: p.enabled,
			tags: p.tags,
			systemTags: computeSystemTags(value, args.brandName, args.website),
			language: await args.detectLanguage(value),
		});
	}
	if (rows.length === 0) return [];

	const organizationId = args.organizationId ?? (await getBrandOrganizationId(args.brandId));
	await assertCanAddPrompts(organizationId, rows.filter((r) => r.enabled).length, args.conn);

	const inserted = await conn.insert(prompts).values(rows).returning({ id: prompts.id });
	return inserted.map((r) => r.id);
}

export async function createBrand(input: CreateBrandInput): Promise<BrandResult> {
	const formattedWebsite = validateAndFormatWebsite(input.website);
	const websiteHost = hostnameWithoutWww(formattedWebsite);

	const additionalDomains = dedupeDomains(input.additionalDomains ?? []).filter((d) => d !== websiteHost);
	const aliases = dedupeAliases(input.aliases ?? []);

	// One transaction for the whole aggregate: a brand with none of its prompts
	// cannot be retried past BrandConflictError.
	const organizationId = input.organizationId ?? input.id;
	const write = async (tx: DbConnection) => {
		if (!input.organizationId) {
			await ensureOrganization({ id: input.id, name: input.name }, tx);
		}
		const slug = await findUnusedBrandSlug(organizationId, slugify(input.name, "brand"), tx);

		const [inserted] = await tx
			.insert(brands)
			.values({
				id: input.id,
				organizationId,
				name: input.name,
				slug,
				website: formattedWebsite,
				additionalDomains,
				aliases,
				enabled: true,
				onboarded: true,
				...(input.country ? { country: input.country } : {}),
				...(input.language ? { language: input.language } : {}),
			})
			.onConflictDoNothing({ target: brands.id })
			.returning({ id: brands.id });
		if (!inserted) throw new BrandConflictError(input.id);

		await insertCompetitors({
			brandId: input.id,
			websiteHost,
			source: (input.competitors ?? []).map((c) => ({
				name: c.name,
				domains: c.domains ?? [],
				aliases: c.aliases ?? [],
			})),
			conn: tx,
		});

		return await insertPrompts({
			brandId: input.id,
			brandName: input.name,
			website: formattedWebsite,
			source: (input.prompts ?? []).map((p) => ({
				value: p.value,
				tags: sanitizeUserTags(p.tags ?? []),
				enabled: p.enabled ?? true,
			})),
			dedupeAgainstExisting: false,
			detectLanguage: detectorFor({
				language: input.language ?? DEFAULT_MARKET.language,
				names: [input.name, ...aliases, ...(input.competitors ?? []).flatMap((c) => [c.name, ...(c.aliases ?? [])])],
			}),
			conn: tx,
			organizationId,
		});
	};
	const promptIds = input.conn ? await write(input.conn) : await claimNewBrandSlug(() => db.transaction(write));

	// A scheduler for a rolled-back prompt would outlive it, and it queries
	// through the pool.
	const schedule = () => createMultiplePromptJobSchedulers(promptIds);
	if (input.afterCommit) input.afterCommit(schedule);
	else await schedule();

	const refreshed = await (input.conn ?? db).query.brands.findFirst({ where: eq(brands.id, input.id) });
	return buildBrandResult(refreshed!);
}

export async function updateBrand(input: UpdateBrandInput): Promise<BrandResult> {
	const existing = await db.query.brands.findFirst({ where: eq(brands.id, input.brandId) });
	if (!existing) throw new BrandNotFoundError(input.brandId);

	const formattedWebsite = input.website ? validateAndFormatWebsite(input.website) : null;
	const website = formattedWebsite || existing.website;
	const websiteHost = website ? hostnameWithoutWww(website) : null;

	const patch: Partial<typeof brands.$inferInsert> = { updatedAt: new Date() };
	if (input.brandName !== undefined) patch.name = input.brandName;
	if (formattedWebsite !== null) patch.website = formattedWebsite;
	if (input.additionalDomains !== undefined) {
		patch.additionalDomains = dedupeDomains(input.additionalDomains).filter((d) => d !== websiteHost);
	}
	if (input.aliases !== undefined) patch.aliases = dedupeAliases(input.aliases);
	if (input.enabled !== undefined) patch.enabled = input.enabled;
	if (input.country !== undefined) patch.country = input.country;
	if (input.language !== undefined) patch.language = input.language;

	await db.update(brands).set(patch).where(eq(brands.id, input.brandId));
	const refreshed = await db.query.brands.findFirst({ where: eq(brands.id, input.brandId) });
	return buildBrandResult(refreshed!);
}

export async function saveWizardOnboarding(input: WizardOnboardingInput): Promise<BrandResult> {
	await updateBrand({
		brandId: input.brandId,
		brandName: input.brandName,
		website: input.website,
		additionalDomains: input.additionalDomains,
		aliases: input.aliases,
	});

	await db.update(brands).set({ onboarded: true, updatedAt: new Date() }).where(eq(brands.id, input.brandId));

	const existing = await db.query.brands.findFirst({ where: eq(brands.id, input.brandId) });
	if (!existing) throw new BrandNotFoundError(input.brandId);
	const websiteHost = hostnameWithoutWww(existing.website);

	// Both inserts check a usage count first, so they run under one lock: two
	// saves racing each other must not both spend the same last slot.
	const wizardPromptIds = await withQuotaLock(existing.organizationId, async (tx) => {
		await insertCompetitors({
			brandId: input.brandId,
			websiteHost,
			source: (input.competitors ?? []).map((c) => ({
				name: c.name,
				domains: c.domains ?? [],
				aliases: c.aliases ?? [],
			})),
			conn: tx,
		});

		return insertPrompts({
			brandId: input.brandId,
			brandName: existing.name,
			website: existing.website,
			source: (input.prompts ?? []).map((p) => ({
				value: p.value,
				tags: sanitizeUserTags(p.tags ?? []),
				enabled: p.enabled ?? true,
			})),
			dedupeAgainstExisting: true,
			detectLanguage: detectorFor({
				language: existing.language,
				names: [
					existing.name,
					...existing.aliases,
					...(input.competitors ?? []).flatMap((c) => [c.name, ...(c.aliases ?? [])]),
				],
			}),
			conn: tx,
			organizationId: existing.organizationId,
		});
	});
	await createMultiplePromptJobSchedulers(wizardPromptIds);

	const refreshed = await db.query.brands.findFirst({ where: eq(brands.id, input.brandId) });
	return buildBrandResult(refreshed!);
}

export interface ListBrandsFilters {
	limit?: number;
	offset?: number;
	scope?: SQL;
}

export async function listBrands(filters: ListBrandsFilters): Promise<{ data: BrandResult[]; total: number }> {
	const where = filters.scope;
	const [totals] = await db.select({ count: count() }).from(brands).where(where);
	let query = db.select().from(brands).where(where).orderBy(desc(brands.createdAt)).$dynamic();
	if (filters.limit !== undefined) query = query.limit(filters.limit).offset(filters.offset ?? 0);
	const rows = await query;

	return { data: rows.map(buildBrandResult), total: totals?.count ?? 0 };
}
