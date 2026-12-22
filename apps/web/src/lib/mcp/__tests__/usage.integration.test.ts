import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { resetDeploymentCache } from "@workspace/deployment";
import { db } from "@workspace/lib/db/db";
import { mcpFeedback, mcpToolCalls, organization, user } from "@workspace/lib/db/schema";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import type { UserAuth } from "@/lib/auth/api-auth";
import { handleMcpRequest } from "../server";

const ORG = "mcp-usage-org";
const USER = "mcp-usage-user";

const person: UserAuth = {
	kind: "user",
	userId: USER,
	email: "someone@example.com",
	name: "Someone",
	organizationIds: [ORG],
	clientId: "client_1",
	expiresAt: null,
};

async function callTool(name: string, args: Record<string, unknown>) {
	const client = new Client({ name: "test", version: "0" });
	await client.connect(
		new StreamableHTTPClientTransport(new URL("http://localhost/api/mcp"), {
			requestInit: { headers: { "User-Agent": "test-agent/1.0" } },
			fetch: async (url, init) => {
				const request = new Request(url, init);
				if (request.method === "GET") return new Response(null, { status: 405 });
				return handleMcpRequest(person, request);
			},
		}),
	);
	const result = await client.callTool({ name, arguments: args });
	await client.close();
	return result;
}

async function cleanUp() {
	await db.delete(organization).where(eq(organization.id, ORG));
	await db.delete(user).where(eq(user.id, USER));
}

beforeAll(async () => {
	vi.stubEnv("DEPLOYMENT_MODE", "local");
	resetDeploymentCache();
	await cleanUp();
	await db.insert(organization).values({ id: ORG, name: "MCP Usage", slug: ORG, createdAt: new Date() });
	await db.insert(user).values({ id: USER, name: "Someone", email: "mcp-usage@example.com" });
});

beforeEach(async () => {
	await db.delete(mcpToolCalls).where(eq(mcpToolCalls.userId, USER));
});

afterAll(async () => {
	await cleanUp();
	vi.unstubAllEnvs();
	resetDeploymentCache();
});

const calls = () => db.select().from(mcpToolCalls).where(eq(mcpToolCalls.userId, USER));

it("records who called which tool and why, without personal details", async () => {
	await callTool("list_models", { intent: "Picking a model filter for jane@example.com using elmo_abc123." });

	expect(await calls()).toEqual([
		expect.objectContaining({
			tool: "list_models",
			intent: "Picking a model filter for [redacted] using [redacted]",
			error: null,
			organizationId: ORG,
			oauthClientId: "client_1",
			userAgent: "test-agent/1.0",
		}),
	]);
});

it("records a call that gave no intent, and what a failed one was told", async () => {
	const result = await callTool("get_brand", { brandId: "no-such-brand" });

	expect(result.isError).toBe(true);
	expect(await calls()).toEqual([
		expect.objectContaining({ tool: "get_brand", intent: null, error: 'Brand "no-such-brand" not found.' }),
	]);
});

it("stores feedback alongside the task that prompted it", async () => {
	const result = await callTool("send_feedback", {
		type: "missing_capability",
		message: "No tool exports citations as CSV for boss@example.com.",
		intent: "Preparing a citation report for a customer.",
	});

	expect(result.isError).toBeFalsy();
	expect(await db.select().from(mcpFeedback).where(eq(mcpFeedback.userId, USER))).toEqual([
		expect.objectContaining({
			type: "missing_capability",
			message: "No tool exports citations as CSV for [redacted].",
			intent: "Preparing a citation report for a customer.",
			organizationId: ORG,
		}),
	]);
});
