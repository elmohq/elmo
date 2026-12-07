/**
 * How the LLM settings page groups tracked platforms.
 *
 * The three groups answer different questions about a brand, which is why they
 * are separate cards with their own copy rather than one grid of pills: a
 * scraped surface tells you what a visitor sees, an ungrounded API call tells
 * you what the model already believes, and a grounded one tells you what it
 * finds and cites. They also behave differently — grounded calls cost roughly
 * ten times an ungrounded one, so in cloud they are metered per prompt instead
 * of picked per brand.
 *
 * The tiers themselves — their ids and names — belong to the plan catalog,
 * which prices them. Only the long descriptions live here, because this page is
 * the one surface with room for them.
 */
import type { PlanPlatformGroupId } from "@workspace/config/plans";
import type { PlatformOption } from "@/components/platform-picker";
import { m } from "@/paraglide/messages.js";

export interface PlatformGroup {
	id: PlanPlatformGroupId;
	title: string;
	description: string;
	options: PlatformOption[];
}

const TIER_LABELS: Record<PlanPlatformGroupId, () => string> = {
	scraped: () => m.platform_groups_scraped_engines(),
	api: () => m.platform_groups_llm_apis(),
	premium: () => m.platform_groups_premium_llm_apis(),
};

export const platformTierLabel = (id: PlanPlatformGroupId) => TIER_LABELS[id]();

const GROUP_DESCRIPTIONS: Record<PlanPlatformGroupId, string> = {
	get scraped() {
		return m.platform_groups_captures_the_response_of_an_llm();
	},
	get api() {
		return m.platform_groups_llms_called_without_web_search_tools();
	},
	get premium() {
		return m.platform_groups_llms_called_with_their_native_web();
	},
};

/** Which group an option belongs to. The one place that rule is decided. */
function platformGroupId(option: PlatformOption): PlanPlatformGroupId {
	if (option.access === "scraped") return "scraped";
	return option.webSearch ? "premium" : "api";
}

/**
 * Split options into their groups, cheapest signal first, dropping any group the
 * instance configures nothing for. Order within a group is preserved so it keeps
 * following SCRAPE_TARGETS.
 */
export function groupPlatformOptions(options: PlatformOption[]): PlatformGroup[] {
	const order: PlanPlatformGroupId[] = ["scraped", "api", "premium"];
	return order
		.map((id) => ({
			id,
			...platformGroupCopy(id),
			options: options.filter((option) => platformGroupId(option) === id),
		}))
		.filter((group) => group.options.length > 0);
}

export function platformGroupCopy(id: PlanPlatformGroupId): { title: string; description: string } {
	return { title: platformTierLabel(id), description: GROUP_DESCRIPTIONS[id] };
}
