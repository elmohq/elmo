import { randomUUID } from "node:crypto";
import { db } from "@workspace/lib/db/db";
import { PROCESS_PROMPT_QUEUE, promptSingletonKey, schedulePromptJob } from "@workspace/lib/queues/prompt-jobs";
import { sql } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { getBoss } from "@/lib/boss-client";
import { expeditePromptRuns } from "@/lib/expedite-prompts";
import { createPromptJobScheduler, sendImmediatePromptJob } from "@/lib/job-scheduler";

let promptId: string;

beforeEach(() => {
	promptId = randomUUID();
});

afterEach(async () => {
	await db.execute(sql`DELETE FROM pgboss.job WHERE data->>'promptId' = ${promptId}`);
});

afterAll(async () => {
	await (await getBoss()).stop({ graceful: false });
});

async function queuedJobs() {
	return (await getBoss()).findJobs(PROCESS_PROMPT_QUEUE, { key: promptSingletonKey(promptId), queued: true });
}

describe("prompt scheduling from the web app", () => {
	it("queues one long-lived cycle without automatic retries for concurrent requests", async () => {
		await Promise.all([createPromptJobScheduler(promptId), createPromptJobScheduler(promptId)]);
		const jobs = await queuedJobs();
		expect(jobs).toHaveLength(1);
		expect(jobs[0].retryLimit).toBe(0);
		expect(jobs[0].expireInSeconds).toBeGreaterThanOrEqual(60 * 60);
	});

	it("expedites just one run when a prompt has both a cadence job and a retry", async () => {
		const boss = await getBoss();
		await schedulePromptJob(boss, promptId, { kind: "follow-up", delayHours: 24, consecutiveFailures: 0 });
		await boss.send(
			PROCESS_PROMPT_QUEUE,
			{ promptId, consecutiveFailures: 3 },
			{
				singletonKey: promptSingletonKey(promptId),
				startAfter: 3600,
			},
		);

		await expeditePromptRuns([promptId]);

		const jobs = await queuedJobs();
		expect(jobs).toMatchObject([{ data: { promptId, consecutiveFailures: 3 } }]);
		expect(jobs[0].startAfter.getTime()).toBeLessThanOrEqual(Date.now());
	});

	it.each([
		["a manual retry", sendImmediatePromptJob],
		["a platform change", (id: string) => expeditePromptRuns([id])],
	] as const)("brings the waiting run forward for %s without losing its streak", async (_, request) => {
		const boss = await getBoss();
		await schedulePromptJob(boss, promptId, { kind: "follow-up", delayHours: 4, consecutiveFailures: 5 });
		await request(promptId);

		const jobs = await queuedJobs();
		expect(jobs).toHaveLength(1);
		expect(jobs[0].data).toMatchObject({ promptId, consecutiveFailures: 5 });
		expect(jobs[0].startAfter.getTime()).toBeLessThanOrEqual(Date.now());
		expect(jobs[0].retryLimit).toBe(0);
	});
});
