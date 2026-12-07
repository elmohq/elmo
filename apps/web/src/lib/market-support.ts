import type { Market } from "@workspace/config/markets";
import { PROJECTION_DAYS_PER_MONTH } from "@workspace/lib/usage";

export interface MarketTarget {
	value: string;
	runsPerDay: number;
	replication: number;
	costPerRunUsd: number | null;
}

export interface MarketSupport {
	brandMarket: Market;
	targets: MarketTarget[];
	promptAllowance: { used: number; max: number } | null;
}

export interface PromptCost {
	callsPerDay: number;
	monthlyUsd: number | null;
}

export function promptCost(support: MarketSupport): PromptCost {
	const callsPerDay = support.targets.reduce((total, target) => total + target.runsPerDay * target.replication, 0);
	const priced = support.targets.filter((target) => target.costPerRunUsd !== null);
	const monthlyUsd =
		priced.length === 0
			? null
			: priced.reduce(
					(total, target) =>
						total + (target.costPerRunUsd ?? 0) * target.runsPerDay * target.replication * PROJECTION_DAYS_PER_MONTH,
					0,
				);
	return { callsPerDay, monthlyUsd };
}
