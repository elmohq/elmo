import { randomUUID } from "node:crypto";
import { db } from "@workspace/lib/db/db";
import { brands, organization, promptRuns, prompts, usageEvents } from "@workspace/lib/db/schema";
import { getProvider } from "@workspace/lib/providers";
import { estimateRunCostUsd } from "@workspace/lib/usage";
import { eq } from "drizzle-orm";
import type { Job } from "pg-boss";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../boss", () => ({ getBoss: () => ({ send: vi.fn(async () => "job") }) }));
vi.mock("../telemetry", () => ({ trackWorkerEvent: vi.fn() }));

import { type ProcessPromptData, processPromptJob } from "./process-prompt";

let brandId: string;

const TARGETS = "chatgpt:stub:online";

beforeEach(async () => {
	vi.stubEnv("SCRAPE_TARGETS", TARGETS);
	vi.stubEnv("DEPLOYMENT_MODE", "local");
	brandId = `brand-${randomUUID()}`;
	await db.insert(organization).values({ id: brandId, name: brandId, slug: brandId, createdAt: new Date() });
});

afterEach(async () => {
	await db.delete(usageEvents).where(eq(usageEvents.brandId, brandId));
	await db.delete(promptRuns).where(eq(promptRuns.brandId, brandId));
	await db.delete(prompts).where(eq(prompts.brandId, brandId));
	await db.delete(brands).where(eq(brands.id, brandId));
	await db.delete(organization).where(eq(organization.id, brandId));
	vi.unstubAllEnvs();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

async function createBrand(market: { country: string; language: string }) {
	await db.insert(brands).values({
		id: brandId,
		organizationId: brandId,
		name: "Acme",
		website: "https://acme.example",
		onboarded: true,
		...market,
	});
}

async function runPrompt(prompt: { value: string; country?: string; language?: string }) {
	const [{ id }] = await db
		.insert(prompts)
		.values({ brandId, ...prompt })
		.returning({ id: prompts.id });
	await processPromptJob([{ data: { promptId: id } } as Job<ProcessPromptData>]);
	return db
		.selectDistinct({ model: promptRuns.model, country: promptRuns.country })
		.from(promptRuns)
		.where(eq(promptRuns.promptId, id));
}

describe("processPromptJob markets", () => {
	it("asks a prompt from its brand's market and records what the provider was sent", async () => {
		await createBrand({ country: "DE", language: "de" });

		const runs = await runPrompt({ value: "bestes CRM" });

		expect(runs).toEqual([{ model: "chatgpt", country: "DE" }]);
	});

	it("asks a prompt with its own market from there, whatever the brand's is", async () => {
		await createBrand({ country: "DE", language: "de" });

		const runs = await runPrompt({ value: "meilleur CRM", country: "FR", language: "fr" });

		expect(runs).toEqual([{ model: "chatgpt", country: "FR" }]);
	});
});

describe("processPromptJob usage", () => {
	beforeEach(async () => {
		vi.stubEnv("RUNS_PER_PROMPT", "1");
		vi.stubEnv("SCRAPE_TARGETS", "chatgpt:openrouter:openai/gpt-5-mini");
		vi.stubEnv("OPENROUTER_API_KEY", "test-key");
		await createBrand({ country: "US", language: "en" });
	});

	async function recordedUsage() {
		await runPrompt({ value: "best CRM" });
		return db
			.select({ eventType: usageEvents.eventType, cost: usageEvents.estimatedCostUsd })
			.from(usageEvents)
			.where(eq(usageEvents.brandId, brandId));
	}

	it("records the reported cost once, rounded to six decimals", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => Response.json({ usage: { cost: 0.0010127 } })),
		);
		expect(await recordedUsage()).toEqual([{ eventType: "prompt_run", cost: "0.001013" }]);
	});

	it("keeps the charge when a paid answer cannot be serialized for storage", async () => {
		vi.spyOn(getProvider("openrouter"), "run").mockResolvedValue({
			rawOutput: { value: BigInt(1) },
			webQueries: [],
			billedUsd: 0.012,
		});
		expect(await recordedUsage()).toEqual([{ eventType: "prompt_run_failed", cost: "0.012000" }]);
	});

	it("records a request rejected for insufficient funds as unbilled", async () => {
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => new Response("insufficient funds", { status: 402 })),
		);
		expect(await recordedUsage()).toEqual([{ eventType: "prompt_run_failed", cost: "0.000000" }]);
	});

	it("keeps the estimate when a connection failure leaves billing unknown", async () => {
		vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("connection lost")));
		expect(await recordedUsage()).toEqual([
			{ eventType: "prompt_run_failed", cost: estimateRunCostUsd("openrouter", false)?.toFixed(6) },
		]);
	});
});
