import { parseScrapeTargets } from "@workspace/config/scrape-targets";
import { getDefaultDelayHours } from "@workspace/lib/constants";
import { db } from "@workspace/lib/db/db";
import { brands, prompts } from "@workspace/lib/db/schema";
import { getOrgEntitlementsMap } from "@workspace/lib/entitlements";
import { type PromptRunPlan, resolveBrandPromptRunPlans } from "@workspace/lib/run-policy";
import { and, eq } from "drizzle-orm";

export interface PlannedPrompt {
	id: string;
	brandId: string;
	organizationId: string;
	createdAt: Date;
	plan: PromptRunPlan;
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

/** Every enabled prompt with what it should run right now, leaving out those with nothing to run. */
export async function loadPlannedPrompts() {
	const rows = await db
		.select({
			id: prompts.id,
			brandId: prompts.brandId,
			createdAt: prompts.createdAt,
			premiumModels: prompts.premiumModels,
			organizationId: brands.organizationId,
			enabledModels: brands.enabledModels,
			delayOverrideHours: brands.delayOverrideHours,
		})
		.from(prompts)
		.innerJoin(brands, eq(brands.id, prompts.brandId))
		.where(and(eq(prompts.enabled, true), eq(brands.enabled, true)));

	// Pool positions are decided across the whole org, while run plans resolve per brand.
	const byOrg = groupBy(rows, (row) => row.organizationId);
	const entitlementsByOrg = await getOrgEntitlementsMap([...byOrg.keys()]);
	const scrapeTargets = parseScrapeTargets(process.env.SCRAPE_TARGETS);
	const defaultDelayHours = getDefaultDelayHours();

	const planned: PlannedPrompt[] = [];
	for (const [brandId, brandPrompts] of groupBy(rows, (row) => row.brandId)) {
		const [brand] = brandPrompts;
		const entitlements = entitlementsByOrg.get(brand.organizationId);
		if (!entitlements) continue;
		try {
			const plans = resolveBrandPromptRunPlans({
				scrapeTargets,
				defaultDelayHours,
				entitlements,
				orgPrompts: byOrg.get(brand.organizationId) ?? [],
				brand,
				prompts: brandPrompts,
			});
			for (const { id, organizationId, createdAt } of brandPrompts) {
				const plan = plans.get(id);
				if (plan && plan.targets.length > 0) planned.push({ id, brandId, organizationId, createdAt, plan });
			}
		} catch (error) {
			// One brand's bad configuration must not stop everyone else's prompts.
			console.error(`[run-plans] Skipping brand ${brandId} (invalid target config):`, error);
		}
	}
	return { planned, entitlementsByOrg };
}
