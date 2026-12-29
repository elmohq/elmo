import { db } from "@workspace/lib/db/db";
import { brands, prompts, subscription } from "@workspace/lib/db/schema";
import { PROCESS_PROMPT_QUEUE, promptSingletonKey } from "@workspace/lib/queues/prompt-jobs";
import { eq, inArray, like, sql } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getBoss } from "@/lib/boss-client";
import { expeditePendingJob, listAdminBrands, loadAdminBrandDetail, loadAdminTrends } from "@/server/admin-core";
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
		const boss = await getBoss();
		await boss.send(PROCESS_PROMPT_QUEUE, { promptId: latePrompt, consecutiveFailures: 2 }, { startAfter: 3600 });
		try {
			expect(await row(late)).toMatchObject({ latePrompts: 1, failingPrompts: 1 });
		} finally {
			await db.execute(sql`DELETE FROM pgboss.job WHERE data->>'promptId' = ${latePrompt}`);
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

describe("expeditePendingJob", () => {
	const nextRun = { startAfter: 3600, singletonKey: "", singletonSeconds: 10 * 365 * 86_400 };
	const jobs = () =>
		db.execute(sql`SELECT state, start_after <= now() AS due FROM pgboss.job WHERE data->>'promptId' = ${latePrompt}`);

	beforeAll(async () => {
		nextRun.singletonKey = promptSingletonKey(latePrompt);
		const boss = await getBoss();
		await boss.send(PROCESS_PROMPT_QUEUE, { promptId: latePrompt }, nextRun);
	});

	afterAll(async () => {
		await db.execute(sql`DELETE FROM pgboss.job WHERE data->>'promptId' = ${latePrompt}`);
	});

	it("moves up the job a prompt already has, and refuses while it runs", async () => {
		expect((await jobs()).rows).toEqual([{ state: "created", due: false }]);
		expect(await expeditePendingJob(latePrompt)).toBe(true);
		expect((await jobs()).rows).toEqual([{ state: "created", due: true }]);
		expect((await loadAdminBrandDetail(late)).prompts.find(({ id }) => id === latePrompt)?.job).toMatchObject({
			isDue: true,
		});

		await db.execute(sql`UPDATE pgboss.job SET state = 'active' WHERE data->>'promptId' = ${latePrompt}`);
		await expect(expeditePendingJob(latePrompt)).rejects.toThrow();

		await db.execute(sql`UPDATE pgboss.job SET state = 'completed' WHERE data->>'promptId' = ${latePrompt}`);
		expect(await expeditePendingJob(latePrompt)).toBe(false);

		const boss = await getBoss();
		expect(await boss.send(PROCESS_PROMPT_QUEUE, { promptId: latePrompt }, nextRun)).not.toBeNull();
	});
});
