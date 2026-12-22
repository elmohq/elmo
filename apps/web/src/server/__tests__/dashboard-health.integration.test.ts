import { resetDeploymentCache } from "@workspace/deployment";
import { db } from "@workspace/lib/db/db";
import { brands, prompts } from "@workspace/lib/db/schema";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hasDelayedRuns } from "@/server/dashboard-health";
import { createBrand, createPrompt, createRun, deleteBrand } from "@/test/integration/stats-fixtures";

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 60 * 60 * 1000);

let brandId: string;

beforeEach(async () => {
	vi.stubEnv("DEPLOYMENT_MODE", "local");
	vi.stubEnv("SCRAPE_TARGETS", "chatgpt:brightdata:online,gemini:brightdata:online");
	brandId = await createBrand();
	await db
		.update(brands)
		.set({ delayOverrideHours: 24, updatedAt: hoursAgo(100) })
		.where(eq(brands.id, brandId));
});

afterEach(async () => {
	await deleteBrand(brandId);
	vi.unstubAllEnvs();
	resetDeploymentCache();
});

async function promptFrom(hours: number, opts: { enabled?: boolean; editedHoursAgo?: number } = {}) {
	const id = await createPrompt(brandId, { enabled: opts.enabled });
	await db
		.update(prompts)
		.set({ createdAt: hoursAgo(hours), updatedAt: hoursAgo(opts.editedHoursAgo ?? hours) })
		.where(eq(prompts.id, id));
	return id;
}

async function run(promptId: string, model: string, hours: number) {
	await createRun(brandId, promptId, { at: hoursAgo(hours).toISOString(), brandMentioned: false, model });
}

describe("delayed run detection", () => {
	it("stays quiet while every platform is on schedule", async () => {
		const prompt = await promptFrom(100);
		await run(prompt, "chatgpt", 30);
		await run(prompt, "chatgpt", 6);
		await run(prompt, "gemini", 6);
		expect(await hasDelayedRuns(brandId)).toBe(false);
	});

	it("warns when runs stopped, even with earlier results", async () => {
		const prompt = await promptFrom(100);
		await run(prompt, "chatgpt", 30);
		await run(prompt, "gemini", 30);
		expect(await hasDelayedRuns(brandId)).toBe(true);
	});

	it("warns when one platform fails while another keeps running", async () => {
		const prompt = await promptFrom(100);
		await run(prompt, "chatgpt", 1);
		await run(prompt, "gemini", 30);
		expect(await hasDelayedRuns(brandId)).toBe(true);
	});

	it("gives a first run time to finish, then warns", async () => {
		await promptFrom(0.1);
		expect(await hasDelayedRuns(brandId)).toBe(false);
		await promptFrom(1);
		expect(await hasDelayedRuns(brandId)).toBe(true);
	});

	it("gives a prompt that was just enabled again time to run", async () => {
		await promptFrom(100, { editedHoursAgo: 0.1 });
		expect(await hasDelayedRuns(brandId)).toBe(false);
	});

	it("ignores disabled prompts and disabled brands", async () => {
		await promptFrom(100, { enabled: false });
		expect(await hasDelayedRuns(brandId)).toBe(false);

		await promptFrom(100);
		await db
			.update(brands)
			.set({ enabled: false, updatedAt: hoursAgo(50) })
			.where(eq(brands.id, brandId));
		expect(await hasDelayedRuns(brandId)).toBe(false);
	});

	it("warns when the brand's platforms can't be resolved", async () => {
		await promptFrom(100);
		await db
			.update(brands)
			.set({ enabledModels: ["not-a-platform"], updatedAt: hoursAgo(50) })
			.where(eq(brands.id, brandId));
		vi.spyOn(console, "error").mockImplementationOnce(() => {});
		expect(await hasDelayedRuns(brandId)).toBe(true);
	});

	it("only warns in local deployments", async () => {
		await promptFrom(100);
		vi.stubEnv("DEPLOYMENT_MODE", "demo");
		resetDeploymentCache();
		expect(await hasDelayedRuns(brandId)).toBe(false);
	});
});
