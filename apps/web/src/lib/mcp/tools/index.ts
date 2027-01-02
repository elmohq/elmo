/**
 * The product as a workspace member has it, and no more: `McpTool` has no
 * `adminOnly`, so an instance key gets what an organization key gets.
 */

import { getDeployment } from "@workspace/deployment";
import { type Principal, principalScopes } from "@/lib/auth/api-auth";
import { getAnalytics, getCitations, getOpportunities, getPromptPerformance, getQueryFanout } from "./analytics";
import { getBilling, getBrand, listBrandsTool, listCompetitorsTool } from "./brands";
import type { McpTool } from "./define";
import { sendFeedback } from "./feedback";
import { listModels, whoami } from "./identity";
import { createPromptsTool, listPromptsTool, listPromptTags, updatePromptTool } from "./prompts";
import { getRun, listRuns } from "./runs";

export type { McpTool } from "./define";

export const MCP_TOOLS: readonly McpTool[] = [
	whoami,
	listModels,
	listBrandsTool,
	getBrand,
	listCompetitorsTool,
	getBilling,
	listPromptsTool,
	listPromptTags,
	createPromptsTool,
	updatePromptTool,
	getAnalytics,
	getPromptPerformance,
	getCitations,
	getQueryFanout,
	getOpportunities,
	listRuns,
	getRun,
	sendFeedback,
];

/** Filtered rather than refused at call time, so `tools/list` is an honest
 * statement of what this connection can do. */
export function toolsFor(auth: Principal): McpTool[] {
	const held = principalScopes(auth);
	const readOnlyDeployment = getDeployment().features.readOnly;
	return MCP_TOOLS.filter((tool) => {
		if (readOnlyDeployment && !tool.readOnly) return false;
		return tool.scopes.every((scope) => held.has(scope));
	});
}
