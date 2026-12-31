import {
	beginBackgroundMigration,
	finishBackgroundMigration,
	listFinishedBackgroundMigrations,
	recordBackgroundError,
	recordBackgroundProgress,
} from "@workspace/lib/db/background-migrations";
import { db } from "@workspace/lib/db/db";
import type { HeapWalkOptions, HeapWalkPosition } from "@workspace/lib/db/heap-walk";
import { resolveUnpagedCitations } from "@workspace/lib/rollups";
import type { Job, PgBoss } from "pg-boss";
import { fillLegacyText } from "./jobs/fill-legacy-text";

export const BACKFILL_QUEUE = "backfill";

/** One job per backfill at a time, whichever worker has it. A walk resumes where it got to, so retrying is cheap. */
export const BACKFILL_QUEUE_OPTIONS = {
	policy: "exclusive",
	retryLimit: 1000,
	retryDelay: 60,
	retryBackoff: true,
	retryDelayMax: 30 * 60,
	expireInSeconds: 23 * 60 * 60,
	heartbeatSeconds: 120,
} as const;

export interface BackfillData {
	name: string;
}

/** The database's own message: a failed batch's query error carries every row of it as parameters. */
function briefly(error: unknown): string {
	const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
	return (cause instanceof Error ? cause.message : String(cause)).slice(0, 500);
}

interface Backfill {
	name: string;
	run: (walk: HeapWalkOptions) => Promise<number>;
}

/** Data migrations that need application code; see `background_migrations`. */
const BACKFILLS: Backfill[] = [
	// Renamed when runs recorded as `direct` became readable, so databases that finished it run it again.
	{ name: "legacy-run-text-by-engine", run: (walk) => fillLegacyText(db, walk) },
	{ name: "legacy-citation-pages", run: (walk) => resolveUnpagedCitations(db, walk) },
];

export async function backfillJob([job]: Job<BackfillData>[]): Promise<void> {
	const { name } = job.data;
	const backfill = BACKFILLS.find((candidate) => candidate.name === name);
	// A newer release queued it, so it has to be retried until one of its workers takes it.
	if (!backfill) throw new Error(`This worker doesn't have the backfill ${name}`);
	if ((await listFinishedBackgroundMigrations(db)).has(name)) return;
	try {
		const row = await beginBackgroundMigration(db, name);
		const total = await backfill.run({
			from: row.progress as HeapWalkPosition | null,
			onStep: async (position, changed) => {
				await recordBackgroundProgress(db, name, position, changed);
				// Lost the job, so another worker may already be carrying on from here.
				job.signal.throwIfAborted();
			},
		});
		await finishBackgroundMigration(db, name);
		console.log(`[background-migration] ${name} finished (${total} rows this run)`);
	} catch (error) {
		if (job.signal.aborted) throw error;
		const message = briefly(error);
		console.error(`[background-migration] ${name} failed, will retry: ${message}`);
		await recordBackgroundError(db, name, message).catch(() => {});
		throw new Error(message);
	}
}

/** Queues the ones this database hasn't finished. */
export async function startBackfills(boss: Pick<PgBoss, "send">): Promise<void> {
	const finished = await listFinishedBackgroundMigrations(db);
	for (const { name } of BACKFILLS) {
		if (!finished.has(name)) await boss.send(BACKFILL_QUEUE, { name }, { singletonKey: name });
	}
}
