export const SCHEDULE_PROMPTS_QUEUE = "schedule-prompts";
export const RUN_TARGET_QUEUE = "run-target";

/** `stately` holds one pass running and one waiting, so a wake-up during a pass gets a pass of its own. */
export const SCHEDULE_PROMPTS_QUEUE_OPTIONS = {
	policy: "stately",
	retryLimit: 0,
	expireInSeconds: 5 * 60,
	deleteAfterSeconds: 24 * 60 * 60,
} as const;

/**
 * A retry would pay for the provider calls again, so a failure waits for the scheduler's backoff
 * instead, and the expiry outlasts the slowest provider's task ceiling. The heartbeat frees the
 * target of a worker that died sooner than that, but not of one that only lost the database briefly.
 */
export const RUN_TARGET_QUEUE_OPTIONS = {
	policy: "exclusive",
	retryLimit: 0,
	expireInSeconds: 90 * 60,
	heartbeatSeconds: 10 * 60,
} as const;

export interface RunTargetData {
	promptId: string;
	targetKey: string;
}

export function runTargetSingletonKey({ promptId, targetKey }: RunTargetData): string {
	return `${promptId}|${targetKey}`;
}
