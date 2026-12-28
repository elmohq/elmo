import { db } from "@workspace/lib/db/db";
import { brandRunHealth, subscription } from "@workspace/lib/db/schema";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { listAdminBrands, loadAdminBrandDetail, loadAdminTrends } from "@/server/admin-core";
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
	const checked = { trackedPrompts: 1, latePrompts: 1, checkedAt: new Date() };
	await db.insert(brandRunHealth).values([
		{ brandId: late, ...checked, failingPrompts: 1, lateSince: new Date("2026-03-05T00:00:00Z") },
		{ brandId: churned, ...checked, failingPrompts: 0, lateSince: new Date("2026-03-05T00:00:00Z") },
	]);
	await db.insert(subscription).values([
		{ id: `sub-${late}`, plan: "pro", referenceId: late, status: "active" },
		{ id: `sub-${churned}`, plan: "basic", referenceId: churned, status: "canceled", endedAt: new Date("2026-03-03") },
	]);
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
			latePrompts: 1,
			failingPrompts: 1,
			lateSince: "2026-03-05T00:00:00.000Z",
		});
		expect(await row(churned)).toMatchObject({
			status: "churned",
			plan: { key: "basic", state: "canceled" },
			latePrompts: 0,
			lateSince: null,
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
			totalPrompts: 2,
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
		// Years before any other fixture, since trends cover every brand in the database.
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
			expect(later.points.filter((point) => point.activeBrands === 1)).toHaveLength(8);
		} finally {
			await deleteBrand(brandId);
		}
	});
});

describe("loadAdminBrandDetail", () => {
	it("reports each target's last run, however old, and leaves disabled prompts without any", async () => {
		vi.stubEnv("DEPLOYMENT_MODE", "local");
		vi.stubEnv("SCRAPE_TARGETS", "chatgpt:brightdata:online");
		const { prompts, targetColumns } = await loadAdminBrandDetail(late);
		const [{ key }] = targetColumns;
		expect(prompts[0]).toMatchObject({
			id: latePrompt,
			targets: { [key]: { lastRunAt: "2026-03-04T23:55:00.000Z", isLate: true } },
		});
		expect(prompts[1]).toMatchObject({ enabled: false, targets: {} });
	});
});
