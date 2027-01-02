import { and, eq, inArray, sql } from "drizzle-orm";
import type { DbConnection } from "./db/db-connection";
import { prompts, promptTargetAttempts } from "./db/schema";
import type { TargetAttempt } from "./run-policy";

export type AttemptsByPrompt = Map<string, Map<string, TargetAttempt>>;

const attemptColumns = {
	promptId: promptTargetAttempts.promptId,
	targetKey: promptTargetAttempts.targetKey,
	lastAttemptAt: promptTargetAttempts.lastAttemptAt,
	attemptsSinceSuccess: promptTargetAttempts.attemptsSinceSuccess,
	runRequestedAt: promptTargetAttempts.runRequestedAt,
};

type AttemptRow = TargetAttempt & { promptId: string; targetKey: string };

function byPrompt(rows: AttemptRow[]): AttemptsByPrompt {
	const attempts: AttemptsByPrompt = new Map();
	for (const { promptId, targetKey, ...attempt } of rows) {
		const forPrompt = attempts.get(promptId);
		if (forPrompt) forPrompt.set(targetKey, attempt);
		else attempts.set(promptId, new Map([[targetKey, attempt]]));
	}
	return attempts;
}

export async function loadEnabledPromptAttempts(conn: DbConnection): Promise<AttemptsByPrompt> {
	return byPrompt(
		await conn
			.select(attemptColumns)
			.from(promptTargetAttempts)
			.innerJoin(prompts, eq(prompts.id, promptTargetAttempts.promptId))
			.where(eq(prompts.enabled, true)),
	);
}

export async function loadAttempts(conn: DbConnection, promptIds: string[]): Promise<AttemptsByPrompt> {
	if (promptIds.length === 0) return new Map();
	return byPrompt(
		await conn
			.select(attemptColumns)
			.from(promptTargetAttempts)
			.where(inArray(promptTargetAttempts.promptId, promptIds)),
	);
}

const isTarget = (promptId: string, targetKey: string) =>
	and(eq(promptTargetAttempts.promptId, promptId), eq(promptTargetAttempts.targetKey, targetKey));

/**
 * Records that a target is about to be sent to its provider. False when another attempt started
 * since `seen` was read, in which case the caller must not pay for a second one.
 */
export async function claimAttempt(
	conn: DbConnection,
	{ promptId, targetKey, seen, at }: { promptId: string; targetKey: string; seen: TargetAttempt | undefined; at: Date },
): Promise<boolean> {
	if (!seen) {
		const { rowCount } = await conn
			.insert(promptTargetAttempts)
			.values({ promptId, targetKey, lastAttemptAt: at, attemptsSinceSuccess: 1 })
			.onConflictDoNothing();
		return (rowCount ?? 0) > 0;
	}
	const { rowCount } = await conn
		.update(promptTargetAttempts)
		.set({
			lastAttemptAt: at,
			attemptsSinceSuccess: sql`${promptTargetAttempts.attemptsSinceSuccess} + 1`,
			runRequestedAt: null,
		})
		.where(and(isTarget(promptId, targetKey), eq(promptTargetAttempts.lastAttemptAt, seen.lastAttemptAt)));
	return (rowCount ?? 0) > 0;
}

export async function recordAttemptSuccess(conn: DbConnection, promptId: string, targetKey: string): Promise<void> {
	await conn.update(promptTargetAttempts).set({ attemptsSinceSuccess: 0 }).where(isTarget(promptId, targetKey));
}

/** Takes in a run saved by something that doesn't record attempts, such as a worker on an older release. */
export async function adoptRun(conn: DbConnection, promptId: string, targetKey: string, ranAt: Date): Promise<void> {
	const adopted = { lastAttemptAt: ranAt, attemptsSinceSuccess: 0 };
	await conn
		.insert(promptTargetAttempts)
		.values({ promptId, targetKey, ...adopted })
		.onConflictDoUpdate({ target: [promptTargetAttempts.promptId, promptTargetAttempts.targetKey], set: adopted });
}

/** Makes targets due now, or as soon as an attempt already running ends. One never attempted is due anyway. */
export async function requestRuns(conn: DbConnection, promptId: string, targetKeys: string[]): Promise<void> {
	if (targetKeys.length === 0) return;
	await conn
		.update(promptTargetAttempts)
		.set({ runRequestedAt: sql`now()` })
		.where(and(eq(promptTargetAttempts.promptId, promptId), inArray(promptTargetAttempts.targetKey, targetKeys)));
}
