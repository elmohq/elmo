import { fn } from "storybook/test";
import type { AdminBrandDetail } from "@/server/admin-core";

let detail: AdminBrandDetail = { targetColumns: [], prompts: [], platformError: null };

export function setMockAdminBrandDetail(next: AdminBrandDetail) {
	detail = next;
}

export const getAdminBrandDetailFn = async () => structuredClone(detail);
export const getLastPromptJobFn = async () => null;
export const updateDelayOverrideFn = fn(async () => ({}));
export const runPromptNowFn = async () => {
	for (const { job } of detail.prompts) {
		if (job) job.isDue = true;
	}
};
