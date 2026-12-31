import { failureBackoffHours } from "./backoff";
import { type PromptRunPlan, type TargetPlan, targetKey, targetOverdueStatus } from "./policy";

const HOUR_MS = 60 * 60 * 1000;

/** Grace before an overdue prompt counts toward the Sentry alert. */
export const OVERDUE_ALERT_GRACE_MS = 30 * 60 * 1000;

export interface TargetAttempt {
	lastAttemptAt: Date;
	/** Counts an attempt from its start, so one whose worker died reads as failed. */
	attemptsSinceSuccess: number;
	runRequestedAt: Date | null;
}

/** When a target should next be sent to its provider; null means it never has been, so now. */
export function nextAttemptAt(target: Pick<TargetPlan, "intervalHours">, attempt: TargetAttempt | undefined) {
	if (!attempt) return null;
	if (attempt.runRequestedAt) return attempt.runRequestedAt;
	const waitHours = failureBackoffHours(attempt.attemptsSinceSuccess, target.intervalHours);
	return new Date(attempt.lastAttemptAt.getTime() + waitHours * HOUR_MS);
}

export function isDue(
	target: Pick<TargetPlan, "intervalHours">,
	attempt: TargetAttempt | undefined,
	now: Date,
): boolean {
	const next = nextAttemptAt(target, attempt);
	return next === null || next <= now;
}

export function isPromptOverdue(
	prompt: { createdAt: Date; plan: PromptRunPlan; lastRunAtByKey: Map<string, Date> },
	now: Date,
): boolean {
	return prompt.plan.targets.some(
		(target) =>
			targetOverdueStatus({
				intervalHours: target.intervalHours,
				lastRunAt: prompt.lastRunAtByKey.get(targetKey(target.config)),
				promptCreatedAt: prompt.createdAt,
				now: now.getTime(),
				graceMs: OVERDUE_ALERT_GRACE_MS,
			}).isOverdue,
	);
}

/** Wide enough that the slowest cadence still sees its last run, bounded so it doesn't scan all of prompt_runs. */
export function lastRunQueryWindowMs(maxIntervalHours: number): number {
	return 2 * maxIntervalHours * HOUR_MS + OVERDUE_ALERT_GRACE_MS;
}
