import { randomUUID } from "node:crypto";
import { db } from "@workspace/lib/db/db";
import { brandRunHealth, brands, organization } from "@workspace/lib/db/schema";
import type { MaintenancePromptState } from "@workspace/lib/run-policy";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { recordRunHealth } from "./schedule-maintenance";

const T0 = new Date("2026-04-01T12:00:00Z");
const minutesLater = (minutes: number) => new Date(T0.getTime() + minutes * 60_000);
const target = { model: "chatgpt", provider: "stub", webSearch: true };

let brandId: string;

beforeEach(async () => {
	brandId = `brand-${randomUUID()}`;
	await db.insert(organization).values({ id: brandId, name: brandId, slug: brandId, createdAt: T0 });
	await db.insert(brands).values({ id: brandId, name: "Acme", website: "https://acme.test", organizationId: brandId });
});

afterEach(async () => {
	await db.delete(brands).where(eq(brands.id, brandId));
	await db.delete(organization).where(eq(organization.id, brandId));
});

function check(at: Date, lastRunAt: Date) {
	const state: MaintenancePromptState = {
		promptId: "prompt",
		promptCreatedAt: new Date("2026-01-01T00:00:00Z"),
		plan: { targets: [{ config: target, intervalHours: 24, replication: 1 }], rescheduleHours: 24 },
		lastRunAtByKey: new Map([["chatgpt::stub::web", lastRunAt]]),
		pendingJob: null,
	};
	return recordRunHealth([{ id: "prompt", brandId }], [state], at);
}

const health = async () => (await db.select().from(brandRunHealth).where(eq(brandRunHealth.brandId, brandId)))[0];

describe("recordRunHealth", () => {
	it("remembers when a brand first went late until it recovers", async () => {
		const stale = new Date("2026-03-30T00:00:00Z");
		await check(T0, stale);
		await check(minutesLater(5), stale);
		expect(await health()).toMatchObject({ latePrompts: 1, lateSince: T0, checkedAt: minutesLater(5) });

		await check(minutesLater(10), minutesLater(9));
		expect(await health()).toMatchObject({ latePrompts: 0, lateSince: null });

		await check(minutesLater(15), stale);
		expect(await health()).toMatchObject({ lateSince: minutesLater(15) });
	});

	it("counts a brand whose prompts have no plan as tracking nothing", async () => {
		await recordRunHealth([{ id: "prompt", brandId }], [], T0);
		expect(await health()).toMatchObject({ trackedPrompts: 0, latePrompts: 0 });
	});

	it("drops brands a check no longer covers", async () => {
		await check(T0, T0);
		await recordRunHealth([], [], minutesLater(5));
		expect(await health()).toBeUndefined();
	});
});
