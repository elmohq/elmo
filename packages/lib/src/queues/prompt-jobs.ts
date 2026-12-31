export const PROCESS_PROMPT_QUEUE = "process-prompt";

// A retry or mid-run expiry would pay for the whole provider fan-out twice, so the expiry
// outlasts the slowest provider's task ceiling and failures recover via reschedule instead.
export const PROMPT_JOB_OPTIONS = {
	retryLimit: 0,
	expireInSeconds: 90 * 60,
} as const;

export const PROMPT_SINGLETON_SECONDS = 60 * 60;

export function promptSingletonKey(promptId: string): string {
	return `prompt-${promptId}`;
}

/**
 * One pg-boss group per prompt. The worker runs a single active job per group
 * (`PROMPT_WORK_OPTIONS`), so a second job for the same prompt waits for the running cycle
 * instead of starting a parallel one. Without the group, a manual retry or a platform added
 * mid-run starts a second cycle while the first is still waiting on the provider: both read the
 * same last-run rows, both see the target as due, and both pay for it.
 *
 * The group id is the singleton key so the two can never drift apart.
 */
export function promptJobGroup(promptId: string): { id: string } {
	return { id: promptSingletonKey(promptId) };
}

/**
 * Worker options for the prompt queue: different prompts still run in parallel, one cycle at a
 * time per prompt. A job that is waiting in the group is not skipped — it starts when the active
 * cycle finishes and re-reads which targets are due, so a retry or a new platform is still picked
 * up promptly.
 */
export const PROMPT_WORK_OPTIONS = {
	localConcurrency: 10,
	groupConcurrency: 1,
} as const;

export interface PromptJobSchedule {
	/** Seconds the job waits, and the throttle slot it holds against a duplicate enqueue. */
	singletonSeconds: number;
	/** Seconds before the job may start; omitted when the job is due now. */
	startAfter?: number;
}

/**
 * Options for every enqueue of the prompt queue, so no path can send a job outside its prompt's
 * group. Keeping the group here means a new enqueue site cannot forget it.
 */
export function promptJobSendOptions(promptId: string, schedule: PromptJobSchedule) {
	return {
		singletonKey: promptSingletonKey(promptId),
		group: promptJobGroup(promptId),
		singletonSeconds: schedule.singletonSeconds,
		...(schedule.startAfter === undefined ? {} : { startAfter: schedule.startAfter }),
		...PROMPT_JOB_OPTIONS,
	};
}
