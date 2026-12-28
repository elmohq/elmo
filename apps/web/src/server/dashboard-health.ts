import { getDeployment } from "@workspace/deployment";
import { getDefaultDelayHours } from "@workspace/lib/constants";
import { db } from "@workspace/lib/db/db";
import { PROCESS_PROMPT_QUEUE } from "@workspace/lib/queues/prompt-jobs";
import { sql } from "drizzle-orm";

/** A warning on top of the page's figures, so failing to work it out never costs the page those figures. */
export async function hasDelayedRuns(brandId: string): Promise<boolean> {
	if (getDeployment().mode !== "local") return false;
	try {
		return (await hasFailingPlatform(brandId)) || (await hasStuckJobs(brandId));
	} catch (error) {
		console.error(`[dashboard] Couldn't check brand ${brandId} for delayed runs:`, error);
		return false;
	}
}

// Failures age out after two cycles, so a platform that is no longer tracked stops counting.
// The hour of slack is for repeated samples, where some of one cycle can fail while the rest succeed.
async function hasFailingPlatform(brandId: string): Promise<boolean> {
	const { rows } = await db.execute(sql`
		SELECT 1
		FROM usage_events e
		JOIN brands b ON b.id = e.brand_id AND b.organization_id = e.organization_id AND b.enabled
		JOIN prompts p ON p.id = e.prompt_id AND p.enabled
		WHERE b.id = ${brandId}
			AND e.created_at > now() - 2 * coalesce(b.delay_override_hours, ${getDefaultDelayHours()}::int) * interval '1 hour'
		GROUP BY e.prompt_id, e.model, e.provider, e.web_search_enabled
		HAVING max(e.created_at) FILTER (WHERE e.event_type = 'prompt_run_failed')
			> coalesce(max(e.created_at) FILTER (WHERE e.event_type = 'prompt_run') + interval '1 hour', '-infinity')
		LIMIT 1
	`);
	return rows.length > 0;
}

// A backlog also leaves jobs waiting, so they only count while nothing is being attempted.
async function hasStuckJobs(brandId: string): Promise<boolean> {
	const { rows } = await db.execute(sql`
		SELECT 1
		FROM pgboss.job j
		JOIN prompts p ON p.id::text = j.data->>'promptId' AND p.enabled
		JOIN brands b ON b.id = p.brand_id AND b.enabled
		WHERE b.id = ${brandId}
			AND j.name = ${PROCESS_PROMPT_QUEUE}
			AND j.state = 'created'
			AND j.start_after < now() - interval '30 minutes'
			AND NOT EXISTS (
				SELECT 1 FROM usage_events e
				WHERE e.organization_id = b.organization_id AND e.created_at > now() - interval '30 minutes'
			)
		LIMIT 1
	`);
	return rows.length > 0;
}
