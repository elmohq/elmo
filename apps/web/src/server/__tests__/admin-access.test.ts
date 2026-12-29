import { expect, it, vi } from "vitest";
import * as admin from "@/server/admin";

vi.mock("@workspace/lib/db/db", () => ({ db: {} }));
vi.mock("@/lib/auth/helpers", () => ({
	isAdmin: () => false,
	requireAuthSession: async () => ({ user: { id: "not-an-admin" } }),
}));
vi.mock("@tanstack/react-start", () => ({
	createServerFn: () => {
		const builder = { validator: () => builder, handler: (run: unknown) => run };
		return builder;
	},
}));

it.each(Object.entries(admin))("%s refuses anyone who isn't an admin", async (_, call) => {
	await expect((call as (args: unknown) => Promise<unknown>)({ data: {} })).rejects.toThrow("Admin access required");
});
