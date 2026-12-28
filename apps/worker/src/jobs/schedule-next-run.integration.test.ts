import { randomUUID } from "node:crypto";
import { db } from "@workspace/lib/db/db";
import {
	PROCESS_PROMPT_QUEUE,
	PROMPT_JOB_OPTIONS,
	promptSingletonKey,
	schedulePromptJob,
} from "@workspace/lib/queues/prompt-jobs";
import { sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getBoss } from "../boss";
import { PROMPT_WORK_OPTIONS, scheduleNextRun } from "./process-prompt";

let promptId: string;

beforeAll(async () => {
	const boss = getBoss();
	await boss.start();
	await boss.createQueue(PROCESS_PROMPT_QUEUE, PROMPT_JOB_OPTIONS);
});

afterAll(async () => {
	await getBoss().stop({ graceful: false });
});

beforeEach(() => {
	promptId = randomUUID();
});

afterEach(async () => {
	await db.execute(sql`DELETE FROM pgboss.job WHERE data->>'promptId' = ${promptId}`);
});

async function queuedJobs() {
	return getBoss().findJobs(PROCESS_PROMPT_QUEUE, { key: promptSingletonKey(promptId), queued: true });
}

async function runningJob(): Promise<string> {
	const id = await getBoss().send(
		PROCESS_PROMPT_QUEUE,
		{ promptId, consecutiveFailures: 1 },
		{ singletonKey: promptSingletonKey(promptId), singletonSeconds: 2 * 60 * 60, ...PROMPT_JOB_OPTIONS },
	);
	if (!id) throw new Error("pg-boss did not queue the job");
	await db.execute(sql`UPDATE pgboss.job SET state = 'active', started_on = now() WHERE id = ${id}::uuid`);
	return id;
}

describe("scheduleNextRun", () => {
	it("queues the follow-up while the prompt's job is still running", async () => {
		await runningJob();

		await scheduleNextRun(promptId, 2, 2);

		expect(await queuedJobs()).toMatchObject([{ data: { consecutiveFailures: 2 } }]);
	});

	it("queues the follow-up after an earlier job for the prompt has finished", async () => {
		const id = await runningJob();
		await getBoss().complete(PROCESS_PROMPT_QUEUE, id);

		await scheduleNextRun(promptId, 2, 3);

		expect(await queuedJobs()).toMatchObject([{ data: { consecutiveFailures: 3 } }]);
	});

	it("does not add a second job when one is already waiting to run", async () => {
		await scheduleNextRun(promptId, 2, 0);
		await scheduleNextRun(promptId, 2, 0);

		expect(await queuedJobs()).toHaveLength(1);
	});

	it("queues one follow-up when two cycles of a prompt finish at once", async () => {
		// Connections opened on demand would stagger the calls and hide a race between them.
		await Promise.all(Array.from({ length: 5 }, () => db.execute(sql`SELECT pg_sleep(0.05)`)));

		await Promise.all(Array.from({ length: 5 }, () => scheduleNextRun(promptId, 24, 0)));

		expect(await queuedJobs()).toHaveLength(1);
	});

	it("moves a later cadence job to the retry time and protects it from stale maintenance", async () => {
		await scheduleNextRun(promptId, 24, 0);
		await scheduleNextRun(promptId, 0.25, 1);
		await schedulePromptJob(getBoss(), promptId, { kind: "maintenance" });

		const jobs = await queuedJobs();
		expect(jobs).toMatchObject([{ data: { consecutiveFailures: 1 } }]);
		const delaySeconds = (jobs[0].startAfter.getTime() - Date.now()) / 1000;
		expect(delaySeconds).toBeGreaterThan(14 * 60);
		expect(delaySeconds).toBeLessThanOrEqual(15 * 60);
	});

	it("passes the streak to an earlier run without postponing it", async () => {
		await scheduleNextRun(promptId, 1, 0);
		const [earlier] = await queuedJobs();
		await scheduleNextRun(promptId, 2, 4);

		expect(await queuedJobs()).toMatchObject([{ startAfter: earlier.startAfter, data: { consecutiveFailures: 4 } }]);
	});

	it("keeps one immediate retry when a request and a failed cycle race", async () => {
		await Promise.all([schedulePromptJob(getBoss(), promptId, { kind: "request" }), scheduleNextRun(promptId, 2, 4)]);

		const jobs = await queuedJobs();
		expect(jobs).toMatchObject([{ data: { consecutiveFailures: 4 } }]);
		expect(jobs[0].startAfter.getTime()).toBeLessThanOrEqual(Date.now());
	});

	it("runs a requested cycle only after the active one finishes", async () => {
		const boss = getBoss();
		await schedulePromptJob(boss, promptId, { kind: "request" });
		const [active] = await boss.fetch(PROCESS_PROMPT_QUEUE, PROMPT_WORK_OPTIONS);
		expect(active.data).toMatchObject({ promptId });

		await schedulePromptJob(boss, promptId, { kind: "request" });
		expect(await boss.fetch(PROCESS_PROMPT_QUEUE, PROMPT_WORK_OPTIONS)).toHaveLength(0);
		await scheduleNextRun(promptId, 0.25, 1);
		await boss.complete(PROCESS_PROMPT_QUEUE, active.id);

		const next = await boss.fetch(PROCESS_PROMPT_QUEUE, PROMPT_WORK_OPTIONS);
		expect(next).toMatchObject([{ data: { promptId, consecutiveFailures: 1 } }]);
		expect(await queuedJobs()).toHaveLength(0);
	});

	it("does not overlap a running job from before per-prompt groups", async () => {
		await runningJob();
		await schedulePromptJob(getBoss(), promptId, { kind: "request" });
		expect(await queuedJobs()).toHaveLength(0);
	});
});
