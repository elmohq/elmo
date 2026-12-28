import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { fromDrizzle, type PgBoss } from "pg-boss";
import { db } from "../db/db";
import type { DbConnection } from "../db/db-connection";

export const PROCESS_PROMPT_QUEUE = "process-prompt";

// A retry or mid-run expiry would pay for the whole provider fan-out twice, so the expiry
// outlasts the slowest provider's task ceiling and failures recover via reschedule instead.
export const PROMPT_JOB_OPTIONS = {
	retryLimit: 0,
	expireInSeconds: 90 * 60,
} as const;

export function promptSingletonKey(promptId: string): string {
	return `prompt-${promptId}`;
}

type PromptSchedule =
	| { kind: "follow-up"; delayHours: number; consecutiveFailures: number }
	| { kind: "request"; delayHours?: number }
	| { kind: "maintenance" };

async function hasBlockingRun(tx: DbConnection, promptId: string, kind: PromptSchedule["kind"]): Promise<boolean> {
	if (kind === "follow-up") return false;
	// Jobs from older workers have no group, so the worker's per-prompt concurrency limit can't see them.
	const active = await tx.execute(sql`
		SELECT 1 FROM pgboss.job
		WHERE name = ${PROCESS_PROMPT_QUEUE} AND state = 'active' AND data->>'promptId' = ${promptId}
		  AND (${kind === "maintenance"} OR group_id IS NULL)
		LIMIT 1
	`);
	return active.rows.length > 0;
}

export async function schedulePromptJob(boss: PgBoss, promptId: string, schedule: PromptSchedule): Promise<boolean> {
	const singletonKey = promptSingletonKey(promptId);
	const seconds = schedule.kind === "maintenance" ? 0 : Math.round((schedule.delayHours ?? 0) * 3600);

	return db.transaction(async (tx) => {
		// A pg-boss throttle slot belongs to the send time, so a running job can block its own successor.
		await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('elmo-prompt-follow-up'), hashtext(${promptId}))`);
		const connection = fromDrizzle(tx, sql);
		const { rows } = await tx.execute<{ id: string; later: boolean; failures: number }>(sql`
			SELECT id, start_after > now() + ${seconds} * interval '1 second' AS later,
			       COALESCE((data->>'consecutiveFailures')::int, 0) AS failures
			FROM pgboss.job
			WHERE name = ${PROCESS_PROMPT_QUEUE} AND singleton_key = ${singletonKey} AND state < 'active'
			ORDER BY start_after, id
			FOR UPDATE
		`);
		const [waiting, ...duplicates] = rows;
		if (schedule.kind === "maintenance" && waiting) return false;
		if (await hasBlockingRun(tx, promptId, schedule.kind)) return false;

		const consecutiveFailures =
			schedule.kind === "follow-up" ? schedule.consecutiveFailures : Math.max(0, ...rows.map((row) => row.failures));
		const data = { promptId, consecutiveFailures };
		const options = { db: connection, group: { id: promptId }, ...PROMPT_JOB_OPTIONS };
		if (!waiting) {
			const id = await boss.send(PROCESS_PROMPT_QUEUE, data, { ...options, singletonKey, startAfter: seconds });
			assert(id, `Failed to queue prompt ${promptId}`);
			return true;
		}

		if (duplicates.length) {
			await boss.cancel(
				PROCESS_PROMPT_QUEUE,
				duplicates.map((job) => job.id),
				{ db: connection },
			);
		}
		const { updated } = await boss.update(PROCESS_PROMPT_QUEUE, data, {
			...options,
			id: waiting.id,
			...(waiting.later ? { startAfter: seconds } : {}),
		});
		assert(updated, `Failed to reschedule prompt ${promptId}`);
		return true;
	});
}
