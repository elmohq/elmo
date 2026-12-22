import { parseScrapeTargets } from "@workspace/config/scrape-targets";
import { getDeployment } from "@workspace/deployment";
import { brandTrackingState } from "@workspace/lib/brand-state";
import { getDefaultDelayHours } from "@workspace/lib/constants";
import { db } from "@workspace/lib/db/db";
import { brands, promptRuns, prompts } from "@workspace/lib/db/schema";
import { getOrgEntitlements } from "@workspace/lib/entitlements";
import {
	isPromptOverdue,
	lastRunQueryWindowMs,
	lastRunsByTargetKey,
	OVERDUE_ALERT_GRACE_MS,
	type PromptRunPlan,
	resolvePromptRunPlan,
	slowestIntervalHours,
} from "@workspace/lib/run-policy";
import { and, eq, gt, inArray, lt, sql } from "drizzle-orm";

export async function hasDelayedRuns(brandId: string): Promise<boolean> {
	if (getDeployment().mode !== "local") return false;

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

	const windowMs = lastRunQueryWindowMs(slowestIntervalHours(plan.targets));
	const rows = await db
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
				gt(promptRuns.createdAt, new Date(now - windowMs)),
			),
		)
		.groupBy(promptRuns.promptId, promptRuns.model, promptRuns.provider, promptRuns.webSearchEnabled);
	const runs = new Map<string, typeof rows>();
	for (const row of rows) {
		const group = runs.get(row.promptId);
		if (group) group.push(row);
		else runs.set(row.promptId, [row]);
	}
	return enabledPrompts.some(({ id, createdAt }) =>
		isPromptOverdue(
			{
				plan,
				promptCreatedAt: createdAt,
				lastRunAtByKey: lastRunsByTargetKey(runs.get(id) ?? []),
			},
			now,
			OVERDUE_ALERT_GRACE_MS,
		),
	);
}
