import { randomUUID } from "node:crypto";
import { db } from "@workspace/lib/db/db";
import {
	brands,
	organization,
	promptRuns,
	prompts,
	promptTargetAttempts,
	subscription,
	usageEvents,
} from "@workspace/lib/db/schema";
import * as providers from "@workspace/lib/providers";
import {
	RUN_TARGET_QUEUE,
	RUN_TARGET_QUEUE_OPTIONS,
	type RunTargetData,
	runTargetSingletonKey,
} from "@workspace/lib/queues/target-jobs";
import { requestRuns } from "@workspace/lib/target-attempts";
import { eq, sql } from "drizzle-orm";
import type { Job } from "pg-boss";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../telemetry", () => ({ trackWorkerEvent: vi.fn() }));
vi.mock("./derive-runs", () => ({ DERIVE_PRIORITY: { new: 1 }, sendDeriveRuns: vi.fn(async () => {}) }));
vi.mock("@workspace/lib/providers", async (original) => {
	const actual = await original<typeof providers>();
	return { ...actual, getProvider: vi.fn(actual.getProvider) };
});

import { getBoss } from "../boss";
import { runTargetJob } from "./run-target";
import { schedulePromptsJob } from "./schedule-prompts";

const CHATGPT = "chatgpt::stub::web";
const GEMINI = "gemini::stub::web";
const HOUR = 60 * 60 * 1000;
const hoursAgo = (hours: number) => new Date(Date.now() - hours * HOUR);

let brandId: string;

beforeAll(async () => {
	const boss = getBoss();
	await boss.start();
	await boss.createQueue(RUN_TARGET_QUEUE, RUN_TARGET_QUEUE_OPTIONS);
});

afterAll(() => getBoss().stop({ graceful: false }));

beforeEach(async () => {
	vi.stubEnv("SCRAPE_TARGETS", "chatgpt:stub:online,gemini:stub:online");
	vi.stubEnv("RUNS_PER_PROMPT", "2");
	vi.stubEnv("DEPLOYMENT_MODE", "local");
	brandId = `brand-${randomUUID()}`;
	await db.insert(organization).values({ id: brandId, name: brandId, slug: brandId, createdAt: new Date() });
	await db.insert(brands).values({
		id: brandId,
		organizationId: brandId,
		name: "Acme",
		website: "https://acme.example",
		onboarded: true,
		country: "DE",
		language: "de",
	});
});

afterEach(async () => {
	vi.mocked(providers.getProvider).mockReset();
	const actual = await vi.importActual<typeof providers>("@workspace/lib/providers");
	vi.mocked(providers.getProvider).mockImplementation(actual.getProvider);
	await db.execute(
		sql`DELETE FROM pgboss.job WHERE data->>'promptId' IN (SELECT id::text FROM prompts WHERE brand_id = ${brandId})`,
	);
	await db.delete(usageEvents).where(eq(usageEvents.brandId, brandId));
	await db.delete(subscription).where(eq(subscription.referenceId, brandId));
	await db.delete(promptRuns).where(eq(promptRuns.brandId, brandId));
	await db.delete(prompts).where(eq(prompts.brandId, brandId));
	await db.delete(brands).where(eq(brands.id, brandId));
	await db.delete(organization).where(eq(organization.id, brandId));
	vi.unstubAllEnvs();
});

async function createPrompt(values: Partial<typeof prompts.$inferInsert> = {}): Promise<string> {
	const [{ id }] = await db
		.insert(prompts)
		.values({ brandId, value: "bestes CRM", ...values })
		.returning({ id: prompts.id });
	return id;
}

function stubProvider(run: () => Promise<void>) {
	const calls = vi.fn(async () => {
		await run();
		return { rawOutput: {}, webQueries: [], textContent: "", citations: [] };
	});
	vi.mocked(providers.getProvider).mockReturnValue({ run: calls } as unknown as providers.Provider);
	return calls;
}

const run = (promptId: string, targetKey = CHATGPT) =>
	runTargetJob([{ data: { promptId, targetKey } } as Job<RunTargetData>]);

async function queuedTargets(promptId: string): Promise<string[]> {
	const { rows } = await db.execute<{ key: string }>(sql`
		SELECT data->>'targetKey' AS key FROM pgboss.job
		WHERE name = ${RUN_TARGET_QUEUE} AND state = 'created' AND data->>'promptId' = ${promptId} ORDER BY 1`);
	return rows.map((row) => row.key);
}

const setAttempt = (promptId: string, targetKey: string, lastAttemptAt: Date, attemptsSinceSuccess = 0) =>
	db.insert(promptTargetAttempts).values({ promptId, targetKey, lastAttemptAt, attemptsSinceSuccess });

const attemptsSinceSuccess = async (promptId: string) =>
	(await db.select().from(promptTargetAttempts).where(eq(promptTargetAttempts.promptId, promptId)))[0]
		?.attemptsSinceSuccess;

const addRun = (promptId: string, createdAt: Date) =>
	db.insert(promptRuns).values({
		promptId,
		brandId,
		model: "chatgpt",
		provider: "stub",
		version: "stub",
		webSearchEnabled: true,
		rawOutput: {},
		createdAt,
	});

describe("running a target", () => {
	it("samples only that target, from the prompt's own market or else its brand's", async () => {
		const inherited = await createPrompt();
		const own = await createPrompt({ country: "FR", language: "fr" });
		expect(await run(inherited)).toEqual({ attempted: 2, succeeded: 2, errors: [] });
		await run(own);

		const runsOf = (promptId: string) =>
			db
				.select({ model: promptRuns.model, country: promptRuns.country })
				.from(promptRuns)
				.where(eq(promptRuns.promptId, promptId));
		expect(await runsOf(inherited)).toEqual(Array(2).fill({ model: "chatgpt", country: "DE" }));
		expect(await runsOf(own)).toEqual(Array(2).fill({ model: "chatgpt", country: "FR" }));
	});

	it("pays once when two jobs for a target overlap", async () => {
		const promptId = await createPrompt();
		const calls = stubProvider(() => new Promise((resolve) => setTimeout(resolve, 300)));

		const results = await Promise.all([run(promptId), run(promptId)]);

		expect(calls).toHaveBeenCalledTimes(2); // one attempt's two samples
		expect(results).toContainEqual({ attempted: 2, succeeded: 2, errors: [] });
	});

	it("backs off when every sample fails, and recovers on a success", async () => {
		const promptId = await createPrompt();
		stubProvider(() => Promise.reject(new Error("provider down")));
		expect(await run(promptId)).toMatchObject({ succeeded: 0, errors: ["provider down", "provider down"] });
		expect(await run(promptId)).toEqual({ skipped: "not-due" });
		expect(await attemptsSinceSuccess(promptId)).toBe(1);

		await requestRuns(db, promptId, [CHATGPT]);
		stubProvider(async () => {});
		expect(await run(promptId)).toMatchObject({ succeeded: 2 });
		expect(await attemptsSinceSuccess(promptId)).toBe(0);
	});

	it("doesn't pay again for a run saved by a worker that records no attempts", async () => {
		const promptId = await createPrompt();
		await setAttempt(promptId, CHATGPT, hoursAgo(26));
		await addRun(promptId, hoursAgo(1));

		expect(await run(promptId)).toEqual({ skipped: "not-due" });
		await schedulePromptsJob();
		expect(await queuedTargets(promptId)).toEqual([GEMINI]);
	});

	it("measures the interval from the attempt, not from when a slow answer was saved", async () => {
		const promptId = await createPrompt();
		await setAttempt(promptId, CHATGPT, hoursAgo(24));
		await addRun(promptId, hoursAgo(23.2));

		expect(await run(promptId)).toMatchObject({ succeeded: 2 });
	});

	it("keeps the answers saved before an interruption instead of paying for them again", async () => {
		const promptId = await createPrompt();
		let calls = 0;
		stubProvider(() => (++calls === 1 ? Promise.resolve() : new Promise(() => {})));
		void run(promptId);
		await vi.waitFor(async () => expect(await attemptsSinceSuccess(promptId)).toBe(0));

		await db
			.update(promptTargetAttempts)
			.set({ lastAttemptAt: hoursAgo(1) })
			.where(eq(promptTargetAttempts.promptId, promptId));
		expect(await run(promptId)).toEqual({ skipped: "not-due" });
	});

	it("counts a saved run whose success couldn't be recorded", async () => {
		const promptId = await createPrompt();
		await setAttempt(promptId, CHATGPT, hoursAgo(2), 1);
		await addRun(promptId, hoursAgo(1.9));

		expect(await run(promptId)).toEqual({ skipped: "not-due" });
		expect(await attemptsSinceSuccess(promptId)).toBe(0);
	});

	it("counts a run an older worker saved a short cadence after the last attempt", async () => {
		vi.stubEnv("DEFAULT_DELAY_HOURS", "1");
		const promptId = await createPrompt();
		await setAttempt(promptId, CHATGPT, hoursAgo(1.25), 0);
		await addRun(promptId, hoursAgo(0.2));

		expect(await run(promptId)).toEqual({ skipped: "not-due" });
	});

	it("runs the prompts a plan covers when older ones belong to a disabled brand", async () => {
		vi.stubEnv("DEPLOYMENT_MODE", "cloud");
		vi.stubEnv("SCRAPE_TARGETS", "chatgpt:stub");
		await db.insert(subscription).values({ id: brandId, plan: "basic", referenceId: brandId, status: "active" });
		await db
			.update(brands)
			.set({ enabledModels: ["chatgpt"] })
			.where(eq(brands.id, brandId));
		const promptId = await createPrompt();
		const disabledBrandId = `${brandId}-off`;
		await db.insert(brands).values({
			id: disabledBrandId,
			organizationId: brandId,
			name: "Off",
			website: "https://off.example",
			enabled: false,
		});
		try {
			await db.insert(prompts).values(
				Array.from({ length: 1000 }, (_, n) => ({
					brandId: disabledBrandId,
					value: `older ${n}`,
					createdAt: new Date("2020-01-01"),
				})),
			);
			expect(await run(promptId, "chatgpt::stub::base")).toMatchObject({ succeeded: 1 });
		} finally {
			await db.delete(prompts).where(eq(prompts.brandId, disabledBrandId));
			await db.delete(brands).where(eq(brands.id, disabledBrandId));
		}
	});

	it("skips a prompt disabled while its job waited", async () => {
		const promptId = await createPrompt({ enabled: false });
		expect(await run(promptId)).toEqual({ skipped: "disabled" });
	});
});

describe("scheduling prompts", () => {
	it("queues each due target once, however many passes run before a worker gets to it", async () => {
		const promptId = await createPrompt();
		await schedulePromptsJob();
		await Promise.all([schedulePromptsJob(), schedulePromptsJob()]);
		expect(await queuedTargets(promptId)).toEqual([CHATGPT, GEMINI]);
	});

	it("retries a failing target without rerunning its healthy sibling", async () => {
		const promptId = await createPrompt();
		await setAttempt(promptId, CHATGPT, hoursAgo(1));
		await setAttempt(promptId, GEMINI, hoursAgo(1), 1);
		await schedulePromptsJob();
		expect(await queuedTargets(promptId)).toEqual([GEMINI]);
	});

	it("runs a request made during a run once that run ends", async () => {
		const promptId = await createPrompt();
		await setAttempt(promptId, CHATGPT, hoursAgo(0));
		await setAttempt(promptId, GEMINI, hoursAgo(0));
		const boss = getBoss();
		const data = { promptId, targetKey: CHATGPT };
		const id = await boss.send(RUN_TARGET_QUEUE, data, { singletonKey: runTargetSingletonKey(data) });
		if (!id) throw new Error("the job was not queued");
		await db.execute(sql`UPDATE pgboss.job SET state = 'active', started_on = now() WHERE id = ${id}::uuid`);

		await requestRuns(db, promptId, [CHATGPT]);
		await schedulePromptsJob();
		expect(await queuedTargets(promptId)).toEqual([]);

		await boss.complete(RUN_TARGET_QUEUE, id);
		await schedulePromptsJob();
		expect(await queuedTargets(promptId)).toEqual([CHATGPT]);
	});

	it("leaves disabled prompts and disabled brands alone", async () => {
		const disabled = await createPrompt({ enabled: false });
		const enabled = await createPrompt();
		await db.update(brands).set({ enabled: false }).where(eq(brands.id, brandId));
		await schedulePromptsJob();
		expect([...(await queuedTargets(disabled)), ...(await queuedTargets(enabled))]).toEqual([]);
	});

	it("holds an org at its daily ceiling, and one without a plan altogether", async () => {
		vi.stubEnv("DEPLOYMENT_MODE", "cloud");
		vi.stubEnv("SCRAPE_TARGETS", "chatgpt:stub");
		await db
			.update(brands)
			.set({ enabledModels: ["chatgpt"] })
			.where(eq(brands.id, brandId));
		const promptId = await createPrompt();
		await schedulePromptsJob();
		expect(await queuedTargets(promptId)).toEqual([]);

		await db.insert(subscription).values({ id: brandId, plan: "basic", referenceId: brandId, status: "active" });
		await db.execute(sql`
			INSERT INTO usage_events (organization_id, brand_id, event_type)
			SELECT ${brandId}, ${brandId}, 'prompt_run' FROM generate_series(1, 20000)`);
		await schedulePromptsJob();
		expect(await queuedTargets(promptId)).toEqual([]);

		await db.delete(usageEvents).where(eq(usageEvents.brandId, brandId));
		await schedulePromptsJob();
		expect(await queuedTargets(promptId)).toEqual(["chatgpt::stub::base"]);
	});
});
