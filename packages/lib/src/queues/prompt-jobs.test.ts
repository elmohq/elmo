import { describe, expect, it } from "vitest";
import {
	PROMPT_JOB_OPTIONS,
	PROMPT_SINGLETON_SECONDS,
	PROMPT_WORK_OPTIONS,
	promptJobGroup,
	promptJobSendOptions,
	promptSingletonKey,
} from "./prompt-jobs";

describe("prompt job options", () => {
	it("sends every job for a prompt into that prompt's group", () => {
		const first = promptJobSendOptions("prompt-a", { singletonSeconds: PROMPT_SINGLETON_SECONDS });
		const second = promptJobSendOptions("prompt-a", { singletonSeconds: 60, startAfter: 60 });
		const other = promptJobSendOptions("prompt-b", { singletonSeconds: PROMPT_SINGLETON_SECONDS });

		expect(first.group).toEqual({ id: promptSingletonKey("prompt-a") });
		expect(second.group).toEqual(first.group);
		expect(other.group.id).not.toBe(first.group.id);
	});

	it("keeps the group id equal to the singleton key, so one prompt cannot be split in two", () => {
		expect(promptJobGroup("prompt-a")).toEqual({ id: promptSingletonKey("prompt-a") });
		expect(promptJobSendOptions("prompt-a", { singletonSeconds: 1 }).singletonKey).toBe(
			promptJobSendOptions("prompt-a", { singletonSeconds: 900 }).group.id,
		);
	});

	it("carries the throttle, the delay and the no-retry policy", () => {
		expect(promptJobSendOptions("prompt-a", { singletonSeconds: 60, startAfter: 60 })).toEqual({
			singletonKey: "prompt-prompt-a",
			group: { id: "prompt-prompt-a" },
			singletonSeconds: 60,
			startAfter: 60,
			...PROMPT_JOB_OPTIONS,
		});

		// A job that is due now must not carry startAfter at all: pg-boss reads it as a delay.
		expect(promptJobSendOptions("prompt-a", { singletonSeconds: PROMPT_SINGLETON_SECONDS })).not.toHaveProperty(
			"startAfter",
		);
	});

	it("allows one active cycle per prompt while different prompts still run in parallel", () => {
		expect(PROMPT_WORK_OPTIONS.groupConcurrency).toBe(1);
		expect(PROMPT_WORK_OPTIONS.localConcurrency).toBeGreaterThan(1);
	});
});
