import { randomUUID } from "node:crypto";
import { db } from "@workspace/lib/db/db";
import { brands, prompts, promptTargetAttempts, subscription } from "@workspace/lib/db/schema";
import {
	RUN_TARGET_QUEUE,
	RUN_TARGET_QUEUE_OPTIONS,
	SCHEDULE_PROMPTS_QUEUE,
	SCHEDULE_PROMPTS_QUEUE_OPTIONS,
} from "@workspace/lib/queues/target-jobs";
import { eq, inArray, like, sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getBoss } from "@/lib/boss-client";
import {
	findLastFinishedJobs,
	listAdminBrands,
	loadAdminBrandDetail,
	loadAdminTrends,
	runTargetsNow,
} from "@/server/admin-core";
import { loadNextRunAt } from "@/server/next-run";
import { deletePrompt } from "@/server/prompts-core";
import { createBrand, createPrompt, createRun, deleteBrand, rebuildRollups } from "@/test/integration/stats-fixtures";

const NAME = `Admin Fixture ${Date.now()}`;
const WINDOW = "2026-03-01..2026-03-10";
const all = { lookback: WINDOW, search: NAME, group: null, plan: null, sort: "status", page: 0 } as const;

let late: string;
let churned: string;
let latePrompt: string;

const row = async (id: string) => (await listAdminBrands(all)).rows.find((brand) => brand.id === id);

beforeAll(async () => {
	late = await createBrand({ name: `${NAME} Late` });
	churned = await createBrand({ name: `${NAME} Churned` });
	latePrompt = await createPrompt(late);
	await createPrompt(late, { enabled: false });
	const churnedPrompt = await createPrompt(churned);
	for (const at of ["2026-02-20T12:00:00Z", "2026-03-01T00:05:00Z", "2026-03-04T23:55:00Z"]) {
		await createRun(late, latePrompt, { at, brandMentioned: true });
	}
	await createRun(churned, churnedPrompt, { at: "2026-03-02T12:00:00Z", brandMentioned: false });
	await rebuildRollups(late);
	await rebuildRollups(churned);
	await db
		.update(prompts)
		.set({ createdAt: new Date("2026-02-01T00:00:00Z") })
		.where(inArray(prompts.brandId, [late, churned]));
	await db.insert(subscription).values([
		{ id: `sub-${late}`, plan: "pro", referenceId: late, status: "active" },
		{ id: `sub-${churned}`, plan: "basic", referenceId: churned, status: "canceled", endedAt: new Date("2026-03-03") },
	]);
});

beforeEach(() => {
	vi.stubEnv("DEPLOYMENT_MODE", "local");
	vi.stubEnv("SCRAPE_TARGETS", "chatgpt:brightdata:online");
});

afterEach(() => vi.unstubAllEnvs());

afterAll(async () => {
	for (const id of [late, churned]) {
		await db.delete(subscription).where(eq(subscription.referenceId, id));
		await deleteBrand(id);
	}
});

describe("listAdminBrands", () => {
	it("tells a late account from a churned one on cloud", async () => {
		vi.stubEnv("DEPLOYMENT_MODE", "cloud");
		expect(await row(late)).toMatchObject({
			status: "late",
			plan: { key: "pro", state: "active" },
			trackedPrompts: 1,
			latePrompts: 1,
			failingPrompts: 0,
		});
		expect(await row(churned)).toMatchObject({
			status: "churned",
			plan: { key: "basic", state: "canceled" },
			latePrompts: 0,
		});
		const { groups } = await listAdminBrands(all);
		expect(groups).toEqual({ attention: 1, running: 0, inactive: 1 });
	});

	it.each(["local", "whitelabel"])("shows no plan and expects runs from every brand on %s", async (mode) => {
		vi.stubEnv("DEPLOYMENT_MODE", mode);
		expect(await row(churned)).toMatchObject({ status: "late", plan: null });
	});

	it("counts runs in the window, and the last run whenever it was", async () => {
		expect(await row(late)).toMatchObject({
			runs: 2,
			lastRunAt: "2026-03-04T23:55:00.000Z",
			enabledPrompts: 1,
		});
		const { rows } = await listAdminBrands({ ...all, lookback: "2026-03-08..2026-03-09" });
		expect(rows.find((brand) => brand.id === late)).toMatchObject({ runs: 0, lastRunAt: "2026-03-04T23:55:00.000Z" });
	});

	it("spreads each brand's runs over the window, ending on its last day", async () => {
		expect((await row(late))?.runTrend).toEqual([1, 0, 0, 1, 0, 0, 0, 0, 0, 0]);
		const { rows } = await listAdminBrands({ ...all, lookback: "2026-02-19..2026-03-31" });
		const trend = rows.find((brand) => brand.id === late)?.runTrend ?? [];
		expect(trend).toHaveLength(21);
		expect(trend.flatMap((runs, step) => (runs > 0 ? [[step, runs]] : []))).toEqual([
			[1, 1],
			[5, 1],
			[7, 1],
		]);
	});

	it("shows the last page when the one asked for is gone", async () => {
		const { rows, page } = await listAdminBrands({ ...all, page: 4 });
		expect(page).toBe(0);
		expect(rows).toHaveLength(2);
	});

	it("blames the prompt limit only on brands whose prompts are all past it", async () => {
		vi.stubEnv("DEPLOYMENT_MODE", "cloud");
		const newer = await createBrand({ name: `${NAME} Newer` });
		try {
			await db.update(brands).set({ organizationId: late }).where(eq(brands.id, newer));
			await createPrompt(newer);
			await db.insert(prompts).values(
				Array.from({ length: 500 }, (_, n) => ({
					brandId: late,
					value: `limit filler ${n}`,
					createdAt: new Date("2026-03-01T00:00:00Z"),
				})),
			);
			await db
				.update(brands)
				.set({ enabledModels: ["not-a-model"] })
				.where(eq(brands.id, late));
			expect((await row(newer))?.status).toBe("over_prompt_limit");
			expect((await row(late))?.status).toBe("unscheduled");
		} finally {
			await db.delete(prompts).where(like(prompts.value, "limit filler %"));
			await db.update(brands).set({ enabledModels: null }).where(eq(brands.id, late));
			await db.update(brands).set({ organizationId: newer }).where(eq(brands.id, newer));
			await deleteBrand(newer);
		}
	});

	it("calls a brand on schedule while its prompts have run recently, and late again once they lapse", async () => {
		const brandId = await createBrand({ name: `${NAME} Current` });
		try {
			const promptId = await createPrompt(brandId);
			expect(await row(brandId)).toMatchObject({ status: "on_schedule", trackedPrompts: 1, latePrompts: 0 });
			await db
				.update(prompts)
				.set({ createdAt: new Date("2026-02-01") })
				.where(eq(prompts.id, promptId));
			expect(await row(brandId)).toMatchObject({ status: "late", latePrompts: 1 });
			await createRun(brandId, promptId, { at: new Date(Date.now() - 3_600_000).toISOString(), brandMentioned: true });
			expect(await row(brandId)).toMatchObject({ status: "on_schedule", latePrompts: 0 });
		} finally {
			await deleteBrand(brandId);
		}
	});

	it("counts late prompts whose last cycle failed at the provider", async () => {
		await db.insert(promptTargetAttempts).values({
			promptId: latePrompt,
			targetKey: "chatgpt::brightdata::web",
			lastAttemptAt: new Date(),
			attemptsSinceSuccess: 2,
		});
		try {
			expect(await row(late)).toMatchObject({ latePrompts: 1, failingPrompts: 1 });
		} finally {
			await db.delete(promptTargetAttempts).where(eq(promptTargetAttempts.promptId, latePrompt));
		}
	});

	it("says a due prompt is held while its organization is at the daily run ceiling", async () => {
		vi.stubEnv("DEPLOYMENT_MODE", "cloud");
		vi.stubEnv("SCRAPE_TARGETS", "chatgpt:brightdata");
		const state = async () =>
			(await loadAdminBrandDetail(late)).prompts.find(({ id }) => id === latePrompt)?.nextRun?.state;
		expect(await state()).toBe("queued");
		await db.execute(sql`
			INSERT INTO usage_events (organization_id, brand_id, event_type)
			SELECT ${late}, ${late}, 'prompt_run' FROM generate_series(1, 20000)`);
		try {
			expect(await state()).toBe("held");
		} finally {
			await db.execute(sql`DELETE FROM usage_events WHERE organization_id = ${late}`);
		}
	});

	it("filters by status group and plan while the tabs keep their counts", async () => {
		vi.stubEnv("DEPLOYMENT_MODE", "cloud");
		const inactive = await listAdminBrands({ ...all, group: "inactive" });
		expect(inactive.rows.map((brand) => brand.id)).toEqual([churned]);
		expect(inactive).toMatchObject({ total: 1, groups: { attention: 1, inactive: 1 } });
		const pro = await listAdminBrands({ ...all, plan: "pro" });
		expect(pro.rows.map((brand) => brand.id)).toEqual([late]);
	});
});

describe("loadAdminTrends", () => {
	it("keeps a brand active for 30 days after its latest run, counting it once", async () => {
		const brandId = await createBrand();
		try {
			const promptId = await createPrompt(brandId);
			for (const at of ["2019-01-01T12:00:00Z", "2019-01-01T18:00:00Z", "2019-01-10T12:00:00Z"]) {
				await createRun(brandId, promptId, { at, brandMentioned: true });
			}
			await rebuildRollups(brandId);

			const { points, totalRuns } = await loadAdminTrends("2018-12-20..2019-03-01");
			const active = points.filter((point) => point.activeBrands > 0);
			expect(active.map((point) => point.activeBrands)).toEqual(active.map(() => 1));
			expect([active[0].date, active.at(-1)?.date]).toEqual(["2019-01-01", "2019-02-08"]);
			expect(points.filter((point) => point.runs > 0)).toMatchObject([
				{ date: "2019-01-01", runs: 2 },
				{ date: "2019-01-10", runs: 1 },
			]);
			expect(totalRuns).toBe(3);

			const later = await loadAdminTrends("2019-02-01..2019-02-10");
			expect(later.before.activeBrands).toBe(1);
			expect((await loadAdminTrends("2019-01-01..2019-01-07")).before.activeBrands).toBe(0);
			expect(later.points.filter((point) => point.activeBrands === 1)).toHaveLength(8);
		} finally {
			await deleteBrand(brandId);
		}
	});
});

describe("loadAdminBrandDetail", () => {
	it("reports each target's last run, however old, and leaves disabled prompts without any", async () => {
		vi.stubEnv("DEPLOYMENT_MODE", "local");
		const { prompts, targetColumns } = await loadAdminBrandDetail(late);
		const [{ key }] = targetColumns;
		expect(prompts[0]).toMatchObject({
			id: latePrompt,
			targets: { [key]: { lastRunAt: "2026-03-04T23:55:00.000Z", isLate: true } },
		});
		expect(prompts[1]).toMatchObject({ enabled: false, targets: {} });
	});

	it("still lists a brand's prompts when its platforms don't resolve", async () => {
		await db
			.update(brands)
			.set({ enabledModels: ["not-a-model"] })
			.where(eq(brands.id, late));
		const { prompts, platformError } = await loadAdminBrandDetail(late);
		await db.update(brands).set({ enabledModels: null }).where(eq(brands.id, late));
		expect(prompts).toHaveLength(2);
		expect(platformError).toContain("not-a-model");
	});
});

describe("deletePrompt", () => {
	it("takes the prompt's runs out of the brand's totals", async () => {
		const brandId = await createBrand({ name: `${NAME} Deleted` });
		try {
			const [kept, deleted] = [await createPrompt(brandId), await createPrompt(brandId)];
			await createRun(brandId, kept, { at: "2026-03-02T12:00:00Z", brandMentioned: true });
			await createRun(brandId, deleted, { at: "2026-03-02T13:00:00Z", brandMentioned: true });
			await createRun(brandId, deleted, { at: "2026-03-05T12:00:00Z", brandMentioned: true });
			await rebuildRollups(brandId);
			expect(await row(brandId)).toMatchObject({ runs: 3, lastRunAt: "2026-03-05T12:00:00.000Z" });

			await deletePrompt(deleted);
			expect(await row(brandId)).toMatchObject({ runs: 1, lastRunAt: "2026-03-02T12:00:00.000Z" });
			await deletePrompt(kept);
			expect(await row(brandId)).toMatchObject({ runs: 0, lastRunAt: null });
		} finally {
			await deleteBrand(brandId);
		}
	});
});

describe("a prompt's run-target jobs", () => {
	const chatgpt = "chatgpt::brightdata::web";
	const addJob = async (targetKey: string, state: "active" | "completed", completedOn: Date | null) => {
		const boss = await getBoss();
		await boss.createQueue(RUN_TARGET_QUEUE, RUN_TARGET_QUEUE_OPTIONS);
		const id = await boss.send(RUN_TARGET_QUEUE, { promptId: latePrompt, targetKey }, { singletonKey: randomUUID() });
		await db.execute(sql`
			UPDATE pgboss.job SET state = ${state}::pgboss.job_state, completed_on = ${completedOn?.toISOString() ?? null}::timestamptz
			WHERE id = ${id}::uuid`);
	};

	afterEach(async () => {
		await db.execute(sql`DELETE FROM pgboss.job WHERE data->>'promptId' = ${latePrompt}`);
		await db.delete(promptTargetAttempts).where(eq(promptTargetAttempts.promptId, latePrompt));
	});

	it("doesn't count a run under way as a failure, or give a next run until it ends", async () => {
		await db
			.insert(promptTargetAttempts)
			.values({ promptId: latePrompt, targetKey: chatgpt, lastAttemptAt: new Date(), attemptsSinceSuccess: 1 });
		const [prompt, brand] = await Promise.all([
			db.query.prompts.findFirst({ where: eq(prompts.id, latePrompt) }),
			db.query.brands.findFirst({ where: eq(brands.id, late) }),
		]);
		if (!prompt || !brand) throw new Error("fixture missing");
		expect(await loadNextRunAt(prompt, brand)).not.toBeNull();

		await addJob(chatgpt, "active", null);
		expect(await loadNextRunAt(prompt, brand)).toBeNull();
		const detail = await loadAdminBrandDetail(late);
		expect(detail.prompts.find(({ id }) => id === latePrompt)?.nextRun).toMatchObject({
			state: "running",
			failures: 0,
		});
		expect(await row(late)).toMatchObject({ failingPrompts: 0 });
	});

	it("shows each model's latest finished job, so one model's success can't hide another's failure", async () => {
		await addJob(chatgpt, "completed", new Date("2026-03-01"));
		await addJob("claude::stub::web", "completed", new Date("2026-03-02"));
		await addJob(chatgpt, "completed", new Date("2026-03-03"));
		const jobs = await findLastFinishedJobs(latePrompt);
		expect(jobs.map((job) => (job.data as { targetKey: string }).targetKey)).toEqual([chatgpt, "claude::stub::web"]);
	});
});

describe("runTargetsNow", () => {
	beforeEach(async () => {
		await (await getBoss()).createQueue(SCHEDULE_PROMPTS_QUEUE, SCHEDULE_PROMPTS_QUEUE_OPTIONS);
		await db.execute(sql`DELETE FROM pgboss.job WHERE name = ${SCHEDULE_PROMPTS_QUEUE}`);
	});

	it("moves up a target that is waiting out a backoff, and wakes the scheduler", async () => {
		const targetKey = "chatgpt::brightdata::web";
		const nextRun = async () => (await loadAdminBrandDetail(late)).prompts.find(({ id }) => id === latePrompt)?.nextRun;
		await db
			.insert(promptTargetAttempts)
			.values({ promptId: latePrompt, targetKey, lastAttemptAt: new Date(), attemptsSinceSuccess: 3 });
		try {
			expect(await nextRun()).toMatchObject({ state: "scheduled", failures: 3 });
			await runTargetsNow(latePrompt, [targetKey]);
			expect(await nextRun()).toMatchObject({ state: "queued", failures: 3 });
			const { rows } = await db.execute(
				sql`SELECT 1 FROM pgboss.job WHERE name = ${SCHEDULE_PROMPTS_QUEUE} AND state = 'created'`,
			);
			expect(rows).toHaveLength(1);
		} finally {
			await db.delete(promptTargetAttempts).where(eq(promptTargetAttempts.promptId, latePrompt));
		}
	});
});
