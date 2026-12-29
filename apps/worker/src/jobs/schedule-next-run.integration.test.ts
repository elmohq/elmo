import { randomUUID } from "node:crypto";
import { db } from "@workspace/lib/db/db";
import { PROCESS_PROMPT_QUEUE, PROMPT_JOB_OPTIONS, promptSingletonKey } from "@workspace/lib/queues/prompt-jobs";
import { sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getBoss } from "../boss";
import { scheduleNextRun } from "./process-prompt";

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
	return getBoss().findJobs(PROCESS_PROMPT_QUEUE, { data: { promptId }, queued: true });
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
	it("leaves a blocked follow-up to maintenance when there is no failure streak", async () => {
		await runningJob();

		await scheduleNextRun(promptId, 2, 0);

		expect(await queuedJobs()).toHaveLength(0);
	});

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

	it("queues a single follow-up when several sends hit the running job's slot", async () => {
		await runningJob();
		const attempts = Array.from({ length: 5 });
		await Promise.all(attempts.flatMap(() => [db.execute(sql`SELECT 1`), queuedJobs()]));

		await Promise.all(attempts.map(() => scheduleNextRun(promptId, 2, 4)));

		expect(await queuedJobs()).toMatchObject([{ data: { consecutiveFailures: 4 } }]);
	});

	it("brings a later cadence job forward when the retry hits an occupied slot", async () => {
		await runningJob();
		await getBoss().send(
			PROCESS_PROMPT_QUEUE,
			{ promptId },
			{
				singletonKey: promptSingletonKey(promptId),
				startAfter: 24 * 3600,
				...PROMPT_JOB_OPTIONS,
			},
		);

		await scheduleNextRun(promptId, 2, 4);

		const jobs = await queuedJobs();
		expect(jobs).toMatchObject([{ data: { consecutiveFailures: 4 } }]);
		const delaySeconds = (jobs[0].startAfter.getTime() - Date.now()) / 1000;
		expect(delaySeconds).toBeGreaterThan(2 * 3600 - 60);
		expect(delaySeconds).toBeLessThanOrEqual(2 * 3600);
	});

	it("carries the streak onto a waiting manual retry without delaying it", async () => {
		await runningJob();
		await getBoss().send(PROCESS_PROMPT_QUEUE, { promptId }, PROMPT_JOB_OPTIONS);
		const [manual] = await queuedJobs();

		await scheduleNextRun(promptId, 2, 4);

		expect(await queuedJobs()).toMatchObject([{ startAfter: manual.startAfter, data: { consecutiveFailures: 4 } }]);
	});
});
