import { db } from "@workspace/lib/db/db";
import { RUN_TARGET_QUEUE } from "@workspace/lib/queues/target-jobs";
import { sql } from "drizzle-orm";
import { groupBy } from "@/lib/prompt-variants";

/** False until pg-boss first starts and creates its tables. */
export async function hasQueueTables(): Promise<boolean> {
	const { rows } = await db.execute<{ exists: boolean }>(sql`SELECT to_regclass('pgboss.job') IS NOT NULL AS exists`);
	return rows[0]?.exists ?? false;
}

/** The targets being run right now, by prompt. */
export async function loadRunningTargets(): Promise<Map<string, Set<string>>> {
	if (!(await hasQueueTables())) return new Map();
	const { rows } = await db.execute<{ promptId: string; targetKey: string }>(sql`
		SELECT data->>'promptId' AS "promptId", data->>'targetKey' AS "targetKey"
		FROM pgboss.job
		WHERE name = ${RUN_TARGET_QUEUE} AND state = 'active'
	`);
	return new Map(
		[...groupBy(rows, (row) => row.promptId)].map(([id, targets]) => [
			id,
			new Set(targets.map((target) => target.targetKey)),
		]),
	);
}
