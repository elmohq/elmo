import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("@workspace/lib/db/db", () => ({ db: {} }));
vi.mock("@workspace/lib/daily-ceiling", () => ({ orgsOverDailyCeiling: vi.fn() }));
vi.mock("@workspace/lib/target-attempts", () => ({ loadEnabledPromptAttempts: () => new Promise(() => {}) }));
vi.mock("../boss", () => ({ getBoss: vi.fn() }));
vi.mock("../run-plans", () => ({ loadPlannedPrompts: () => new Promise(() => {}) }));

import { schedulePromptsJob } from "./schedule-prompts";

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
});

it("gives up on a pass whose queries never return, so the next one can start", async () => {
	const pass = expect(schedulePromptsJob()).rejects.toThrow("timed out");
	await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
	await pass;
});
