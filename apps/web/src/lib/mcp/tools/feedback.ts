import { db } from "@workspace/lib/db/db";
import { MCP_FEEDBACK_TYPES, mcpFeedback } from "@workspace/lib/db/schema";
import { z } from "zod";
import { callerColumns, redact } from "../usage";
import { defineTool } from "./define";

/** Unscoped, because a key that is missing a capability is the one with something to report. */
export const sendFeedback = defineTool({
	name: "send_feedback",
	title: "Send feedback",
	description:
		"Tell the people who run this server what would have made your task easier. Call it on your own initiative when no tool here does what the task needs, when a tool fails or returns something wrong or confusing, or when the user has an opinion about the product. It is not a support request: nobody replies, so carry on with the task afterwards.",
	readOnly: false,
	destructive: false,
	input: {
		type: z
			.enum(MCP_FEEDBACK_TYPES)
			.describe(
				"`missing_capability` when no tool, argument, or field covers the need; `issue` when something is broken, wrong, or confusing; `suggestion` for an improvement; `praise` for what worked well.",
			),
		message: z
			.string()
			.trim()
			.min(1)
			.max(4000)
			.describe(
				"What you needed, what you tried, and what happened, naming the tools involved. Describe people by role, and leave out names, emails, credentials, and quotes from the user.",
			),
	},
	run: async ({ auth, userAgent, intent }, args) => {
		await db.insert(mcpFeedback).values({
			...callerColumns(auth, userAgent),
			type: args.type,
			message: redact(args.message),
			intent,
		});
		return { received: true };
	},
});
