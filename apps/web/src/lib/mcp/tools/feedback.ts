import { API_KEY_PREFIX } from "@workspace/config/constants";
import { db } from "@workspace/lib/db/db";
import { MCP_FEEDBACK_TYPES, mcpFeedback } from "@workspace/lib/db/schema";
import { z } from "zod";
import type { Principal } from "@/lib/auth/api-auth";
import { defineTool } from "./define";

const EMAIL = /[^\s@<>"'(),;:]+@[^\s@<>"'(),;:]+\.[a-z]{2,}/gi;
const CREDENTIAL = new RegExp(`\\bBearer\\s+\\S+|\\b${API_KEY_PREFIX}\\S+`, "gi");

/** Agents are asked to leave these out; this catches the ones that don't. */
function redact(text: string): string {
	return text.replace(CREDENTIAL, "[redacted]").replace(EMAIL, "[redacted]");
}

function senderColumns(auth: Principal) {
	switch (auth.kind) {
		case "admin":
			return {};
		case "organization":
			return { organizationId: auth.organizationId };
		case "user":
			return {
				organizationId: auth.organizationIds.length === 1 ? auth.organizationIds[0] : null,
				userId: auth.userId,
				oauthClientId: auth.clientId,
			};
	}
}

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
	run: async ({ auth, userAgent }, args) => {
		await db.insert(mcpFeedback).values({
			...senderColumns(auth),
			userAgent,
			type: args.type,
			message: redact(args.message),
		});
		return { received: true };
	},
});
