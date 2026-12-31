import * as Sentry from "@sentry/node";
import { resolveMarket } from "@workspace/config/markets";
import type { ModelConfig } from "@workspace/config/scrape-targets";
import { orgsOverDailyCeiling } from "@workspace/lib/daily-ceiling";
import { db } from "@workspace/lib/db/db";
import { type Brand, brands, type Prompt, promptRuns, prompts, usageEvents } from "@workspace/lib/db/schema";
import { loadPromptRunPlan } from "@workspace/lib/prompt-run-plan";
import { countryToSend, getProvider, type Provider, sentCountry } from "@workspace/lib/providers";
import { RUN_TARGET_QUEUE, RUN_TARGET_QUEUE_OPTIONS, type RunTargetData } from "@workspace/lib/queues/target-jobs";
import { isDue, type TargetAttempt, type TargetPlan, targetKey } from "@workspace/lib/run-policy";
import { adoptRun, claimAttempt, loadAttempts, recordAttemptSuccess } from "@workspace/lib/target-attempts";
import { estimateRunCostUsd } from "@workspace/lib/usage";
import { and, desc, eq } from "drizzle-orm";
import type { Job } from "pg-boss";
import { getBoss } from "../boss";
import { trackWorkerEvent } from "../telemetry";
import { DERIVE_PRIORITY, sendDeriveRuns } from "./derive-runs";

type SkipReason = "prompt-gone" | "disabled" | "not-in-plan" | "not-due" | "over-daily-ceiling" | "already-running";

/** Kept as the job's output, which the admin page shows. */
export type RunTargetResult = { skipped: SkipReason } | { attempted: number; succeeded: number; errors: string[] };

/**
 * Billing-grade attribution: one row per provider call, success
 * or failure. Never fails the run — attribution must not break tracking.
 */
async function recordUsageEvent(input: {
	organizationId: string;
	brandId: string;
	promptId: string;
	eventType: "prompt_run" | "prompt_run_failed";
	config: ModelConfig;
}): Promise<void> {
	try {
		const cost = estimateRunCostUsd(input.config.provider, input.config.webSearch);
		await db.insert(usageEvents).values({
			organizationId: input.organizationId,
			brandId: input.brandId,
			promptId: input.promptId,
			eventType: input.eventType,
			provider: input.config.provider,
			model: input.config.model,
			webSearchEnabled: input.config.webSearch,
			units: 1,
			estimatedCostUsd: cost === null ? null : cost.toFixed(6),
		});
	} catch (error) {
		console.error("Failed to record usage event:", error);
	}
}

async function runModelIteration({
	promptId,
	promptValue,
	country,
	brand,
	config,
	providerImpl,
	runIndex,
}: {
	promptId: string;
	promptValue: string;
	country: string;
	brand: Brand;
	config: ModelConfig;
	providerImpl: Provider;
	runIndex: number;
}): Promise<void> {
	const logPrefix = `[${config.model}_${runIndex}]`;

	try {
		const result = await providerImpl.run(config.model, promptValue, {
			webSearch: config.webSearch,
			version: config.version,
			country: countryToSend(config, country),
		});

		// `webQueries` is stored exactly as the provider reported it — engines do
		// sometimes genuinely search the prompt verbatim, and that's real data. The
		// fan-out page excludes verbatim repeats at read time as a display rule;
		// providers whose query field is fabricated (DataForSEO) write the
		// `unavailable` sentinel in their own extractor instead.
		const { rawOutput, webQueries, modelVersion } = result;
		const recordedVersion = modelVersion ?? config.version ?? config.provider;

		// Only the answer is saved here. Its text, citations and mentions are derived in their own
		// job, so a bug there can neither lose an answer that's been paid for nor ask for it again.
		const [{ id: promptRunId }] = await db
			.insert(promptRuns)
			.values({
				promptId,
				brandId: brand.id,
				model: config.model,
				provider: config.provider,
				version: recordedVersion,
				webSearchEnabled: config.webSearch,
				country: sentCountry(config, country),
				rawOutput,
				webQueries,
			})
			.returning({ id: promptRuns.id });
		console.log(`${logPrefix} Saved prompt run ${promptRunId}`);
		// Not left until every sample settles, or a restart in between would pay for this one again.
		await recordAttemptSuccess(db, promptId, targetKey(config)).catch((error) =>
			console.error(`${logPrefix} Couldn't record the success of run ${promptRunId}:`, error),
		);
		// The answer is saved either way; a job that fails to queue here is picked up by the sweep.
		await sendDeriveRuns(getBoss(), brand.id, [promptRunId], DERIVE_PRIORITY.new).catch((error) =>
			console.error(`${logPrefix} Couldn't queue judging for run ${promptRunId}; the sweep will:`, error),
		);

		await recordUsageEvent({
			organizationId: brand.organizationId,
			brandId: brand.id,
			promptId,
			eventType: "prompt_run",
			config,
		});
	} catch (error) {
		// A single run's failure doesn't fail the job, so report it here to keep
		// per-provider failure rates visible.
		Sentry.withScope((scope) => {
			scope.setTag("queue", RUN_TARGET_QUEUE);
			scope.setTag("provider", config.provider);
			scope.setTag("model", config.model);
			scope.setContext("run", { promptId, brandId: brand.id, runIndex });
			Sentry.captureException(error);
		});
		await recordUsageEvent({
			organizationId: brand.organizationId,
			brandId: brand.id,
			promptId,
			eventType: "prompt_run_failed",
			config,
		});
		throw error;
	}
}

async function runReplications(prompt: Prompt, brand: Brand, targets: TargetPlan[]) {
	const { country } = resolveMarket(prompt, brand);
	const results = await Promise.allSettled(
		targets.flatMap((target) => {
			const providerImpl = getProvider(target.config.provider);
			return Array.from({ length: target.replication }, (_, i) =>
				runModelIteration({
					promptId: prompt.id,
					promptValue: prompt.value,
					country,
					brand,
					config: target.config,
					providerImpl,
					runIndex: i + 1,
				}),
			);
		}),
	);
	const errors = results.flatMap((result) =>
		result.status === "rejected"
			? [result.reason instanceof Error ? result.reason.message : String(result.reason)]
			: [],
	);
	return { attempted: results.length, succeeded: results.length - errors.length, errors };
}

/**
 * The target's last attempt, corrected by the last run saved. A run is saved after its attempt
 * starts, so it's news if the attempt reads as failed, or began too long before it to have made it.
 */
async function loadAttempt(
	promptId: string,
	key: string,
	{ config: { model, provider, webSearch }, intervalHours }: TargetPlan,
): Promise<TargetAttempt | undefined> {
	const [attempts, [lastRun]] = await Promise.all([
		loadAttempts(db, [promptId]),
		db
			.select({ at: promptRuns.createdAt })
			.from(promptRuns)
			.where(
				and(
					eq(promptRuns.promptId, promptId),
					eq(promptRuns.model, model),
					eq(promptRuns.provider, provider),
					eq(promptRuns.webSearchEnabled, webSearch),
				),
			)
			.orderBy(desc(promptRuns.createdAt))
			.limit(1),
	]);
	const attempt = attempts.get(promptId)?.get(key);
	if (!lastRun) return attempt;
	if (attempt) {
		const longestRunMs = Math.min(RUN_TARGET_QUEUE_OPTIONS.expireInSeconds * 1000, intervalHours * 3_600_000);
		const sinceAttemptMs = lastRun.at.getTime() - attempt.lastAttemptAt.getTime();
		const isKnown = attempt.attemptsSinceSuccess === 0 && sinceAttemptMs <= longestRunMs;
		if (sinceAttemptMs < 0 || isKnown) return attempt;
	}
	await adoptRun(db, promptId, key, lastRun.at);
	return { lastAttemptAt: lastRun.at, attemptsSinceSuccess: 0, runRequestedAt: attempt?.runRequestedAt ?? null };
}

/** Everything is read again here because the job may have waited behind others while things changed. */
async function runTarget({ promptId, targetKey: key }: RunTargetData): Promise<RunTargetResult> {
	const [row] = await db
		.select({ prompt: prompts, brand: brands })
		.from(prompts)
		.innerJoin(brands, eq(brands.id, prompts.brandId))
		.where(eq(prompts.id, promptId));
	if (!row) return { skipped: "prompt-gone" };
	const { prompt, brand } = row;
	if (!prompt.enabled || !brand.enabled) return { skipped: "disabled" };

	const { plan, entitlements } = await loadPromptRunPlan(db, prompt, brand);
	const targets = plan.targets.filter((target) => targetKey(target.config) === key);
	if (targets.length === 0) return { skipped: "not-in-plan" };

	const seen = await loadAttempt(promptId, key, targets[0]);
	const at = new Date();
	if (!isDue(targets[0], seen, at)) return { skipped: "not-due" };

	const { organizationId } = brand;
	const overCeiling = await orgsOverDailyCeiling(new Map([[organizationId, entitlements]]));
	if (overCeiling.has(organizationId)) return { skipped: "over-daily-ceiling" };

	if (!(await claimAttempt(db, { promptId, targetKey: key, seen, at }))) return { skipped: "already-running" };

	const result = await runReplications(prompt, brand, targets);

	trackWorkerEvent("prompt_processed", {
		brand_id: brand.id,
		models: [targets[0].config.model],
		providers: [targets[0].config.provider],
		total_runs: result.attempted,
		successful_runs: result.succeeded,
		failed_runs: result.errors.length,
	});
	return result;
}

export async function runTargetJob([job]: Job<RunTargetData>[]): Promise<RunTargetResult> {
	const result = await runTarget(job.data);
	console.log(`[run-target] ${job.data.promptId} ${job.data.targetKey}: ${JSON.stringify(result)}`);
	return result;
}
