import { db } from "@workspace/lib/db/db";
import { backgroundMigrations } from "@workspace/lib/db/schema";
import { eq } from "drizzle-orm";
import type { Job } from "pg-boss";
import { beforeEach, describe, expect, it, vi } from "vitest";

const fill = vi.hoisted(() => vi.fn());
vi.mock("./jobs/fill-legacy-text", () => ({ fillLegacyText: fill }));

import { type BackfillData, backfillJob } from "./backfills";

const NAME = "legacy-run-text-by-engine";
const run = (signal = new AbortController().signal, name = NAME) =>
	backfillJob([{ data: { name }, signal } as Job<BackfillData>]);

async function stored() {
	const [row] = await db.select().from(backgroundMigrations).where(eq(backgroundMigrations.name, NAME));
	return row;
}

describe("backfillJob", () => {
	beforeEach(async () => {
		fill.mockReset();
		await db.delete(backgroundMigrations).where(eq(backgroundMigrations.name, NAME));
	});

	it("resumes where a failed run got to, then never runs again", async () => {
		fill.mockImplementationOnce(async (_db, { onStep }) => {
			await onStep({ end: 10, next: 4 }, 3);
			throw new Error("statement timeout");
		});
		await expect(run()).rejects.toThrow("statement timeout");
		expect(await stored()).toMatchObject({ lastError: "statement timeout", finishedAt: null });

		fill.mockResolvedValueOnce(2);
		await run();
		expect(fill.mock.calls[1][1]).toMatchObject({ from: { end: 10, next: 4 } });
		await run();
		expect(fill).toHaveBeenCalledTimes(2);
	});

	it("fails a backfill only a newer release has, so that it's retried", async () => {
		await expect(run(undefined, "next-release")).rejects.toThrow("next-release");
	});

	it("stops once it has lost its job, leaving the rest to whoever has it", async () => {
		const lost = new AbortController();
		fill.mockImplementationOnce(async (_db, { onStep }) => {
			lost.abort();
			await onStep({ end: 10, next: 4 }, 3);
			return 3;
		});
		await expect(run(lost.signal)).rejects.toThrow();
		expect(await stored()).toMatchObject({ lastError: null, finishedAt: null });
	});
});
