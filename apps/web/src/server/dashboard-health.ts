import { parseScrapeTargets } from "@workspace/config/scrape-targets";
import { getDeployment } from "@workspace/deployment";
import { brandTrackingState } from "@workspace/lib/brand-state";
import { getDefaultDelayHours } from "@workspace/lib/constants";
import { db } from "@workspace/lib/db/db";
import { brands, promptRuns, prompts, usageEvents } from "@workspace/lib/db/schema";
import { getOrgEntitlements } from "@workspace/lib/entitlements";
import {
	lastRunQueryWindowMs,
	lastRunsByTargetKey,
	OVERDUE_ALERT_GRACE_MS,
	type PromptRunPlan,
	resolvePromptRunPlan,
	slowestIntervalHours,
	targetKey,
	targetOverdueStatus,
} from "@workspace/lib/run-policy";
import { and, eq, gt, inArray, lt, sql } from "drizzle-orm";

/** A warning on top of the page's figures, so failing to work it out never costs the page those figures. */
export async function hasDelayedRuns(brandId: string): Promise<boolean> {
	if (getDeployment().mode !== "local") return false;
	try {
		return await findDelayedRuns(brandId);
	} catch (error) {
		console.error(`[dashboard] Couldn't check brand ${brandId} for delayed runs:`, error);
		return false;
	}
}

/** Failed runs write no prompt_runs row; the attempt is only recorded as a usage event. */
async function loadAttempts(organizationId: string, since: Date) {
	const rows = await db
		.select({
			promptId: usageEvents.promptId,
			model: usageEvents.model,
			provider: usageEvents.provider,
			webSearchEnabled: usageEvents.webSearchEnabled,
			eventType: usageEvents.eventType,
			lastAt: sql<string>`MAX(${usageEvents.createdAt})`.as("last_at"),
		})
		.from(usageEvents)
		.where(
			and(
				eq(usageEvents.organizationId, organizationId),
				gt(usageEvents.createdAt, since),
				inArray(usageEvents.eventType, ["prompt_run", "prompt_run_failed"]),
			),
		)
		.groupBy(
			usageEvents.promptId,
			usageEvents.model,
			usageEvents.provider,
			usageEvents.webSearchEnabled,
			usageEvents.eventType,
		);
	const failed = new Set<string>();
	for (const { promptId, model, provider, webSearchEnabled, eventType } of rows) {
		if (eventType !== "prompt_run_failed" || !model || !provider) continue;
		failed.add(`${promptId} ${targetKey({ model, provider, webSearch: webSearchEnabled })}`);
	}
	return { failed, lastAttemptAt: Math.max(0, ...rows.map((row) => new Date(row.lastAt).getTime())) };
}

async function findDelayedRuns(brandId: string): Promise<boolean> {
	const brand = await db.query.brands.findFirst({ where: eq(brands.id, brandId) });
	if (!brand) return false;
	const entitlements = await getOrgEntitlements(brand.organizationId);
	if (brandTrackingState(brand, entitlements) !== "tracked") return false;

	const now = Date.now();
	const configuredBefore = new Date(now - OVERDUE_ALERT_GRACE_MS);
	// Enabling a brand or prompt, or changing its platforms, makes it due at once; give the worker time to act.
	if (brand.updatedAt > configuredBefore) return false;
	const enabledPrompts = await db
		.select({ id: prompts.id, createdAt: prompts.createdAt })
		.from(prompts)
		.where(and(eq(prompts.brandId, brandId), eq(prompts.enabled, true), lt(prompts.updatedAt, configuredBefore)));
	if (enabledPrompts.length === 0) return false;

	let plan: PromptRunPlan;
	try {
		plan = resolvePromptRunPlan({
			scrapeTargets: parseScrapeTargets(process.env.SCRAPE_TARGETS),
			brand,
			prompt: { premiumModels: [] },
			entitlements,
			defaultDelayHours: getDefaultDelayHours(),
		});
	} catch (error) {
		// The worker skips a brand whose targets don't resolve, so none of its runs happen.
		console.error(`[dashboard] Can't resolve run targets for brand ${brandId}:`, error);
		return true;
	}
	if (plan.rescheduleHours === null) return false;

	const windowStart = new Date(now - lastRunQueryWindowMs(slowestIntervalHours(plan.targets)));
	const attemptsLoading = loadAttempts(brand.organizationId, windowStart);
	const rowsLoading = db
		.select({
			promptId: promptRuns.promptId,
			model: promptRuns.model,
			provider: promptRuns.provider,
			webSearchEnabled: promptRuns.webSearchEnabled,
			lastRunAt: sql<string>`MAX(${promptRuns.createdAt})`.as("last_run_at"),
		})
		.from(promptRuns)
		.where(
			and(
				inArray(
					promptRuns.promptId,
					enabledPrompts.map(({ id }) => id),
				),
				gt(promptRuns.createdAt, windowStart),
			),
		)
		.groupBy(promptRuns.promptId, promptRuns.model, promptRuns.provider, promptRuns.webSearchEnabled);
	const [attempts, rows] = await Promise.all([attemptsLoading, rowsLoading]);
	const workerIsBusy = attempts.lastAttemptAt > now - OVERDUE_ALERT_GRACE_MS;
	const runs = new Map<string, typeof rows>();
	for (const row of rows) {
		const group = runs.get(row.promptId);
		if (group) group.push(row);
		else runs.set(row.promptId, [row]);
	}
	return enabledPrompts.some(({ id, createdAt }) => {
		const lastRuns = lastRunsByTargetKey(runs.get(id) ?? []);
		return plan.targets.some((target) => {
			const key = targetKey(target.config);
			const lastRunAt = lastRuns.get(key);
			const { isOverdue } = targetOverdueStatus({
				intervalHours: target.intervalHours,
				lastRunAt,
				promptCreatedAt: createdAt,
				now,
				graceMs: OVERDUE_ALERT_GRACE_MS,
			});
			if (!isOverdue || lastRunAt || attempts.failed.has(`${id} ${key}`)) return isOverdue;
			// Never attempted: either still queued, or a platform added since the prompt's last cycle.
			// If the worker is down, the prompt's other platforms fall behind and raise the warning.
			return lastRuns.size === 0 && !workerIsBusy;
		});
	});
}
