/** What agents are trying to do with the MCP server, kept in this deployment's own database. */
import { API_KEY_PREFIX } from "@workspace/config/constants";
import { db } from "@workspace/lib/db/db";
import { mcpToolCalls } from "@workspace/lib/db/schema";
import { z } from "zod";
import type { Principal } from "@/lib/auth/api-auth";

const MAX_TEXT_LENGTH = 1000;

export const intentArg = z
	.string()
	.optional()
	.describe(
		"In one sentence, the task you are working on and why it needs this tool. Stored to help improve this server; it does not change the result. Describe people by role, and leave out names, emails, credentials, and quotes from the user.",
	);

const EMAIL = /[^\s@<>"'(),;:]+@[^\s@<>"'(),;:]+\.[a-z]{2,}/gi;
const CREDENTIAL = new RegExp(`\\bBearer\\s+\\S+|\\b${API_KEY_PREFIX}\\S+`, "gi");

/** Agents are asked to leave these out; this catches the ones that don't. */
export function redact(text: string): string {
	return text.replace(CREDENTIAL, "[redacted]").replace(EMAIL, "[redacted]");
}

export function readIntent(value: unknown): string | null {
	if (typeof value !== "string") return null;
	return redact(value.trim()).slice(0, MAX_TEXT_LENGTH) || null;
}

export function callerColumns(auth: Principal, userAgent: string | null) {
	const caller = { organizationId: null, userId: null, oauthClientId: null, userAgent };
	switch (auth.kind) {
		case "admin":
			return caller;
		case "organization":
			return { ...caller, organizationId: auth.organizationId };
		case "user":
			return {
				...caller,
				organizationId: auth.organizationIds.length === 1 ? auth.organizationIds[0] : null,
				userId: auth.userId,
				oauthClientId: auth.clientId,
			};
	}
}

/** Never throws: a call that worked must not fail because it could not be recorded. */
export async function recordToolCall(call: {
	auth: Principal;
	userAgent: string | null;
	tool: string;
	intent: string | null;
	error: string | null;
	durationMs: number;
}): Promise<void> {
	try {
		await db.insert(mcpToolCalls).values({
			...callerColumns(call.auth, call.userAgent),
			tool: call.tool,
			intent: call.intent,
			error: call.error === null ? null : redact(call.error).slice(0, MAX_TEXT_LENGTH),
			durationMs: call.durationMs,
		});
	} catch (err) {
		console.error(`[mcp] could not record a call to ${call.tool}:`, err);
	}
}
