import { db } from "@workspace/lib/db/db";
import { PROCESS_PROMPT_QUEUE } from "@workspace/lib/queues/prompt-jobs";
import { sql } from "drizzle-orm";
import { createMultiplePromptJobSchedulers } from "@/lib/job-scheduler";

export async function expeditePromptRuns(promptIds: string[]): Promise<void> {
	if (promptIds.length === 0) return;

	try {
		// A platform change can affect every prompt in a brand. Move single, grouped jobs in bulk
		// and let the scheduler reconcile missing, ungrouped or duplicate jobs under the prompt lock.
		const idList = sql.join(
			promptIds.map((id) => sql`${id}`),
			sql`, `,
		);
		const result = await db.execute<{ group_id: string }>(sql`
			UPDATE pgboss.job AS job
			SET start_after = now()
			WHERE job.name = ${PROCESS_PROMPT_QUEUE}
			  AND job.state = 'created'
			  AND job.group_id IN (${idList})
			  AND NOT EXISTS (
			    SELECT 1 FROM pgboss.job AS other
			    WHERE other.name = job.name AND other.singleton_key = job.singleton_key
			      AND other.state < 'active' AND other.id <> job.id
			  )
			RETURNING job.group_id
		`);

		const moved = new Set(result.rows.map((row) => row.group_id));
		const unqueued = promptIds.filter((id) => !moved.has(id));
		if (unqueued.length > 0) {
			await createMultiplePromptJobSchedulers(unqueued);
		}
	} catch (error) {
		console.error("Failed to expedite prompt runs:", error);
	}
}
