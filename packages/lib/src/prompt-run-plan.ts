import type { Entitlements } from "@workspace/config/entitlements";
import { parseScrapeTargets } from "@workspace/config/scrape-targets";
import { and, eq } from "drizzle-orm";
import { getDefaultDelayHours } from "./constants";
import type { DbConnection } from "./db/db-connection";
import { type Brand, brands, type Prompt, prompts } from "./db/schema";
import { getOrgEntitlements } from "./entitlements";
import { type PromptRunPlan, resolveBrandPromptRunPlans } from "./run-policy";

/** Outside cloud this reads nothing extra and uses the deployment's fixed run settings. */
export async function loadPromptRunPlan(
	conn: DbConnection,
	prompt: Pick<Prompt, "id" | "premiumModels">,
	brand: Pick<Brand, "organizationId" | "enabledModels" | "delayOverrideHours">,
): Promise<{ plan: PromptRunPlan; entitlements: Entitlements }> {
	const entitlements = await getOrgEntitlements(brand.organizationId, { conn });

	const orgPrompts = entitlements.unlimited
		? []
		: await conn
				.select({ id: prompts.id, createdAt: prompts.createdAt, premiumModels: prompts.premiumModels })
				.from(prompts)
				.innerJoin(brands, eq(prompts.brandId, brands.id))
				.where(
					and(eq(brands.organizationId, brand.organizationId), eq(brands.enabled, true), eq(prompts.enabled, true)),
				);

	const plans = resolveBrandPromptRunPlans({
		scrapeTargets: parseScrapeTargets(process.env.SCRAPE_TARGETS),
		defaultDelayHours: getDefaultDelayHours(),
		entitlements,
		orgPrompts,
		brand,
		prompts: [prompt],
	});
	return { plan: plans.get(prompt.id) ?? { targets: [] }, entitlements };
}
