import * as Sentry from "@sentry/node";
import { db } from "@workspace/lib/db/db";
import { RUN_TARGET_QUEUE, type RunTargetData, runTargetSingletonKey } from "@workspace/lib/queues/target-jobs";
import { isDue, type TargetAttempt, targetKey } from "@workspace/lib/run-policy";
import { type AttemptsByPrompt, loadEnabledPromptAttempts } from "@workspace/lib/target-attempts";
import type { JobInsert } from "pg-boss";
import { getBoss } from "../boss";
import { orgsOverDailyCeiling } from "../daily-ceiling";
import { loadPlannedPrompts, type PlannedPrompt } from "../run-plans";

const INSERT_BATCH_SIZE = 1000;

/** Someone is waiting on a target that is new or was asked for, so it goes ahead of routine runs. */
const PRIORITY = { routine: 0, awaited: 10 } as const;

const CEILING_ALERT_THROTTLE_MS = 30 * 60 * 1000;
const lastCeilingAlertMs = new Map<string, number>();

function runTargetJob(
	data: RunTargetData,
	provider: string,
	attempt: TargetAttempt | undefined,
): JobInsert<RunTargetData> {
	const isAwaited = !attempt || attempt.runRequestedAt !== null;
	return {
		data,
		singletonKey: runTargetSingletonKey(data),
		group: { id: provider },
		priority: isAwaited ? PRIORITY.awaited : PRIORITY.routine,
	};
}

function dueJobs(prompt: PlannedPrompt, attempts: AttemptsByPrompt, now: Date): JobInsert<RunTargetData>[] {
	const jobs = new Map<string, JobInsert<RunTargetData>>();
	for (const target of prompt.plan.targets) {
		const key = targetKey(target.config);
		const attempt = attempts.get(prompt.id)?.get(key);
		if (!isDue(target, attempt, now)) continue;
		jobs.set(key, runTargetJob({ promptId: prompt.id, targetKey: key }, target.config.provider, attempt));
	}
	return [...jobs.values()];
}

function reportCeilingHit(organizationId: string): void {
	const now = Date.now();
	if (now - (lastCeilingAlertMs.get(organizationId) ?? 0) < CEILING_ALERT_THROTTLE_MS) return;
	lastCeilingAlertMs.set(organizationId, now);
	console.warn(`[schedule-prompts] Org ${organizationId} is over its daily run ceiling; holding its prompts`);
	Sentry.withScope((scope) => {
		scope.setLevel("warning");
		scope.setTag("scheduler", "org-daily-ceiling");
		scope.setFingerprint(["org-daily-ceiling", organizationId]);
		Sentry.captureMessage(`Org ${organizationId} hit its daily run ceiling`, "warning");
	});
}

/**
 * Queues every target that is due. Nothing is queued ahead of time, so a lost job, a changed plan or
 * a missed pass needs no repair: the next pass works it out again.
 */
export async function schedulePromptsJob(): Promise<{ due: number; queued: number }> {
	const [{ planned, entitlementsByOrg }, attempts] = await Promise.all([
		loadPlannedPrompts(),
		loadEnabledPromptAttempts(db),
	]);
	const now = new Date();
	const dueByOrg = new Map<string, JobInsert<RunTargetData>[]>();
	for (const prompt of planned) {
		const jobs = dueJobs(prompt, attempts, now);
		if (jobs.length === 0) continue;
		const forOrg = dueByOrg.get(prompt.organizationId);
		if (forOrg) forOrg.push(...jobs);
		else dueByOrg.set(prompt.organizationId, jobs);
	}

	const overCeiling = await orgsOverDailyCeiling(
		new Map([...entitlementsByOrg].filter(([organizationId]) => dueByOrg.has(organizationId))),
	);
	for (const organizationId of overCeiling) {
		reportCeilingHit(organizationId);
		dueByOrg.delete(organizationId);
	}

	const jobs = [...dueByOrg.values()].flat();
	let queued = 0;
	for (let i = 0; i < jobs.length; i += INSERT_BATCH_SIZE) {
		const ids = await getBoss().insert(RUN_TARGET_QUEUE, jobs.slice(i, i + INSERT_BATCH_SIZE), { returnId: true });
		queued += ids?.length ?? 0;
	}
	if (queued > 0) console.log(`[schedule-prompts] Queued ${queued} of ${jobs.length} due targets`);
	return { due: jobs.length, queued };
}
