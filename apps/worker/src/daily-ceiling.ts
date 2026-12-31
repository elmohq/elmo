import type { Entitlements } from "@workspace/config/entitlements";
import { db } from "@workspace/lib/db/db";
import { usageEvents } from "@workspace/lib/db/schema";
import { dailyRunCeiling } from "@workspace/lib/run-policy";
import { and, gt, inArray, sql } from "drizzle-orm";

/**
 * Runaway protection: the orgs whose provider calls in the last 24h have reached the ceiling their
 * plan implies. Counts usage_events rather than prompt_runs because a retry storm writes no
 * prompt_runs rows but burns spend.
 */
export async function orgsOverDailyCeiling(entitlementsByOrg: Map<string, Entitlements>): Promise<Set<string>> {
	const ceilings = new Map<string, number>();
	for (const [orgId, entitlements] of entitlementsByOrg) {
		const ceiling = dailyRunCeiling(entitlements);
		if (ceiling !== null) ceilings.set(orgId, ceiling);
	}
	if (ceilings.size === 0) return new Set();

	const usage = await db
		.select({ organizationId: usageEvents.organizationId, calls: sql<number>`count(*)::int` })
		.from(usageEvents)
		.where(
			and(
				inArray(usageEvents.organizationId, [...ceilings.keys()]),
				gt(usageEvents.createdAt, sql`now() - interval '24 hours'`),
			),
		)
		.groupBy(usageEvents.organizationId);
	return new Set(
		usage
			.filter(({ organizationId, calls }) => calls >= (ceilings.get(organizationId) ?? Infinity))
			.map(({ organizationId }) => organizationId),
	);
}
