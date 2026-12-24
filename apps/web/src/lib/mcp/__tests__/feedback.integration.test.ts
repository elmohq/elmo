import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { resetDeploymentCache } from "@workspace/deployment";
import { db } from "@workspace/lib/db/db";
import { mcpFeedback, organization, user } from "@workspace/lib/db/schema";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import type { UserAuth } from "@/lib/auth/api-auth";
import { handleMcpRequest } from "../server";

const ORG = "mcp-feedback-org";
const USER = "mcp-feedback-user";

const person: UserAuth = {
	kind: "user",
	userId: USER,
	email: "someone@example.com",
	name: "Someone",
	organizationIds: [ORG],
	clientId: "client_1",
	expiresAt: null,
};

async function connect() {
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
	return client;
}

async function cleanUp() {
	await db.delete(organization).where(eq(organization.id, ORG));
	await db.delete(user).where(eq(user.id, USER));
}

function setMode(mode: "local" | "demo") {
	vi.stubEnv("DEPLOYMENT_MODE", mode);
	resetDeploymentCache();
}

beforeAll(async () => {
	await cleanUp();
	await db.insert(organization).values({ id: ORG, name: "MCP Feedback", slug: ORG, createdAt: new Date() });
	await db.insert(user).values({ id: USER, name: "Someone", email: "mcp-feedback@example.com" });
});

afterAll(async () => {
	await cleanUp();
	vi.unstubAllEnvs();
	resetDeploymentCache();
});

it("stores an agent's feedback with who sent it, without personal details", async () => {
	setMode("local");
	const client = await connect();
	expect(client.getInstructions()).toContain("send_feedback");
	const result = await client.callTool({
		name: "send_feedback",
		arguments: {
			type: "missing_capability",
			message: "No tool exports citations as CSV for boss@example.com using elmo_abc123",
		},
	});
	await client.close();

	expect(result.isError).toBeFalsy();
	expect(await db.select().from(mcpFeedback).where(eq(mcpFeedback.userId, USER))).toEqual([
		expect.objectContaining({
			type: "missing_capability",
			message: "No tool exports citations as CSV for [redacted] using [redacted]",
			organizationId: ORG,
			oauthClientId: "client_1",
			userAgent: "test-agent/1.0",
		}),
	]);
});

it("does not point agents at feedback in a read-only deployment, which has nowhere to put it", async () => {
	setMode("demo");
	const client = await connect();
	expect(client.getInstructions()).not.toContain("send_feedback");
	await client.close();
});
