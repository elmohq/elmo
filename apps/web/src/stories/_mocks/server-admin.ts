import { fn } from "storybook/test";
import type { AdminBrandDetail, AdminBrandPage, AdminSystemHealth, AdminTrends } from "@/server/admin-core";

let detail: AdminBrandDetail = { targetColumns: [], prompts: [], platformError: null };

export function setMockAdminBrandDetail(next: AdminBrandDetail) {
	detail = next;
}

export const getAdminBrandDetailFn = async () => structuredClone(detail);
export const getLastPromptJobsFn = async () => [];
export const updateDelayOverrideFn = fn(async () => ({}));
export const runPromptNowFn = fn(async () => {
	for (const { nextRun } of detail.prompts) {
		if (nextRun) nextRun.state = "queued";
	}
});

let lastCheckAt: string | null = null;

export function setMockLastCheckAt(at: string) {
	lastCheckAt = at;
}

export const getAdminSystemHealthFn = async (): Promise<AdminSystemHealth> => ({
	lastCheckAt,
	queue: { waiting: 0, running: 0 },
	providers: [],
});
export const getAdminTrendsFn = async (): Promise<AdminTrends> => ({
	stepDays: 1,
	points: [{ date: "2026-03-01", brands: 1, activeBrands: 1, enabledPrompts: 1, disabledPrompts: 0, runs: 1 }],
	totalRuns: 1,
	before: { brands: 1, activeBrands: 1, enabledPrompts: 1 },
});
export const listAdminBrandsFn = async (): Promise<AdminBrandPage> => ({
	rows: [],
	total: 0,
	page: 0,
	pageSize: 25,
	groups: { attention: 0, running: 0, inactive: 0 },
});
