import type { Entitlements } from "@workspace/config/entitlements";
import { getModelMeta } from "@workspace/config/models";
import { parseScrapeTargets } from "@workspace/config/scrape-targets";
import { getDefaultDelayHours } from "@workspace/lib/constants";
import { db } from "@workspace/lib/db/db";
import { brands, organization, promptRuns, prompts, rollupPromptRuns, usageEvents } from "@workspace/lib/db/schema";
import { getOrgBillingStates, getOrgEntitlements, type OrgBillingState } from "@workspace/lib/entitlements";
import { RUN_TARGET_QUEUE, SCHEDULE_PROMPTS_QUEUE } from "@workspace/lib/queues/target-jobs";
import {
	computePoolPositions,
	isDue,
	lastRunQueryWindowMs,
	nextAttemptAt,
	OVERDUE_ALERT_GRACE_MS,
	type PromptRunPlan,
	resolveBrandPromptRunPlans,
	slowestIntervalHours,
	type TargetAttempt,
	type TargetPlan,
	targetKey,
	targetOverdueStatus,
} from "@workspace/lib/run-policy";
import { loadAttempts, loadEnabledPromptAttempts, requestRuns } from "@workspace/lib/target-attempts";
import { and, eq, gt, inArray, max, min, type SQL, sql } from "drizzle-orm";
import {
	ADMIN_BRAND_STATUSES,
	type AdminBrandSort,
	type AdminBrandStatus,
	type AdminPlan,
	type AdminPlanFilter,
	type AdminStatusGroup,
	describePlan,
	resolveBrandStatus,
	statusGroup,
} from "@/lib/admin/brand-status";
import { adminDayWindow, condenseDays, type DayWindow, trendStepDays } from "@/lib/admin/trends";
import { wakeScheduler } from "@/lib/job-scheduler";
import type { LookbackPeriod } from "@/lib/lookback";
import { m } from "@/paraglide/messages";

async function rowsOf<T>(query: SQL): Promise<T[]> {
	return (await db.execute(query)).rows as T[];
}

const iso = (value: Date | string | null) => (value === null ? null : new Date(value).toISOString());

async function resolveWindow(lookback: LookbackPeriod): Promise<DayWindow> {
	const [row] = await db.select({ at: min(brands.createdAt) }).from(brands);
	return adminDayWindow(lookback, new Date(), iso(row?.at ?? null)?.slice(0, 10) ?? null);
}

const inWindow = ({ from, to }: DayWindow) => sql`
	${rollupPromptRuns.bucket} >= ${from}::timestamp AT TIME ZONE 'UTC'
	AND ${rollupPromptRuns.bucket} < (${to}::date + 1)::timestamp AT TIME ZONE 'UTC'
`;
const runDay = sql`(${rollupPromptRuns.bucket} AT TIME ZONE 'UTC')::date`;

export interface AdminBrandRow {
	id: string;
	slug: string | null;
	name: string;
	website: string;
	organizationName: string;
	organizationSlug: string;
	delayOverrideHours: number | null;
	defaultCadenceHours: number;
	cadenceHours: number;
	status: AdminBrandStatus;
	plan: AdminPlan | null;
	enabledPrompts: number;
	trackedPrompts: number;
	addedPrompts: number;
	latePrompts: number;
	failingPrompts: number;
	runs: number;
	lastRunAt: string | null;
}

function cadenceOf(entitlements: Entitlements, overrideHours: number | null) {
	if (entitlements.unlimited) {
		const defaultCadenceHours = getDefaultDelayHours();
		return { defaultCadenceHours, cadenceHours: overrideHours ?? defaultCadenceHours };
	}
	const defaultCadenceHours = 24 / Math.max(1, entitlements.standardRunsPerDay ?? 1);
	return { defaultCadenceHours, cadenceHours: Math.max(overrideHours ?? 0, defaultCadenceHours) };
}

type BrandRecord = Pick<
	typeof brands.$inferSelect,
	"id" | "enabled" | "enabledModels" | "delayOverrideHours" | "organizationId"
>;
type PromptRecord = Pick<typeof prompts.$inferSelect, "id" | "brandId" | "createdAt" | "premiumModels">;

function resolvePlans(
	brand: BrandRecord,
	entitlements: Entitlements,
	orgPrompts: PromptRecord[],
	ownPrompts: PromptRecord[],
): Map<string, PromptRunPlan> {
	return resolveBrandPromptRunPlans({
		scrapeTargets: parseScrapeTargets(process.env.SCRAPE_TARGETS),
		defaultDelayHours: getDefaultDelayHours(),
		entitlements,
		orgPrompts,
		brand,
		prompts: brand.enabled ? ownPrompts : [],
	});
}

function groupBy<T>(rows: T[], keyOf: (row: T) => string): Map<string, T[]> {
	const groups = new Map<string, T[]>();
	for (const row of rows) {
		const group = groups.get(keyOf(row));
		if (group) group.push(row);
		else groups.set(keyOf(row), [row]);
	}
	return groups;
}

interface BrandHealth {
	trackedPrompts: number;
	latePrompts: number;
	failingPrompts: number;
	isPastPromptLimit: boolean;
}

async function loadBrandHealth(
	brandRows: BrandRecord[],
	enabledPrompts: PromptRecord[],
	billing: Map<string, OrgBillingState>,
): Promise<Map<string, BrandHealth>> {
	const running = brandRows.filter(
		(brand) => brand.enabled && billing.get(brand.organizationId)?.entitlements.trackingActive,
	);
	const orgByBrand = new Map(running.map((brand) => [brand.id, brand.organizationId]));
	const scheduled = enabledPrompts.filter((prompt) => orgByBrand.has(prompt.brandId));
	const promptsByBrand = groupBy(scheduled, (prompt) => prompt.brandId);
	const promptsByOrg = groupBy(scheduled, (prompt) => orgByBrand.get(prompt.brandId) ?? "");
	const withinLimit = new Set<string>();
	const plans = new Map<string, PromptRunPlan>();
	for (const [orgId, orgPrompts] of promptsByOrg) {
		const { maxPrompts, premiumPool } = (billing.get(orgId) as OrgBillingState).entitlements;
		for (const id of computePoolPositions(orgPrompts, { maxPrompts, premiumPool }).withinPromptPool) {
			withinLimit.add(id);
		}
	}
	for (const brand of running) {
		const { entitlements } = billing.get(brand.organizationId) as OrgBillingState;
		try {
			const orgPrompts = promptsByOrg.get(brand.organizationId) ?? [];
			for (const [id, plan] of resolvePlans(brand, entitlements, orgPrompts, promptsByBrand.get(brand.id) ?? []))
				plans.set(id, plan);
		} catch {
			// The brand's detail shows why its platforms don't resolve.
		}
	}

	const [lastRuns, failing] = await Promise.all([loadRecentRuns(plans), loadFailingPrompts(plans)]);
	const now = Date.now();
	return new Map(
		running.map(({ id }) => {
			const own = promptsByBrand.get(id) ?? [];
			const tracked = own.filter((prompt) => (plans.get(prompt.id)?.targets.length ?? 0) > 0);
			const late = tracked.filter((prompt) => {
				const statuses = targetStatuses(prompt, plans.get(prompt.id)?.targets ?? [], lastRuns, now);
				return Object.values(statuses).some((target) => target.isLate);
			});
			return [
				id,
				{
					trackedPrompts: tracked.length,
					latePrompts: late.length,
					failingPrompts: late.filter((prompt) => failing.has(prompt.id)).length,
					isPastPromptLimit: own.length > 0 && !own.some((prompt) => withinLimit.has(prompt.id)),
				},
			];
		}),
	);
}

const NOT_RUNNING: BrandHealth = { trackedPrompts: 0, latePrompts: 0, failingPrompts: 0, isPastPromptLimit: false };

async function loadBrands() {
	const [brandRows, enabledPrompts] = await Promise.all([
		db
			.select({
				id: brands.id,
				slug: brands.slug,
				name: brands.name,
				website: brands.website,
				enabled: brands.enabled,
				enabledModels: brands.enabledModels,
				delayOverrideHours: brands.delayOverrideHours,
				organizationId: brands.organizationId,
				organizationName: organization.name,
				organizationSlug: organization.slug,
			})
			.from(brands)
			.innerJoin(organization, eq(organization.id, brands.organizationId)),
		db
			.select({
				id: prompts.id,
				brandId: prompts.brandId,
				createdAt: prompts.createdAt,
				premiumModels: prompts.premiumModels,
			})
			.from(prompts)
			.where(eq(prompts.enabled, true)),
	]);
	const billing = await getOrgBillingStates([...new Set(brandRows.map((brand) => brand.organizationId))]);
	return {
		brandRows,
		enabledPrompts,
		billing,
		healthByBrand: await loadBrandHealth(brandRows, enabledPrompts, billing),
	};
}

async function loadBrandRows(window: DayWindow): Promise<AdminBrandRow[]> {
	const [{ brandRows, enabledPrompts, billing, healthByBrand }, runRows, lastRunRows] = await Promise.all([
		loadBrands(),
		db
			.select({ brandId: rollupPromptRuns.brandId, runs: sql<number>`sum(${rollupPromptRuns.runs})::int` })
			.from(rollupPromptRuns)
			.where(inWindow(window))
			.groupBy(rollupPromptRuns.brandId),
		rowsOf<{ brand_id: string; last_run_at: Date | string }>(sql`
			SELECT b.id AS brand_id, max(r.last_run_at) AS last_run_at
			FROM ${brands} b
			CROSS JOIN LATERAL (
				SELECT bucket FROM ${rollupPromptRuns} WHERE brand_id = b.id ORDER BY bucket DESC LIMIT 1
			) latest
			JOIN ${rollupPromptRuns} r ON r.brand_id = b.id AND r.bucket = latest.bucket
			GROUP BY b.id
		`),
	]);
	const promptsByBrand = groupBy(enabledPrompts, (prompt) => prompt.brandId);
	const runsByBrand = new Map(runRows.map((row) => [row.brandId, row.runs]));
	const lastRunByBrand = new Map(lastRunRows.map((row) => [row.brand_id, row.last_run_at]));
	const isAdded = ({ createdAt }: PromptRecord) => {
		const day = createdAt.toISOString().slice(0, 10);
		return day >= window.from && day <= window.to;
	};

	return brandRows.map((brand) => {
		const { entitlements, subscription } = billing.get(brand.organizationId) as OrgBillingState;
		const ownPrompts = promptsByBrand.get(brand.id) ?? [];
		const { isPastPromptLimit, ...health } = healthByBrand.get(brand.id) ?? NOT_RUNNING;
		const status = resolveBrandStatus({
			brandEnabled: brand.enabled,
			enabledPrompts: ownPrompts.length,
			enabledModels: brand.enabledModels,
			isPastPromptLimit,
			entitlements,
			subscriptionStatus: subscription?.status ?? null,
			...health,
		});
		return {
			id: brand.id,
			slug: brand.slug,
			name: brand.name,
			website: brand.website,
			organizationName: brand.organizationName,
			organizationSlug: brand.organizationSlug,
			delayOverrideHours: brand.delayOverrideHours,
			...cadenceOf(entitlements, brand.delayOverrideHours),
			status,
			plan: entitlements.unlimited ? null : describePlan(entitlements, subscription),
			enabledPrompts: ownPrompts.length,
			addedPrompts: ownPrompts.filter(isAdded).length,
			...health,
			runs: runsByBrand.get(brand.id) ?? 0,
			lastRunAt: iso(lastRunByBrand.get(brand.id) ?? null),
		};
	});
}

export interface AdminBrandQuery {
	lookback: LookbackPeriod;
	search: string;
	group: AdminStatusGroup | null;
	plan: AdminPlanFilter | null;
	sort: AdminBrandSort;
	page: number;
}

const ADMIN_BRANDS_PAGE_SIZE = 25;

const newestFirst = (a: string | null, b: string | null) => (b ?? "").localeCompare(a ?? "");
const byName = (a: AdminBrandRow, b: AdminBrandRow) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id);

const COMPARE: Record<AdminBrandSort, (a: AdminBrandRow, b: AdminBrandRow) => number> = {
	status: (a, b) =>
		ADMIN_BRAND_STATUSES.indexOf(a.status) - ADMIN_BRAND_STATUSES.indexOf(b.status) || b.latePrompts - a.latePrompts,
	name: byName,
	prompts: (a, b) => b.enabledPrompts - a.enabledPrompts,
	runs: (a, b) => b.runs - a.runs,
	lastRun: (a, b) => newestFirst(a.lastRunAt, b.lastRunAt),
};

function countGroups(rows: AdminBrandRow[]): Record<AdminStatusGroup, number> {
	const counts = { attention: 0, running: 0, inactive: 0 };
	for (const row of rows) counts[statusGroup(row.status)]++;
	return counts;
}

export interface AdminBrandListRow extends AdminBrandRow {
	runTrend: number[];
}

const RUN_TREND_STEPS = 30;

async function loadRunTrends(brandIds: string[], { from, to }: DayWindow): Promise<Map<string, number[]>> {
	const days = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
	const stepDays = Math.ceil(days / RUN_TREND_STEPS);
	const steps = Math.ceil(days / stepDays);
	const trends = new Map(brandIds.map((id) => [id, Array<number>(steps).fill(0)]));
	if (brandIds.length === 0) return trends;
	const stepsAgo = sql<number>`((${to}::date - ${runDay}) / ${sql.raw(String(stepDays))})::int`;
	const rows = await db
		.select({ brandId: rollupPromptRuns.brandId, stepsAgo, runs: sql<number>`sum(${rollupPromptRuns.runs})::int` })
		.from(rollupPromptRuns)
		.where(and(inArray(rollupPromptRuns.brandId, brandIds), inWindow({ from, to })))
		.groupBy(rollupPromptRuns.brandId, sql`2`);
	for (const row of rows) {
		const trend = trends.get(row.brandId);
		if (trend) trend[steps - 1 - row.stepsAgo] = row.runs;
	}
	return trends;
}

export interface AdminBrandPage {
	rows: AdminBrandListRow[];
	total: number;
	page: number;
	pageSize: number;
	groups: Record<AdminStatusGroup, number>;
}

export async function listAdminBrands(query: AdminBrandQuery): Promise<AdminBrandPage> {
	const window = await resolveWindow(query.lookback);
	const all = await loadBrandRows(window);
	const term = query.search.trim().toLowerCase();
	const matching = all.filter(
		(row) =>
			(!term || [row.name, row.website, row.organizationName].some((text) => text.toLowerCase().includes(term))) &&
			(!query.plan || (row.plan?.key ?? "none") === query.plan),
	);
	const shown = query.group ? matching.filter((row) => statusGroup(row.status) === query.group) : matching;
	const page = Math.min(query.page, Math.max(0, Math.ceil(shown.length / ADMIN_BRANDS_PAGE_SIZE) - 1));
	const start = page * ADMIN_BRANDS_PAGE_SIZE;
	const rows = shown
		.sort((a, b) => COMPARE[query.sort](a, b) || byName(a, b))
		.slice(start, start + ADMIN_BRANDS_PAGE_SIZE);
	const trends = await loadRunTrends(
		rows.map((row) => row.id),
		window,
	);
	return {
		rows: rows.map((row) => ({ ...row, runTrend: trends.get(row.id) ?? [] })),
		total: shown.length,
		page,
		pageSize: ADMIN_BRANDS_PAGE_SIZE,
		groups: countGroups(matching),
	};
}

export interface AdminTrends {
	stepDays: number;
	points: {
		date: string;
		brands: number;
		activeBrands: number;
		enabledPrompts: number;
		disabledPrompts: number;
		runs: number;
	}[];
	totalRuns: number;
	before: { brands: number; activeBrands: number; enabledPrompts: number };
}

const ACTIVE_DAYS = 30;

export async function loadAdminTrends(lookback: LookbackPeriod): Promise<AdminTrends> {
	const { from, to } = await resolveWindow(lookback);
	const start = sql`(${from}::date - 1)`;
	const firstCountedDay = (column: SQL) => sql`greatest((${column} AT TIME ZONE 'UTC')::date, ${start})`;
	const [before, ...points] = await rowsOf<AdminTrends["points"][number]>(sql`
		WITH days AS (
			SELECT ${start} + generate_series(0, ${to}::date - ${start}) AS day
		),
		new_brands AS (
			SELECT ${firstCountedDay(sql`created_at`)} AS day, count(*) AS n FROM ${brands} GROUP BY 1
		),
		new_prompts AS (
			SELECT ${firstCountedDay(sql`created_at`)} AS day,
				count(*) FILTER (WHERE enabled) AS enabled,
				count(*) FILTER (WHERE NOT enabled) AS disabled
			FROM ${prompts} GROUP BY 1
		),
		brand_days AS MATERIALIZED (
			SELECT brand_id, (bucket AT TIME ZONE 'UTC')::date AS day, sum(runs) AS runs
			FROM ${rollupPromptRuns}
			WHERE bucket >= (${start} - ${ACTIVE_DAYS}::int + 1)::timestamp AT TIME ZONE 'UTC'
				AND bucket < (${to}::date + 1)::timestamp AT TIME ZONE 'UTC'
			GROUP BY 1, 2
		),
		spans AS (
			SELECT day AS start, least(day + ${ACTIVE_DAYS}::int, lead(day) OVER (PARTITION BY brand_id ORDER BY day)) AS stop
			FROM brand_days
		),
		active_changes AS (
			SELECT day, sum(change) AS change FROM (
				SELECT greatest(start, ${start}) AS day, 1 AS change FROM spans WHERE stop > ${start}
				UNION ALL
				SELECT stop, -1 FROM spans WHERE stop > ${start}
			) changes GROUP BY day
		),
		day_runs AS (
			SELECT day, sum(runs) AS runs FROM brand_days WHERE day >= ${from}::date GROUP BY day
		)
		SELECT
			days.day::text AS date,
			(coalesce(sum(new_brands.n) OVER w, 0))::int AS brands,
			(coalesce(sum(active_changes.change) OVER w, 0))::int AS "activeBrands",
			(coalesce(sum(new_prompts.enabled) OVER w, 0))::int AS "enabledPrompts",
			(coalesce(sum(new_prompts.disabled) OVER w, 0))::int AS "disabledPrompts",
			coalesce(day_runs.runs, 0)::int AS runs
		FROM days
		LEFT JOIN new_brands USING (day)
		LEFT JOIN new_prompts USING (day)
		LEFT JOIN active_changes USING (day)
		LEFT JOIN day_runs USING (day)
		WINDOW w AS (ORDER BY days.day)
		ORDER BY days.day
	`);
	const stepDays = trendStepDays(points.length);
	return {
		stepDays,
		points: condenseDays(points, stepDays, ["runs"]),
		totalRuns: points.reduce((sum, point) => sum + point.runs, 0),
		before: {
			brands: before.brands,
			activeBrands: before.activeBrands,
			enabledPrompts: before.enabledPrompts,
		},
	};
}

export interface AdminProviderHealth {
	provider: string;
	model: string;
	label: string;
	webSearch: boolean;
	attempts: number;
	failures: number;
}

export interface AdminSystemHealth {
	lastCheckAt: string | null;
	queue: { waiting: number; running: number } | null;
	providers: AdminProviderHealth[];
}

async function hasQueueTables(): Promise<boolean> {
	const [row] = await rowsOf<{ exists: boolean }>(sql`SELECT to_regclass('pgboss.job') IS NOT NULL AS exists`);
	return row?.exists ?? false;
}

async function loadQueue(): Promise<Pick<AdminSystemHealth, "lastCheckAt" | "queue">> {
	if (!(await hasQueueTables())) return { lastCheckAt: null, queue: null };
	const [[queue], [check]] = await Promise.all([
		rowsOf<{ waiting: number; running: number }>(sql`
			SELECT
				(count(*) FILTER (WHERE state IN ('created', 'retry')))::int AS waiting,
				(count(*) FILTER (WHERE state = 'active'))::int AS running
			FROM pgboss.job
			WHERE name = ${RUN_TARGET_QUEUE} AND state IN ('created', 'retry', 'active')
		`),
		rowsOf<{ at: Date | string | null }>(sql`
			SELECT max(completed_on) AS at FROM pgboss.job WHERE name = ${SCHEDULE_PROMPTS_QUEUE} AND state = 'completed'
		`),
	]);
	return {
		lastCheckAt: iso(check?.at ?? null),
		queue,
	};
}

async function loadProviderHealth(): Promise<AdminProviderHealth[]> {
	const rows = await db
		.select({
			provider: usageEvents.provider,
			model: usageEvents.model,
			webSearch: usageEvents.webSearchEnabled,
			attempts: sql<number>`count(*)::int`,
			failures: sql<number>`(count(*) FILTER (WHERE ${usageEvents.eventType} = 'prompt_run_failed'))::int`,
		})
		.from(usageEvents)
		.where(
			and(
				gt(usageEvents.createdAt, sql`now() - interval '24 hours'`),
				inArray(usageEvents.eventType, ["prompt_run", "prompt_run_failed"]),
			),
		)
		.groupBy(usageEvents.provider, usageEvents.model, usageEvents.webSearchEnabled);
	return rows
		.map(({ provider, model, ...row }) => ({
			...row,
			provider: provider ?? "",
			model: model ?? "",
			label: getModelMeta(model ?? "").label,
		}))
		.sort((a, b) => b.failures / b.attempts - a.failures / a.attempts || b.attempts - a.attempts);
}

export async function loadAdminSystemHealth(): Promise<AdminSystemHealth> {
	const [queue, providers] = await Promise.all([loadQueue(), loadProviderHealth()]);
	return { ...queue, providers };
}

export interface AdminTargetStatus {
	lastRunAt: string | null;
	isLate: boolean;
}

export interface AdminNextRun {
	state: "running" | "queued" | "scheduled";
	at: string;
	failures: number;
}

export interface AdminPromptStatus {
	id: string;
	value: string;
	enabled: boolean;
	targets: Record<string, AdminTargetStatus>;
	nextRun: AdminNextRun | null;
}

export interface AdminBrandDetail {
	targetColumns: { key: string; label: string }[];
	prompts: AdminPromptStatus[];
	platformError: string | null;
}

async function loadRunningTargets(promptIds: string[]): Promise<Map<string, Set<string>>> {
	if (promptIds.length === 0 || !(await hasQueueTables())) return new Map();
	const rows = await rowsOf<{ promptId: string; targetKey: string }>(sql`
		SELECT data->>'promptId' AS "promptId", data->>'targetKey' AS "targetKey"
		FROM pgboss.job
		WHERE name = ${RUN_TARGET_QUEUE} AND state = 'active'
	`);
	const wanted = new Set(promptIds);
	const running = groupBy(
		rows.filter((row) => wanted.has(row.promptId)),
		(row) => row.promptId,
	);
	return new Map([...running].map(([id, targets]) => [id, new Set(targets.map((target) => target.targetKey))]));
}

/** An attempt under way counts toward `attemptsSinceSuccess` but hasn't failed yet. */
const failuresOf = (attempt: TargetAttempt | undefined, isRunning: boolean) =>
	Math.max(0, (attempt?.attemptsSinceSuccess ?? 0) - (isRunning ? 1 : 0));

function describeNextRun(
	targets: TargetPlan[],
	attempts: Map<string, TargetAttempt> | undefined,
	running: Set<string> | undefined,
	now: Date,
): AdminNextRun | null {
	if (targets.length === 0) return null;
	const upcoming = targets.map((target) => {
		const key = targetKey(target.config);
		const attempt = attempts?.get(key);
		return {
			at: nextAttemptAt(target, attempt) ?? now,
			isDue: isDue(target, attempt, now),
			isRunning: running?.has(key) ?? false,
			failures: failuresOf(attempt, running?.has(key) ?? false),
		};
	});
	const isRunning = upcoming.some((target) => target.isRunning);
	const isQueued = upcoming.some((target) => target.isDue);
	const soonest = upcoming.reduce((a, b) => (b.at < a.at ? b : a));
	return {
		state: isRunning ? "running" : isQueued ? "queued" : "scheduled",
		at: soonest.at.toISOString(),
		failures: Math.max(...upcoming.map((target) => target.failures)),
	};
}

async function loadFailingPrompts(plans: Map<string, PromptRunPlan>): Promise<Set<string>> {
	const planned = [...plans].filter(([, plan]) => plan.targets.length > 0);
	const promptIds = planned.map(([id]) => id);
	const [attempts, running] = await Promise.all([loadEnabledPromptAttempts(db), loadRunningTargets(promptIds)]);
	return new Set(
		planned.flatMap(([id, plan]) =>
			plan.targets.some(({ config }) => {
				const key = targetKey(config);
				return failuresOf(attempts.get(id)?.get(key), running.get(id)?.has(key) ?? false) > 0;
			})
				? [id]
				: [],
		),
	);
}

const lastRunKey = (promptId: string, target: string) => `${promptId}|${target}`;

function byTarget(
	rows: { promptId: string; model: string; provider: string | null; web: boolean; at: Date | null }[],
): Map<string, Date> {
	return new Map(
		rows.flatMap(({ promptId, model, provider, web, at }) =>
			provider && at ? [[lastRunKey(promptId, targetKey({ model, provider, webSearch: web })), at] as const] : [],
		),
	);
}

/** Raw runs, since rollups wait for the mention judge. */
async function loadRecentRuns(plans: Map<string, PromptRunPlan>, promptIds?: string[]): Promise<Map<string, Date>> {
	const intervals = [...plans.values()]
		.filter((plan) => plan.targets.length > 0)
		.map((plan) => slowestIntervalHours(plan.targets));
	if (intervals.length === 0) return new Map();
	const slowest = intervals.reduce((a, b) => Math.max(a, b));
	return byTarget(
		await db
			.select({
				promptId: promptRuns.promptId,
				model: promptRuns.model,
				provider: promptRuns.provider,
				web: promptRuns.webSearchEnabled,
				at: max(promptRuns.createdAt),
			})
			.from(promptRuns)
			.where(
				and(
					promptIds && inArray(promptRuns.promptId, promptIds),
					gt(promptRuns.createdAt, new Date(Date.now() - lastRunQueryWindowMs(slowest))),
				),
			)
			.groupBy(promptRuns.promptId, promptRuns.model, promptRuns.provider, promptRuns.webSearchEnabled),
	);
}

async function loadLastRuns(plans: Map<string, PromptRunPlan>): Promise<Map<string, Date>> {
	const planned = [...plans].filter(([, plan]) => plan.targets.length > 0);
	if (planned.length === 0) return new Map();
	const recent = await loadRecentRuns(
		plans,
		planned.map(([id]) => id),
	);
	const unseen = planned
		.filter(([id, plan]) => plan.targets.some((target) => !recent.has(lastRunKey(id, targetKey(target.config)))))
		.map(([id]) => id);
	if (unseen.length === 0) return recent;
	const older = byTarget(
		await db
			.select({
				promptId: rollupPromptRuns.promptId,
				model: rollupPromptRuns.model,
				provider: rollupPromptRuns.provider,
				web: rollupPromptRuns.webSearchEnabled,
				at: max(rollupPromptRuns.lastRunAt),
			})
			.from(rollupPromptRuns)
			.where(inArray(rollupPromptRuns.promptId, unseen))
			.groupBy(
				rollupPromptRuns.promptId,
				rollupPromptRuns.model,
				rollupPromptRuns.provider,
				rollupPromptRuns.webSearchEnabled,
			),
	);
	return new Map([...older, ...recent]);
}

function targetColumns(plans: Iterable<PromptRunPlan>): AdminBrandDetail["targetColumns"] {
	const columns = new Map<string, string>();
	for (const plan of plans) {
		for (const { config } of plan.targets) {
			const label = getModelMeta(config.model).label;
			columns.set(targetKey(config), config.webSearch ? `${label} (web)` : label);
		}
	}
	return [...columns].map(([key, label]) => ({ key, label }));
}

function targetStatuses(
	prompt: { id: string; createdAt: Date },
	targets: TargetPlan[],
	lastRuns: Map<string, Date>,
	now: number,
): Record<string, AdminTargetStatus> {
	return Object.fromEntries(
		targets.map((target) => {
			const key = targetKey(target.config);
			const lastRunAt = lastRuns.get(lastRunKey(prompt.id, key)) ?? null;
			const { isOverdue } = targetOverdueStatus({
				intervalHours: target.intervalHours,
				lastRunAt,
				promptCreatedAt: prompt.createdAt,
				now,
				graceMs: OVERDUE_ALERT_GRACE_MS,
			});
			return [key, { lastRunAt: iso(lastRunAt), isLate: isOverdue }];
		}),
	);
}

export async function loadAdminBrandDetail(brandId: string): Promise<AdminBrandDetail> {
	const brand = await db.query.brands.findFirst({ where: eq(brands.id, brandId) });
	if (!brand) throw new Error(m.brand_not_found());

	const [entitlements, orgPrompts] = await Promise.all([
		getOrgEntitlements(brand.organizationId),
		db
			.select({
				id: prompts.id,
				brandId: prompts.brandId,
				value: prompts.value,
				enabled: prompts.enabled,
				createdAt: prompts.createdAt,
				premiumModels: prompts.premiumModels,
			})
			.from(prompts)
			.innerJoin(brands, eq(brands.id, prompts.brandId))
			.where(eq(brands.organizationId, brand.organizationId)),
	]);
	const brandPrompts = orgPrompts.filter((prompt) => prompt.brandId === brandId);
	let plans = new Map<string, PromptRunPlan>();
	let platformError: string | null = null;
	try {
		plans = resolvePlans(
			brand,
			entitlements,
			orgPrompts.filter((prompt) => prompt.enabled),
			brandPrompts.filter((prompt) => prompt.enabled),
		);
	} catch (error) {
		platformError = error instanceof Error ? error.message : String(error);
	}
	const promptIds = brandPrompts.map((prompt) => prompt.id);
	const [lastRuns, attempts, running] = await Promise.all([
		loadLastRuns(plans),
		loadAttempts(db, promptIds),
		loadRunningTargets(promptIds),
	]);

	const now = Date.now();
	const isLate = (prompt: AdminPromptStatus) => Object.values(prompt.targets).some((target) => target.isLate);
	return {
		platformError,
		targetColumns: targetColumns(plans.values()),
		prompts: brandPrompts
			.map((prompt): AdminPromptStatus => {
				const targets = plans.get(prompt.id)?.targets ?? [];
				return {
					id: prompt.id,
					value: prompt.value,
					enabled: prompt.enabled,
					targets: targetStatuses(prompt, targets, lastRuns, now),
					nextRun: describeNextRun(targets, attempts.get(prompt.id), running.get(prompt.id), new Date(now)),
				};
			})
			.sort(
				(a, b) =>
					Number(isLate(b)) - Number(isLate(a)) ||
					Number(b.enabled) - Number(a.enabled) ||
					a.value.localeCompare(b.value),
			),
	};
}

export async function runTargetsNow(promptId: string, targetKeys: string[]): Promise<void> {
	await requestRuns(db, promptId, targetKeys);
	await wakeScheduler();
}

export async function findLastFinishedJob(promptId: string): Promise<Record<string, unknown> | null> {
	if (!(await hasQueueTables())) return null;
	const [job] = await rowsOf<Record<string, unknown>>(sql`
		SELECT id, name, data, state, output, retry_count, created_on, started_on, completed_on
		FROM pgboss.job
		WHERE name = ${RUN_TARGET_QUEUE} AND completed_on IS NOT NULL AND data->>'promptId' = ${promptId}
		ORDER BY completed_on DESC
		LIMIT 1
	`);
	return job ?? null;
}
