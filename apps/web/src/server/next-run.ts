import { db } from "@workspace/lib/db/db";
import type { Brand, Prompt } from "@workspace/lib/db/schema";
import { loadPromptRunPlan } from "@workspace/lib/prompt-run-plan";
import { nextAttemptAt, targetKey } from "@workspace/lib/run-policy";
import { loadAttempts } from "@workspace/lib/target-attempts";
import { loadRunningTargets } from "@/server/queue-state";

/** Null when nothing will run, or when a run is due or under way already. */
export async function loadNextRunAt(prompt: Prompt, brand: Brand): Promise<string | null> {
	try {
		const [{ plan }, attempts, running] = await Promise.all([
			loadPromptRunPlan(db, prompt, brand),
			loadAttempts(db, [prompt.id]),
			loadRunningTargets(),
		]);
		if (running.has(prompt.id)) return null;
		const next = plan.targets.map(
			(target) => nextAttemptAt(target, attempts.get(prompt.id)?.get(targetKey(target.config)))?.getTime() ?? 0,
		);
		const soonest = Math.min(...next);
		return Number.isFinite(soonest) && soonest > Date.now() ? new Date(soonest).toISOString() : null;
	} catch (error) {
		console.error(`Couldn't work out when prompt ${prompt.id} runs next:`, error);
		return null;
	}
}
