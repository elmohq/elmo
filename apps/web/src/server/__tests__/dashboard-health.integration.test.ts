import { resetDeploymentCache } from "@workspace/deployment";
import { db } from "@workspace/lib/db/db";
import { brands, prompts, usageEvents } from "@workspace/lib/db/schema";
import * as entitlements from "@workspace/lib/entitlements";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@workspace/lib/entitlements", { spy: true });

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
	await db.delete(usageEvents).where(eq(usageEvents.brandId, brandId));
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

async function attempt(promptId: string, model: string, hours: number, outcome: "prompt_run" | "prompt_run_failed") {
	await db.insert(usageEvents).values({
		organizationId: brandId,
		brandId,
		promptId,
		eventType: outcome,
		provider: "brightdata",
		model,
		webSearchEnabled: true,
		createdAt: hoursAgo(hours),
	});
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

	it("stays quiet about queued prompts while the worker gets through a backlog", async () => {
		const [done] = [await promptFrom(3), await promptFrom(3)];
		for (const model of ["chatgpt", "gemini"]) {
			await run(done, model, 0.1);
			await attempt(done, model, 0.1, "prompt_run");
		}
		expect(await hasDelayedRuns(brandId)).toBe(false);
	});

	it("warns about queued prompts once the worker goes quiet", async () => {
		const [done] = [await promptFrom(3), await promptFrom(3)];
		for (const model of ["chatgpt", "gemini"]) {
			await run(done, model, 2);
			await attempt(done, model, 2, "prompt_run");
		}
		expect(await hasDelayedRuns(brandId)).toBe(true);
	});

	it("waits for a newly added platform's first attempt", async () => {
		const prompt = await promptFrom(100);
		await run(prompt, "chatgpt", 6);
		expect(await hasDelayedRuns(brandId)).toBe(false);
	});

	it("warns about a platform that has only ever failed, however busy the worker is", async () => {
		const prompt = await promptFrom(100);
		await run(prompt, "chatgpt", 0.1);
		await attempt(prompt, "chatgpt", 0.1, "prompt_run");
		await attempt(prompt, "gemini", 0.1, "prompt_run_failed");
		expect(await hasDelayedRuns(brandId)).toBe(true);
	});

	it("reports no delay when the check itself fails", async () => {
		await promptFrom(100);
		vi.spyOn(console, "error").mockImplementationOnce(() => {});
		vi.mocked(entitlements.getOrgEntitlements).mockRejectedValueOnce(new Error("timeout"));
		expect(await hasDelayedRuns(brandId)).toBe(false);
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
