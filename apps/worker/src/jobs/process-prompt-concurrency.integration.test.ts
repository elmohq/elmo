import { randomUUID } from "node:crypto";
import { db } from "@workspace/lib/db/db";
import { brands, organization, promptRuns, prompts, usageEvents } from "@workspace/lib/db/schema";
import {
	PROCESS_PROMPT_QUEUE,
	PROMPT_JOB_OPTIONS,
	PROMPT_WORK_OPTIONS,
	promptJobSendOptions,
} from "@workspace/lib/queues/prompt-jobs";
import { stub } from "@workspace/lib/providers/registry/stub";
import { eq } from "drizzle-orm";
import { PgBoss } from "pg-boss";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../boss", () => ({ getBoss: () => ({ send: vi.fn(async () => "job") }) }));
vi.mock("../telemetry", () => ({ trackWorkerEvent: vi.fn() }));

import { type ProcessPromptData, processPromptJob } from "./process-prompt";

const TARGETS = "chatgpt:stub:online";

let brandId: string;
let boss: PgBoss | undefined;

beforeEach(async () => {
	vi.stubEnv("SCRAPE_TARGETS", TARGETS);
	vi.stubEnv("DEPLOYMENT_MODE", "local");
	brandId = `brand-${randomUUID()}`;
	await db.insert(organization).values({ id: brandId, name: brandId, slug: brandId, createdAt: new Date() });
});

afterEach(async () => {
	await boss?.stop({ wait: true });
	boss = undefined;
	await db.delete(usageEvents).where(eq(usageEvents.brandId, brandId));
	await db.delete(promptRuns).where(eq(promptRuns.brandId, brandId));
	await db.delete(prompts).where(eq(prompts.brandId, brandId));
	await db.delete(brands).where(eq(brands.id, brandId));
	await db.delete(organization).where(eq(organization.id, brandId));
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
});

async function createPrompt(value: string): Promise<string> {
	await db.insert(brands).values({
		id: brandId,
		organizationId: brandId,
		name: "Acme",
		website: "https://acme.example",
		onboarded: true,
		country: "US",
		language: "en",
	});
	const [{ id }] = await db
		.insert(prompts)
		.values({ brandId, value })
		.returning({ id: prompts.id });
	return id;
}

/** Waits until the run count has stopped moving, so a second cycle's insert is never read early. */
async function settledRunCount(promptId: string): Promise<number> {
	const deadline = Date.now() + 30_000;
	let last = -1;
	let stableSince = Date.now();
	while (Date.now() < deadline) {
		const rows = await db.select({ id: promptRuns.id }).from(promptRuns).where(eq(promptRuns.promptId, promptId));
		if (rows.length !== last) {
			last = rows.length;
			stableSince = Date.now();
		} else if (Date.now() - stableSince > 3_000) {
			return last;
		}
		await new Promise((resolve) => setTimeout(resolve, 250));
	}
	return last;
}

describe("prompt queue concurrency", () => {
	it("pays for a target once when a second job for the same prompt arrives mid-cycle", async () => {
		const promptId = await createPrompt("best CRM");

		// Hold the first cycle inside the provider: that is the window where a second job used to
		// start its own cycle, read the same empty last-run rows, and pay for the target again.
		const runSpy = vi.spyOn(stub, "run").mockImplementation(async (_model: string, prompt: string) => {
			await new Promise((resolve) => setTimeout(resolve, 2_000));
			return { rawOutput: { answer_markdown: prompt }, webQueries: [], modelVersion: "stub" };
		});

		boss = new PgBoss({
			connectionString: process.env.DATABASE_URL,
			schema: "pgboss",
			supervise: false,
			schedule: false,
		});
		await boss.start();
		await boss.createQueue(PROCESS_PROMPT_QUEUE, PROMPT_JOB_OPTIONS);
		await boss.work<ProcessPromptData>(PROCESS_PROMPT_QUEUE, PROMPT_WORK_OPTIONS, processPromptJob);

		// The throttle slot is one second here, so the second send is accepted while the first job
		// is still running. That is how a sweep or a manual retry gets a second job for the same
		// prompt accepted in production.
		await boss.send(PROCESS_PROMPT_QUEUE, { promptId }, promptJobSendOptions(promptId, { singletonSeconds: 1 }));
		await new Promise((resolve) => setTimeout(resolve, 1_500));
		await boss.send(PROCESS_PROMPT_QUEUE, { promptId }, promptJobSendOptions(promptId, { singletonSeconds: 1 }));

		const runs = await settledRunCount(promptId);

		expect(runSpy).toHaveBeenCalledTimes(1);
		expect(runs).toBe(1);
	});
});
