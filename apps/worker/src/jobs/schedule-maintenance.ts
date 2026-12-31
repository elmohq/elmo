import * as Sentry from "@sentry/node";
import { db } from "@workspace/lib/db/db";
import { promptRuns, reports } from "@workspace/lib/db/schema";
import { abandonedReports, REPORT_STALE_AFTER_MS } from "@workspace/lib/reports/lifecycle";
import {
	isPromptOverdue,
	type LastRunRow,
	lastRunQueryWindowMs,
	lastRunsByTargetKey,
	slowestIntervalHours,
} from "@workspace/lib/run-policy";
import { and, gt, inArray, lt, sql } from "drizzle-orm";
import type { Job } from "pg-boss";
import { loadPlannedPrompts, type PlannedPrompt } from "../run-plans";
import { requestUnjudgedRuns } from "./derive-runs";

export const MAINTENANCE_CRON = "*/5 * * * *";

export interface ScheduleMaintenanceData {
	source?: string; // For logging - "scheduled" or "manual"
}

// Don't re-emit the Sentry error more often than this while an outage persists.
const OVERDUE_ALERT_THROTTLE_MS = 30 * 60 * 1000;
let lastOverdueAlertMs = 0;

/** Watches for work that has stopped getting done. Prompts are scheduled by schedule-prompts, whose failure this reports. */
export async function scheduleMaintenanceJob(jobs: Job<ScheduleMaintenanceData>[]): Promise<void> {
	for (const job of jobs) {
		const source = job.data?.source || "scheduled";
		console.log(`[schedule-maintenance] Starting maintenance check (source: ${source})`);

		try {
			await checkOverduePrompts();
		} catch (error) {
			console.error("[schedule-maintenance] Maintenance check failed:", error);
			throw error; // Will trigger retry
		}
		// Never holds up the check above, and is retried by the next tick anyway.
		await requestJudging().catch((error) => {
			console.error("[schedule-maintenance] Requesting judging failed:", error);
			Sentry.captureException(error);
		});
		await failAbandonedReports().catch((error) => {
			console.error("[schedule-maintenance] Failing abandoned reports failed:", error);
			Sentry.captureException(error);
		});
	}
}

/** Past this many, answers are piling up unjudged: the judge is down or failing, not just behind. */
const UNJUDGED_ALERT_THRESHOLD = 100;
let lastUnjudgedAlertMs = 0;

/** Asks for whatever any worker with the judge can take, and pages when answers stop being judged. */
async function requestJudging(): Promise<void> {
	const unjudged = await requestUnjudgedRuns();
	if (unjudged === 0) return;
	console.log(`[schedule-maintenance] Asked again to judge ${unjudged} runs`);
	const now = Date.now();
	if (unjudged < UNJUDGED_ALERT_THRESHOLD || now - lastUnjudgedAlertMs < OVERDUE_ALERT_THROTTLE_MS) return;
	lastUnjudgedAlertMs = now;
	Sentry.withScope((scope) => {
		scope.setLevel("error");
		scope.setTag("scheduler", "unjudged-runs");
		scope.setFingerprint(["scheduler-unjudged-runs"]);
		Sentry.captureMessage(`Judging: ${unjudged} answers still unjudged after 10 minutes`, "error");
	});
}

async function failAbandonedReports(): Promise<void> {
	const cutoff = new Date(Date.now() - REPORT_STALE_AFTER_MS);
	const candidates = await db
		.select({ id: reports.id, status: reports.status, updatedAt: reports.updatedAt })
		.from(reports)
		.where(and(inArray(reports.status, ["pending", "processing"]), lt(reports.updatedAt, cutoff)));

	const abandoned = abandonedReports(candidates, new Date());
	if (abandoned.length === 0) return;

	await db.update(reports).set({ status: "failed", updatedAt: new Date() }).where(inArray(reports.id, abandoned));
	console.warn(`[schedule-maintenance] Failed ${abandoned.length} report(s) whose worker never came back`);
	Sentry.withScope((scope) => {
		scope.setLevel("error");
		scope.setTag("scheduler", "abandoned-reports");
		scope.setFingerprint(["scheduler-abandoned-reports"]);
		Sentry.captureMessage(`Reports: ${abandoned.length} abandoned by their worker`, "error");
	});
}

/**
 * Last run per (prompt, target), bounded by the slowest cadence in play so the
 * aggregate stops scanning all of prompt_runs on every 5-minute tick.
 */
async function loadLastRuns(planned: PlannedPrompt[]): Promise<Map<string, Map<string, Date>>> {
	const maxIntervalHours = planned.reduce((max, { plan }) => Math.max(max, slowestIntervalHours(plan.targets)), 1);
	const windowStart = new Date(Date.now() - lastRunQueryWindowMs(maxIntervalHours));
	const rows = await db
		.select({
			promptId: promptRuns.promptId,
			model: promptRuns.model,
			provider: promptRuns.provider,
			webSearchEnabled: promptRuns.webSearchEnabled,
			lastRunAt: sql<string>`MAX(${promptRuns.createdAt})`.as("last_run_at"),
		})
		.from(promptRuns)
		.where(gt(promptRuns.createdAt, windowStart))
		.groupBy(promptRuns.promptId, promptRuns.model, promptRuns.provider, promptRuns.webSearchEnabled);

	const rowsByPrompt = new Map<string, LastRunRow[]>();
	for (const run of rows) {
		const forPrompt = rowsByPrompt.get(run.promptId);
		if (forPrompt) forPrompt.push(run);
		else rowsByPrompt.set(run.promptId, [run]);
	}

	return new Map([...rowsByPrompt].map(([promptId, promptRows]) => [promptId, lastRunsByTargetKey(promptRows)]));
}

async function checkOverduePrompts(): Promise<void> {
	const { planned } = await loadPlannedPrompts();
	const lastRunsByPrompt = await loadLastRuns(planned);
	const now = new Date();
	const overdue = planned.filter(({ id, createdAt, plan }) =>
		isPromptOverdue({ createdAt, plan, lastRunAtByKey: lastRunsByPrompt.get(id) ?? new Map() }, now),
	);
	reportOverduePrompts(overdue.length);
}

/** An error so it pages. Prompts with nothing to run never count: a canceled customer is not an outage. */
function reportOverduePrompts(overduePrompts: number): void {
	if (overduePrompts === 0) return;
	const now = Date.now();
	if (now - lastOverdueAlertMs < OVERDUE_ALERT_THROTTLE_MS) return;
	lastOverdueAlertMs = now;

	console.warn(`[schedule-maintenance] ${overduePrompts} prompt(s) overdue by >30m — reporting to Sentry`);
	Sentry.withScope((scope) => {
		scope.setLevel("error");
		scope.setTag("scheduler", "overdue-prompts");
		scope.setFingerprint(["scheduler-overdue-prompts"]);
		Sentry.captureMessage(`Scheduler: ${overduePrompts} prompt(s) overdue by >30m`, "error");
	});
}
