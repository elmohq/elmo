import { createServerFn } from "@tanstack/react-start";
import { db } from "@workspace/lib/db/db";
import { brands, member, organization, prompts, user } from "@workspace/lib/db/schema";
import { assertCadenceAllowed, getBrandOrganizationId } from "@workspace/lib/entitlements";
import { analyzeBrand } from "@workspace/lib/onboarding";
import { count, desc, eq, ilike, inArray, or } from "drizzle-orm";
import { z } from "zod";
import {
	ADMIN_BRAND_SORTS,
	ADMIN_PLAN_FILTERS,
	ADMIN_SEARCH_MAX_LENGTH,
	ADMIN_STATUS_GROUPS,
} from "@/lib/admin/brand-status";
import { isAdmin, requireAuthSession } from "@/lib/auth/helpers";
import { sendImmediatePromptJob } from "@/lib/job-scheduler";
import { lookbackSchema } from "@/lib/lookback";
import { m } from "@/paraglide/messages";
import {
	expeditePendingJob,
	findLastFinishedJob,
	listAdminBrands,
	loadAdminBrandDetail,
	loadAdminSystemHealth,
	loadAdminTrends,
} from "@/server/admin-core";

async function requireAdmin() {
	const session = await requireAuthSession();
	if (!isAdmin(session)) throw new Error("Unauthorized: Admin access required");
	return session;
}

export const getAdminSystemHealthFn = createServerFn({ method: "GET" }).handler(async () => {
	await requireAdmin();
	return loadAdminSystemHealth();
});

export const getAdminTrendsFn = createServerFn({ method: "GET" })
	.validator(z.object({ lookback: lookbackSchema }))
	.handler(async ({ data }) => {
		await requireAdmin();
		return loadAdminTrends(data.lookback);
	});

export const listAdminBrandsFn = createServerFn({ method: "GET" })
	.validator(
		z.object({
			lookback: lookbackSchema,
			search: z.string().max(ADMIN_SEARCH_MAX_LENGTH),
			group: z.enum(ADMIN_STATUS_GROUPS).nullable(),
			plan: z.enum(ADMIN_PLAN_FILTERS).nullable(),
			sort: z.enum(ADMIN_BRAND_SORTS),
			page: z.number().int().min(0),
		}),
	)
	.handler(async ({ data }) => {
		await requireAdmin();
		return listAdminBrands(data);
	});

export const getAdminBrandDetailFn = createServerFn({ method: "GET" })
	.validator(z.object({ brandId: z.string() }))
	.handler(async ({ data }) => {
		await requireAdmin();
		return loadAdminBrandDetail(data.brandId);
	});

export const updateDelayOverrideFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			brandId: z.string(),
			delayOverrideHours: z.number().int().min(1).nullable(),
		}),
	)
	.handler(async ({ data }) => {
		await requireAdmin();
		await assertCadenceAllowed(await getBrandOrganizationId(data.brandId), data.delayOverrideHours);
		const result = await db
			.update(brands)
			.set({ delayOverrideHours: data.delayOverrideHours, updatedAt: new Date() })
			.where(eq(brands.id, data.brandId))
			.returning();
		if (!result[0]) throw new Error(m.brand_not_found());
		return result[0];
	});

const ADMIN_USERS_PAGE_SIZE = 25;

export interface AdminUser {
	id: string;
	name: string;
	email: string;
	role: string;
	banned: boolean;
	createdAt: string;
	organizations: { id: string; name: string }[];
}

export const listAdminUsersFn = createServerFn({ method: "GET" })
	.validator(z.object({ search: z.string().max(200).default(""), page: z.number().int().min(0).default(0) }))
	.handler(async ({ data }): Promise<{ users: AdminUser[]; total: number; pageSize: number }> => {
		await requireAdmin();
		const term = data.search.trim().replace(/[\\%_]/g, "\\$&");
		const where = term ? or(ilike(user.email, `%${term}%`), ilike(user.name, `%${term}%`)) : undefined;

		const [rows, [totals]] = await Promise.all([
			db
				.select({
					id: user.id,
					name: user.name,
					email: user.email,
					role: user.role,
					banned: user.banned,
					createdAt: user.createdAt,
				})
				.from(user)
				.where(where)
				.orderBy(desc(user.createdAt), user.id)
				.limit(ADMIN_USERS_PAGE_SIZE)
				.offset(data.page * ADMIN_USERS_PAGE_SIZE),
			db.select({ total: count() }).from(user).where(where),
		]);

		const memberships =
			rows.length === 0
				? []
				: await db
						.select({ userId: member.userId, id: organization.id, name: organization.name })
						.from(member)
						.innerJoin(organization, eq(member.organizationId, organization.id))
						.where(
							inArray(
								member.userId,
								rows.map((row) => row.id),
							),
						)
						.orderBy(organization.name);

		return {
			total: totals?.total ?? 0,
			pageSize: ADMIN_USERS_PAGE_SIZE,
			users: rows.map((row) => ({
				id: row.id,
				name: row.name,
				email: row.email,
				role: row.role ?? "user",
				banned: row.banned === true,
				createdAt: row.createdAt.toISOString(),
				organizations: memberships.filter((m) => m.userId === row.id).map(({ id, name }) => ({ id, name })),
			})),
		};
	});

/** The same pipeline as onboarding and `POST /api/v1/tools/analyze`. */
export const adminAnalyzeBrandFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			website: z.string().min(1),
			brandName: z.string().optional(),
			maxCompetitors: z.number().int().min(0).optional(),
			maxPrompts: z.number().int().min(0).optional(),
		}),
	)
	.handler(async ({ data }) => {
		await requireAdmin();
		return analyzeBrand({
			website: data.website,
			brandName: data.brandName,
			maxCompetitors: data.maxCompetitors,
			maxPrompts: data.maxPrompts,
		});
	});

export const runPromptNowFn = createServerFn({ method: "POST" })
	.validator(z.object({ promptId: z.uuid() }))
	.handler(async ({ data }) => {
		await requireAdmin();
		const prompt = await db.query.prompts.findFirst({ where: eq(prompts.id, data.promptId) });
		if (!prompt) throw new Error(m.prompt_no_longer_exists());
		if (!prompt.enabled) throw new Error(m.prompt_is_disabled());
		if (await expeditePendingJob(prompt.id)) return;
		if (!(await sendImmediatePromptJob(prompt.id))) throw new Error(m.could_not_run_prompt());
	});

function formatJobLogs(job: Record<string, any>): string[] {
	/** JSON columns arrive as text or as parsed objects depending on the driver. */
	const pretty = (value: unknown) => {
		try {
			return JSON.stringify(typeof value === "string" ? JSON.parse(value) : value, null, 2);
		} catch {
			return String(value);
		}
	};
	const timestamps: [string, unknown][] = [
		["Created", job.created_on],
		["Started", job.started_on],
		["Completed", job.completed_on],
	];

	return [
		`Job ID: ${job.id}`,
		`Name: ${job.name}`,
		`State: ${job.state}`,
		`Retry count: ${job.retry_count || 0}`,
		...timestamps.filter(([, at]) => at).map(([label, at]) => `${label}: ${new Date(at as string).toISOString()}`),
		...(job.data ? [`Data: ${pretty(job.data)}`] : []),
		...(job.output ? [`${job.state === "failed" ? "Error" : "Output"}: ${pretty(job.output)}`] : []),
	];
}

export const getLastPromptJobFn = createServerFn({ method: "GET" })
	.validator(z.object({ promptId: z.uuid() }))
	.handler(async ({ data }): Promise<string[] | null> => {
		await requireAdmin();
		const job = await findLastFinishedJob(data.promptId);
		return job && formatJobLogs(job);
	});
