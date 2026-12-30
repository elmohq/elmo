import { describe, expect, it } from "vitest";
import { adminDayWindow, condenseDays } from "@/lib/admin/trends";

const now = new Date("2026-03-10T23:30:00Z");

describe("adminDayWindow", () => {
	it("counts presets back from today, inclusive", () => {
		expect(adminDayWindow("1w", now, "2025-01-01")).toEqual({ from: "2026-03-04", to: "2026-03-10" });
	});

	it("starts open-ended lookbacks on the instance's first day", () => {
		expect(adminDayWindow("all", now, "2025-01-01")).toEqual({ from: "2025-01-01", to: "2026-03-10" });
		expect(adminDayWindow("..2026-02-01", now, "2025-01-01")).toEqual({ from: "2025-01-01", to: "2026-02-01" });
		expect(adminDayWindow("all", now, null)).toEqual({ from: "2026-03-10", to: "2026-03-10" });
	});

	it("never reaches past today", () => {
		expect(adminDayWindow("2026-03-01..2027-01-01", now, null)).toEqual({ from: "2026-03-01", to: "2026-03-10" });
	});
});

describe("condenseDays", () => {
	const days = [1, 2, 3, 4, 5].map((n) => ({ date: `2026-03-0${n}`, runs: n, brands: n * 10 }));

	it("totals flows, keeps the latest level, and leaves only the oldest step short", () => {
		expect(condenseDays(days, 2, ["runs"])).toEqual([
			{ date: "2026-03-01", runs: 1, brands: 10 },
			{ date: "2026-03-03", runs: 5, brands: 30 },
			{ date: "2026-03-05", runs: 9, brands: 50 },
		]);
	});

	it("leaves daily points alone", () => {
		expect(condenseDays(days, 1, ["runs"])).toEqual(days);
	});
});
