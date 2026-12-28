import { ROLLUP_CATCH_UP_DELAY_SECONDS } from "@workspace/lib/rollups";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { startBackfills } from "./backfills";

const { rebuild, waits, startedAt } = vi.hoisted(() => ({
	rebuild: vi.fn(async () => 0),
	waits: [] as { ms: number; done: () => void }[],
	startedAt: new Date("2026-03-01T00:00:00Z"),
}));

vi.mock("node:timers/promises", () => ({
	setTimeout: (ms: number) => new Promise<void>((done) => waits.push({ ms, done })),
}));
vi.mock("@workspace/lib/db/db", () => ({ db: {} }));
vi.mock("@workspace/lib/db/background-migrations", () => ({
	listFinishedBackgroundMigrations: async () => new Set(["legacy-run-text-by-engine", "legacy-citation-pages"]),
	beginBackgroundMigration: async () => ({ startedAt, progress: null }),
	finishBackgroundMigration: async () => {},
	recordBackgroundError: async () => {},
	recordBackgroundProgress: async () => {},
}));
vi.mock("@workspace/lib/rollups", async (original) => ({
	...(await original<typeof import("@workspace/lib/rollups")>()),
	rebuildEveryBrandRunDays: rebuild,
}));

beforeEach(() => {
	vi.useFakeTimers({ toFake: ["Date"] });
	rebuild.mockClear();
	waits.length = 0;
});

afterEach(() => vi.useRealTimers());

it.each([
	["on the first start", 0, ROLLUP_CATCH_UP_DELAY_SECONDS * 1000],
	["for the rest of the wait after a restart", 600_000, ROLLUP_CATCH_UP_DELAY_SECONDS * 1000 - 600_000],
	["without waiting again once the rollout is long over", 86_400_000, 0],
])("recounts daily runs after the rollout: %s", async (_, elapsed, expectedWait) => {
	vi.setSystemTime(startedAt.getTime() + elapsed);
	await startBackfills();
	await vi.waitFor(() => expect(waits).toHaveLength(1));
	expect(waits[0].ms).toBe(expectedWait);
	expect(rebuild).not.toHaveBeenCalled();
	waits[0].done();
	await vi.waitFor(() => expect(rebuild).toHaveBeenCalledOnce());
});
