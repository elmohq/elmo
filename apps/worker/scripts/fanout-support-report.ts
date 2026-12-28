#!/usr/bin/env tsx

/**
 * Compares the fan-out support table against what the scheduled provider tests
 * recorded in Upstash, and exits 1 when a web-search target contradicts it.
 *
 * Usage:
 *   pnpm tsx --env-file=apps/www/.env apps/worker/scripts/fanout-support-report.ts
 */

import {
	hasFanoutDrifted,
	type ObservedFanout,
	observeFanout,
	type ProviderTestEntry,
} from "@workspace/config/fanout-drift";
import { getFanoutSupport } from "@workspace/config/fanout-support";
import { formatScrapeTarget, parseScrapeTargets, STATUS_TARGETS } from "@workspace/config/scrape-targets";

async function entries(target: string): Promise<ProviderTestEntry[]> {
	const url = process.env.UPSTASH_REDIS_REST_URL;
	const token = process.env.UPSTASH_REDIS_REST_TOKEN;
	if (!url || !token) throw new Error("UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are required");
	const res = await fetch(`${url}/zrange/${encodeURIComponent(`provider-status:${target}`)}/0/-1`, {
		headers: { Authorization: `Bearer ${token}` },
	});
	if (!res.ok) throw new Error(`Upstash returned ${res.status} for ${target}`);
	const { result } = (await res.json()) as { result: string[] };
	return result.map((item) => JSON.parse(item));
}

function describeObserved(observed: ObservedFanout): string {
	if (observed.status !== "silent") return observed.status;
	return observed.lastSeen ? `silent since ${observed.lastSeen.slice(0, 10)}` : "silent";
}

async function main() {
	const targets = parseScrapeTargets(STATUS_TARGETS.join(",")).filter((t) => t.webSearch);
	const now = new Date();
	const rows = await Promise.all(
		targets.map(async (config) => {
			const target = formatScrapeTarget(config);
			const history = await entries(target);
			const declared = getFanoutSupport(config);
			const observed = observeFanout(history, now);
			return { target, runs: history.length, declared, observed, drifted: hasFanoutDrifted(declared, observed) };
		}),
	);
	// Nothing recorded would otherwise read as nothing drifted.
	if (rows.every((row) => row.runs === 0)) throw new Error("No provider test history found");

	for (const row of rows) {
		const declared =
			row.declared.status === "discontinued" ? `discontinued ${row.declared.since}` : row.declared.status;
		console.log(
			`${row.drifted ? "!" : " "} ${row.target.padEnd(52)} ${String(row.runs).padStart(4)} runs  table: ${declared.padEnd(24)} tests: ${describeObserved(row.observed)}`,
		);
	}

	const drifted = rows.filter((row) => row.drifted).length;
	if (drifted === 0) return;
	console.error(
		`\n${drifted} target(s) contradict packages/config/src/fanout-support.ts. Fix the extractor if it broke; ` +
			"otherwise update the table and run `pnpm --filter @workspace/config docs:fanout`.",
	);
	process.exit(1);
}

main().catch((error) => {
	console.error(error);
	process.exit(1);
});
