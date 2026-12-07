import { createServerFn } from "@tanstack/react-start";
import { countrySchema, languageSchema, type Market, resolveMarket, sameMarket } from "@workspace/config/markets";
import { extractDomain } from "@workspace/lib/citations/domain-categories";
import { rollUpCitationDomains, rollUpCitationUrls, tallyCitations } from "@workspace/lib/citations/rollup";
import { db } from "@workspace/lib/db/db";
import { brands, competitors, prompts, SYSTEM_TAGS } from "@workspace/lib/db/schema";
import { assertAllowed, assertPromptSaveAllowed, decidePromptCap, promptSaveDelta } from "@workspace/lib/entitlements";
import { bucketStart, markPromptRunsDirty } from "@workspace/lib/rollups";
import { computeSystemTags, effectiveTags } from "@workspace/lib/tag-utils";
import { and, desc, eq, or, sql } from "drizzle-orm";
import { z } from "zod";

import { requireAuthSession, requireBrandAccess, requireBrandSession } from "@/lib/auth/helpers";
import { expeditePromptRuns } from "@/lib/expedite-prompts";
import { buildGoogleModule } from "@/lib/google-module";
import { createMultiplePromptJobSchedulers } from "@/lib/job-scheduler";
import { customRangeEnd, lookbackSchema } from "@/lib/lookback";
import {
	getPromptWebQueryCounts,
	getResponseMatches,
	getResponseSentimentCounts,
	type ResponseSearchScope,
} from "@/lib/postgres-read";
import { groupBy, orderByGroup, variantGroupOf } from "@/lib/prompt-variants";
import {
	type CitationUrlStats,
	getCitationUrlStats,
	getCompetitorTotals,
	getMentionTotals,
	getPerPromptCitationTotals,
	getPerPromptRunStats,
	getPromptsFirstEvaluatedAt,
	type PerPromptRunStats,
} from "@/lib/rollup-read";
import { promptsGainingPremium } from "@/lib/run-config-changes";
import { responseSortSchema, sentimentFilterSchema } from "@/lib/sentiment";
import { isRedditDomain, summarizeSubreddits } from "@/lib/subreddits";
import { getTimezoneLookbackRange, resolveTimezone } from "@/lib/timezone-utils";
import { resolveBrandLookbackDays } from "@/server/brand-window";
import { promptLanguageDetector } from "@/server/prompt-language";
import { settleVariantParents } from "@/server/prompt-parents";
import { parentsForInserts, planPromptSave } from "@/server/prompt-save";
import { toResponse } from "@/server/responses";

export const getPromptMetadataFn = createServerFn({ method: "GET" })
	.validator(z.object({ brandId: z.string(), promptId: z.string() }))
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);

		const prompt = await db.query.prompts.findFirst({
			where: and(eq(prompts.id, data.promptId), eq(prompts.brandId, data.brandId)),
		});

		if (!prompt) {
			return null;
		}

		let nextRunAt: string | null = null;
		try {
			const result = await db.execute(sql`
				SELECT start_after
				FROM pgboss.job
				WHERE name = 'process-prompt'
				  AND state IN ('created', 'retry')
				  AND (data->>'promptId') = ${data.promptId}
				  AND start_after > NOW()
				ORDER BY start_after ASC
				LIMIT 1
			`);
			const row = result.rows?.[0] as { start_after?: string } | undefined;
			if (row?.start_after) {
				nextRunAt = new Date(row.start_after).toISOString();
			}
		} catch {
			// pgboss schema may not exist yet — that's fine
		}

		const [brand] = await db
			.select({ country: brands.country, language: brands.language })
			.from(brands)
			.where(eq(brands.id, data.brandId));
		if (!brand) return null;

		const variants = await db
			.select({
				id: prompts.id,
				value: prompts.value,
				enabled: prompts.enabled,
				country: prompts.country,
				language: prompts.language,
			})
			.from(prompts)
			.where(
				and(
					eq(prompts.brandId, data.brandId),
					or(eq(prompts.id, variantGroupOf(prompt)), eq(prompts.parentId, variantGroupOf(prompt))),
				),
			)
			.orderBy(sql`${prompts.parentId} IS NOT NULL`, prompts.createdAt, prompts.id);

		return {
			id: prompt.id,
			brandId: prompt.brandId,
			value: prompt.value,
			enabled: prompt.enabled,
			tags: prompt.tags || [],
			systemTags: prompt.systemTags || [],
			nextRunAt,
			market: resolveMarket(prompt, brand),
			/** Every wording of this question, this one included: the parent, then its variants oldest first. */
			variants: variants.map(({ country, language, ...variant }) => ({
				...variant,
				market: resolveMarket({ country, language }, brand),
			})),
		};
	});

function summarizePrompt(
	prompt: {
		id: string;
		value: string;
		enabled: boolean;
		createdAt: Date;
		tags: string[] | null;
		systemTags: string[] | null;
	},
	stats: PerPromptRunStats | undefined,
	firstEvaluatedAt: string | Date | null | undefined,
	citations: number,
	market: Market,
	variants: { id: string; value: string; market: Market | null }[],
) {
	const totalRuns = stats?.runs ?? 0;
	const ratio = (count: number | undefined) => (totalRuns > 0 ? (count ?? 0) / totalRuns : 0);
	const brandMentionPct = Math.round(ratio(stats?.brand_mentioned_runs) * 100);
	const competitorMentionPct = Math.round(ratio(stats?.competitor_runs) * 100);
	const weightedMentions = (stats?.brand_mentioned_runs ?? 0) * 2 + (stats?.competitor_mentions ?? 0);

	return {
		id: prompt.id,
		value: prompt.value,
		enabled: prompt.enabled,
		createdAt: prompt.createdAt,
		totalRuns,
		citations,
		brandMentionPct,
		competitorMentionPct,
		averageWeightedMentions: totalRuns > 0 ? weightedMentions / totalRuns : 0,
		hasVisibilityData: totalRuns > 0 && (brandMentionPct > 0 || competitorMentionPct > 0),
		lastRunAt: stats?.last_run_date ? new Date(stats.last_run_date) : null,
		firstEvaluatedAt: firstEvaluatedAt ? new Date(firstEvaluatedAt) : null,
		tags: effectiveTags(prompt),
		country: market.country,
		language: market.language,
		/** The other tracked wordings of this question, oldest first, each with its country and language when they differ from this prompt's. */
		variants,
	};
}

type PromptSummary = ReturnType<typeof summarizePrompt>;

function byVisibilityThenName(a: PromptSummary, b: PromptSummary): number {
	const rank = (prompt: PromptSummary) => (prompt.hasVisibilityData ? 1 : prompt.totalRuns === 0 ? 2 : 3);
	const rankA = rank(a);
	if (rankA !== rank(b)) return rankA - rank(b);
	if (rankA === 1 && a.averageWeightedMentions !== b.averageWeightedMentions) {
		return b.averageWeightedMentions - a.averageWeightedMentions;
	}
	return a.value.localeCompare(b.value);
}

export const getPromptsSummaryFn = createServerFn({ method: "GET" })
	.validator(
		z.object({
			brandId: z.string(),
			lookback: lookbackSchema.default("1m"),
			webSearchEnabled: z.string().optional(),
			model: z.string().optional(),
			timezone: z.string().optional(),
		}),
	)
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);

		const [brand] = await db
			.select({ country: brands.country, language: brands.language })
			.from(brands)
			.where(eq(brands.id, data.brandId));
		if (!brand) throw new Error("Brand not found");

		const allPrompts = await db
			.select()
			.from(prompts)
			.where(and(eq(prompts.brandId, data.brandId), eq(prompts.enabled, true)))
			.orderBy(desc(prompts.createdAt));

		const promptIds = allPrompts.map((p) => p.id);

		if (promptIds.length === 0) {
			return { prompts: [], totalPrompts: 0, availableTags: [] };
		}

		const timezone = resolveTimezone(data.timezone, "UTC");
		const { fromDateStr, toDateStr } = getTimezoneLookbackRange(data.lookback, timezone);

		const webSearchEnabled = data.webSearchEnabled != null ? data.webSearchEnabled === "true" : undefined;

		const scope = {
			brandId: data.brandId,
			from: fromDateStr,
			to: toDateStr,
			timezone,
			promptIds,
			model: data.model,
			webSearchEnabled,
		};
		const [summaryData, firstEvaluatedData, citationData] = await Promise.all([
			getPerPromptRunStats(scope),
			getPromptsFirstEvaluatedAt(data.brandId, promptIds),
			getPerPromptCitationTotals(scope),
		]);

		const summaryMap = new Map(summaryData.map((s) => [s.prompt_id, s]));
		const firstEvalMap = new Map(firstEvaluatedData.map((f) => [f.prompt_id, f.first_evaluated_at]));
		const citationsMap = new Map(citationData.map((c) => [c.prompt_id, c.citations]));

		const allUserTags = new Set<string>();

		const groups = groupBy(orderByGroup(allPrompts), variantGroupOf);

		const promptSummaries = allPrompts.map((p) => {
			for (const tag of p.tags || []) allUserTags.add(tag);
			const market = resolveMarket(p, brand);
			const variants = (groups.get(variantGroupOf(p)) ?? [])
				.filter((other) => other.id !== p.id)
				.map((other) => {
					const elsewhere = resolveMarket(other, brand);
					// Named only where it differs, which is what tells a translation from a rewording.
					return {
						id: other.id,
						value: other.value,
						market: sameMarket(elsewhere, market) ? null : elsewhere,
					};
				});
			return summarizePrompt(
				p,
				summaryMap.get(p.id),
				firstEvalMap.get(p.id),
				citationsMap.get(p.id) ?? 0,
				market,
				variants,
			);
		});

		const sortedPrompts = promptSummaries.sort(byVisibilityThenName);

		return {
			prompts: sortedPrompts,
			totalPrompts: promptSummaries.length,
			availableTags: [
				SYSTEM_TAGS.BRANDED,
				SYSTEM_TAGS.UNBRANDED,
				...Array.from(allUserTags)
					.filter((tag) => tag.toLowerCase() !== SYSTEM_TAGS.BRANDED && tag.toLowerCase() !== SYSTEM_TAGS.UNBRANDED)
					.sort(),
			],
		};
	});

const variantSelectionSchema = z.array(z.string()).max(500).optional();

/**
 * The prompts a details page reads: the ones picked out of the prompt's variant
 * group, or the whole group when none are picked.
 */
async function selectedVariants(promptId: string, picked: string[] | undefined) {
	const session = await requireAuthSession();
	const [prompt] = await db
		.select({ id: prompts.id, brandId: prompts.brandId, parentId: prompts.parentId, value: prompts.value })
		.from(prompts)
		.where(eq(prompts.id, promptId))
		.limit(1);
	if (!prompt) throw new Error("Prompt not found");
	await requireBrandAccess(session.user.id, prompt.brandId);

	const groupId = variantGroupOf(prompt);
	const group = await db
		.select({ id: prompts.id, value: prompts.value })
		.from(prompts)
		.where(and(eq(prompts.brandId, prompt.brandId), or(eq(prompts.id, groupId), eq(prompts.parentId, groupId))))
		.orderBy(sql`${prompts.parentId} IS NOT NULL`, prompts.createdAt, prompts.id);
	const wanted = new Set(picked);
	const chosen = group.filter((variant) => wanted.has(variant.id));
	return { brandId: prompt.brandId, selected: chosen.length > 0 ? chosen : group };
}

/** The brand-wide citations view (server/citations.ts), for one prompt. */
function computePromptCitationStats(input: {
	urlStats: CitationUrlStats[];
	promptId: string;
	promptValue: string;
	brandName: string;
	brandDomains: Set<string>;
	competitors: { id: string; name: string }[];
	competitorDomains: Set<string>;
}) {
	const { urlStats } = input;
	if (urlStats.length === 0) return undefined;

	// From the raw rows: the rollup below drops these Google surfaces from the source mix.
	const googleModule = buildGoogleModule(
		urlStats.map((u) => ({
			prompt_id: input.promptId,
			url: u.url,
			domain: u.domain,
			title: u.title,
			count: u.count,
		})),
		input.brandName,
		input.competitors,
		() => input.promptValue,
	);

	const specificUrls = rollUpCitationUrls(urlStats, input.brandDomains, input.competitorDomains);
	const domainDistribution = rollUpCitationDomains(specificUrls);
	const { categoryCounts, totalCitations, pageTypeDistribution } = tallyCitations(specificUrls);
	if (totalCitations === 0) return undefined;

	return {
		totalCitations,
		uniqueDomains: domainDistribution.length,
		categoryCounts,
		domainDistribution,
		specificUrls,
		subreddits: summarizeSubreddits(specificUrls.filter((url) => isRedditDomain(url.domain))),
		pageTypeDistribution,
		googleModule,
	};
}

/** The last `days` up to now, or for a custom range the `days` UTC calendar days ending on `endDate`. */
function promptRunWindow(days: number, endDate?: string): { fromDate: Date; toDate: Date } {
	if (!endDate) {
		const toDate = new Date();
		const fromDate = new Date(toDate);
		fromDate.setDate(fromDate.getDate() - days);
		return { fromDate, toDate };
	}
	const toDate = new Date(`${endDate}T00:00:00Z`);
	toDate.setUTCDate(toDate.getUTCDate() + 1);
	const fromDate = new Date(toDate);
	fromDate.setUTCDate(fromDate.getUTCDate() - days);
	return { fromDate, toDate };
}

export const getPromptStatsFn = createServerFn({ method: "GET" })
	.validator(
		z.object({
			promptId: z.string(),
			variants: variantSelectionSchema,
			lookback: lookbackSchema.default("1w"),
		}),
	)
	.handler(async ({ data }) => {
		const { brandId, selected } = await selectedVariants(data.promptId, data.variants);

		const { fromDate, toDate } = promptRunWindow(
			await resolveBrandLookbackDays(brandId, data.lookback),
			customRangeEnd(data.lookback),
		);
		// A rolling window, like the runs list beside it; the rollups answer it to the quarter hour.
		const scope = {
			brandId: brandId,
			from: bucketStart(fromDate).toISOString(),
			to: toDate.toISOString(),
			timezone: "UTC",
			promptIds: selected.map((variant) => variant.id),
		};
		const [mentionTotals, competitorMentions, brandResult, allCompetitors] = await Promise.all([
			getMentionTotals(scope),
			getCompetitorTotals(scope),
			db.select({ name: brands.name }).from(brands).where(eq(brands.id, brandId)).limit(1),
			db.select({ name: competitors.name }).from(competitors).where(eq(competitors.brandId, brandId)),
		]);

		const mentionStats: { name: string; count: number }[] = [];

		const brandName = brandResult[0]?.name;
		if (brandName) {
			mentionStats.push({ name: brandName, count: mentionTotals.brand_mentioned_runs });
		}

		// Only current competitors, each listed once (two rows can share a name) even when no run named it.
		const mentionsByName = new Map(competitorMentions.map((row) => [row.competitor, row.runs]));
		for (const name of new Set(allCompetitors.map((c) => c.name))) {
			mentionStats.push({ name, count: mentionsByName.get(name) ?? 0 });
		}

		const noMentionCount = mentionTotals.no_mention_runs;
		if (noMentionCount > 0) {
			mentionStats.push({ name: "(no brand mentions)", count: noMentionCount });
		}

		mentionStats.sort((a, b) => (a.count === b.count ? a.name.localeCompare(b.name) : b.count - a.count));

		const [brandInfo, competitorsList] = await Promise.all([
			db
				.select({ name: brands.name, website: brands.website, additionalDomains: brands.additionalDomains })
				.from(brands)
				.where(eq(brands.id, brandId))
				.limit(1),
			db
				.select({ id: competitors.id, name: competitors.name, domains: competitors.domains })
				.from(competitors)
				.where(eq(competitors.brandId, brandId)),
		]);

		const primaryBrandDomain = brandInfo[0] ? extractDomain(brandInfo[0].website) : "";
		const additionalBrandDomains = (brandInfo[0]?.additionalDomains || []).map(extractDomain);
		const brandDomains = new Set([primaryBrandDomain, ...additionalBrandDomains].filter(Boolean));
		const competitorDomains = new Set(competitorsList.flatMap((c) => c.domains.map(extractDomain)).filter(Boolean));

		const urlStats = await getCitationUrlStats(scope);

		const citationStats = computePromptCitationStats({
			urlStats,
			promptId: selected[0].id,
			promptValue: selected[0].value,
			brandName: brandInfo[0]?.name ?? "",
			brandDomains,
			competitors: competitorsList.map((c) => ({ id: c.id, name: c.name })),
			competitorDomains,
		});

		return {
			aggregations: {
				mentionStats,
				citationStats,
				totalRuns: mentionTotals.runs,
			},
		};
	});

export const getPromptRunsFn = createServerFn({ method: "GET" })
	.validator(
		z.object({
			promptId: z.string(),
			variants: variantSelectionSchema,
			page: z.number().optional().default(1),
			limit: z.number().optional().default(10),
			lookback: lookbackSchema.default("1w"),
			sentiment: sentimentFilterSchema.optional(),
			sort: responseSortSchema.default("newest"),
		}),
	)
	.handler(async ({ data }) => {
		const { brandId, selected } = await selectedVariants(data.promptId, data.variants);

		const { fromDate, toDate } = promptRunWindow(
			await resolveBrandLookbackDays(brandId, data.lookback),
			customRangeEnd(data.lookback),
		);
		// The same read as the Responses page, over this prompt and the rolling window beside it.
		const scope: ResponseSearchScope = {
			brandId,
			from: fromDate.toISOString(),
			to: toDate.toISOString(),
			timezone: "UTC",
			promptIds: selected.map((variant) => variant.id),
		};
		const offset = (data.page - 1) * data.limit;
		const [rows, sentimentFilterCounts] = await Promise.all([
			getResponseMatches({ ...scope, sentiment: data.sentiment }, data.limit, offset, data.sort),
			getResponseSentimentCounts(scope),
		]);
		const total = data.sentiment ? sentimentFilterCounts[data.sentiment] : sentimentFilterCounts.all;
		return {
			runs: rows.map(toResponse),
			total,
			/** Before the sentiment filter narrows them. */
			sentimentFilterCounts,
			page: data.page,
			limit: data.limit,
			hasMore: offset + rows.length < total,
		};
	});

export const updatePromptsFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			brandId: z.string(),
			// No .max() here: brands can already be over MAX_PROMPTS. decidePromptCap
			// checks how many rows the save inserts instead.
			prompts: z.array(
				z.object({
					id: z.string().optional(),
					value: z.string(),
					enabled: z.boolean().optional().default(true),
					tags: z.array(z.string()).optional(),
					/**
					 * Premium models to track this prompt on, grounded — one of the org's
					 * premium slots each.
					 */
					premiumModels: z.array(z.string()).optional(),
					/**
					 * On a new prompt: the id of the saved prompt it is a variant of, or a key shared by new
					 * prompts saved together, the first of which becomes the parent of the rest.
					 */
					variantOf: z.uuid().optional(),
					/** Null follows the brand. */
					country: countrySchema.nullable().optional(),
					language: languageSchema.nullable().optional(),
				}),
			),
		}),
	)
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);

		const brand = await db.query.brands.findFirst({
			where: eq(brands.id, data.brandId),
		});
		if (!brand) throw new Error("Brand not found");

		const existingRows = await db
			.select({
				id: prompts.id,
				parentId: prompts.parentId,
				value: prompts.value,
				enabled: prompts.enabled,
				premiumModels: prompts.premiumModels,
				language: prompts.language,
			})
			.from(prompts)
			.where(eq(prompts.brandId, data.brandId));
		const existingIds = new Set(existingRows.map((p) => p.id));
		const existingById = new Map(existingRows.map((p) => [p.id, p]));

		const { updates, inserts } = planPromptSave(data.prompts, existingRows);
		assertAllowed(decidePromptCap(existingRows.length, inserts.length));
		await assertPromptSaveAllowed(brand.organizationId, promptSaveDelta({ updates, inserts }));

		// Detected when a prompt is created and never again, so an edit can't change a language someone settled on.
		const detectLanguage = await promptLanguageDetector(data.brandId);
		const undetected = inserts.map(({ prompt }) => prompt).filter((prompt) => (prompt.language ?? null) === null);
		const detected = new Map(
			await Promise.all(undetected.map(async (prompt) => [prompt, await detectLanguage(prompt.value)] as const)),
		);

		const saved = await db.transaction(async (tx) => {
			for (const { id, prompt, after } of updates) {
				await tx
					.update(prompts)
					.set({
						value: prompt.value,
						enabled: prompt.enabled,
						tags: prompt.tags || [],
						systemTags: computeSystemTags(prompt.value, brand.name, brand.website),
						premiumModels: after.premiumModels,
						...(prompt.country !== undefined ? { country: prompt.country } : {}),
						...(prompt.language !== undefined ? { language: prompt.language } : {}),
					})
					.where(and(eq(prompts.id, id), eq(prompts.brandId, data.brandId)));
			}
			const retexted = updates.filter(({ id, prompt }) => existingById.get(id)?.value !== prompt.value);
			await markPromptRunsDirty(
				tx,
				data.brandId,
				retexted.map(({ id }) => id),
			);

			if (inserts.length > 0) {
				// A millisecond apart in the order submitted, so variants saved together keep that order.
				const savedAt = Date.now();
				const parents = parentsForInserts(
					inserts.map(({ prompt }) => prompt.variantOf),
					existingById,
				);
				await tx.insert(prompts).values(
					inserts.map(({ prompt, after }, index) => ({
						...parents[index],
						brandId: data.brandId,
						createdAt: new Date(savedAt + index),
						value: prompt.value,
						enabled: prompt.enabled,
						tags: prompt.tags || [],
						systemTags: computeSystemTags(prompt.value, brand.name, brand.website),
						premiumModels: after.premiumModels,
						country: prompt.country ?? null,
						language: detected.get(prompt) ?? prompt.language ?? null,
					})),
				);
			}
			await settleVariantParents(tx, data.brandId);

			return tx.query.prompts.findMany({
				where: eq(prompts.brandId, data.brandId),
			});
		});

		const newPromptIds = saved.filter((p) => !existingIds.has(p.id)).map((p) => p.id);
		if (newPromptIds.length > 0) {
			createMultiplePromptJobSchedulers(newPromptIds).catch((err) =>
				console.error("Failed to create job schedulers for new prompts:", err),
			);
		}

		// A grounded target added to a prompt that already runs has no history of
		// its own, so it is due immediately — but the prompt's next job is a whole
		// cadence away, and the customer has just paid for the slot.
		await expeditePromptRuns(promptsGainingPremium(existingById, saved));

		return saved;
	});

export const getPromptWebQueryFn = createServerFn({ method: "GET" })
	.validator(
		z.object({
			brandId: z.string(),
			promptId: z.string(),
			lookback: lookbackSchema.default("1m"),
			model: z.string().optional(),
			timezone: z.string().optional(),
		}),
	)
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);

		const timezone = resolveTimezone(data.timezone, "UTC");
		const range = getTimezoneLookbackRange(data.lookback, timezone);
		const toDateStr = range.toDateStr ?? new Date().toLocaleDateString("en-CA", { timeZone: timezone });
		const fromDateStr = range.fromDateStr;

		const webQueryData = await getPromptWebQueryCounts(
			data.brandId,
			data.promptId,
			fromDateStr,
			toDateStr,
			timezone,
			data.model,
		);

		let webQuery: string | null = null;
		let maxOverallCount = 0;

		for (const row of webQueryData) {
			if (row.query_count > maxOverallCount) {
				maxOverallCount = row.query_count;
				webQuery = row.web_query;
			}
		}

		return { webQuery };
	});
