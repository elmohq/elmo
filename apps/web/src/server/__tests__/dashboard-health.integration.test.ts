import { resetDeploymentCache } from "@workspace/deployment";
import { db } from "@workspace/lib/db/db";
import { usageEvents } from "@workspace/lib/db/schema";
import { PROCESS_PROMPT_QUEUE } from "@workspace/lib/queues/prompt-jobs";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getBoss } from "@/lib/boss-client";
import { hasDelayedRuns } from "@/server/dashboard-health";
import { createBrand, createPrompt, deleteBrand } from "@/test/integration/stats-fixtures";

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 60 * 60 * 1000);

let brandId: string;
let promptId: string;

beforeEach(async () => {
	vi.stubEnv("DEPLOYMENT_MODE", "local");
	brandId = await createBrand();
	promptId = await createPrompt(brandId);
});

afterEach(async () => {
	await db.delete(usageEvents).where(eq(usageEvents.brandId, brandId));
	await deleteBrand(brandId);
	vi.unstubAllEnvs();
	resetDeploymentCache();
});

afterAll(async () => {
	await (await getBoss()).stop();
});

async function attempt(model: string, hours: number, eventType: "prompt_run" | "prompt_run_failed") {
	await db.insert(usageEvents).values({
		organizationId: brandId,
		brandId,
		promptId,
		eventType,
		provider: "brightdata",
		model,
		createdAt: hoursAgo(hours),
	});
}

async function queueJob(dueHoursAgo: number) {
	const boss = await getBoss();
	await boss.send(PROCESS_PROMPT_QUEUE, { promptId }, { startAfter: hoursAgo(dueHoursAgo) });
}

describe("delayed run detection", () => {
	it("warns when one platform fails while another keeps running", async () => {
		await attempt("chatgpt", 1, "prompt_run");
		await attempt("gemini", 1, "prompt_run_failed");
		expect(await hasDelayedRuns(brandId)).toBe(true);
	});

	it("stays quiet once a failed platform recovers", async () => {
		await attempt("chatgpt", 6, "prompt_run_failed");
		await attempt("chatgpt", 5, "prompt_run");
		expect(await hasDelayedRuns(brandId)).toBe(false);
	});

	it("stays quiet when only some samples of a cycle fail", async () => {
		await attempt("chatgpt", 1.1, "prompt_run");
		await attempt("chatgpt", 1, "prompt_run_failed");
		expect(await hasDelayedRuns(brandId)).toBe(false);
	});

	it("warns about overdue jobs unless the worker is getting through them", async () => {
		await queueJob(2);
		expect(await hasDelayedRuns(brandId)).toBe(true);
		await attempt("chatgpt", 0.1, "prompt_run");
		expect(await hasDelayedRuns(brandId)).toBe(false);
	});

	it("stays quiet while the next job isn't due", async () => {
		await queueJob(-5);
		expect(await hasDelayedRuns(brandId)).toBe(false);
	});

	it("only warns in local deployments", async () => {
		await queueJob(2);
		vi.stubEnv("DEPLOYMENT_MODE", "demo");
		resetDeploymentCache();
		expect(await hasDelayedRuns(brandId)).toBe(false);
	});
});
