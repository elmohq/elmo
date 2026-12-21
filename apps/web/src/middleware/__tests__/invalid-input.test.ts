import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { InvalidInputError } from "@/lib/invalid-input-error";
import { invalidInputMiddleware } from "@/middleware/invalid-input";

const response = vi.hoisted(() => ({ status: 200 }));
vi.mock("@tanstack/react-start/server", () => ({
	setResponseStatus: (status: number) => {
		response.status = status;
	},
}));

type ServerMiddleware = (opts: { next: () => Promise<unknown> }) => Promise<unknown>;
const callWith = (next: () => Promise<unknown>) =>
	(invalidInputMiddleware.options.server as unknown as ServerMiddleware)({ next });

async function startValidationError(schema: z.ZodType, input: unknown): Promise<Error> {
	const result = await schema["~standard"].validate(input);
	if (!("issues" in result) || !result.issues) throw new Error("expected the input to be rejected");
	return new Error(JSON.stringify(result.issues, undefined, 2));
}

describe("invalidInputMiddleware", () => {
	beforeEach(() => {
		response.status = 200;
	});

	it("answers a server function call with missing input with a 400", async () => {
		const error = await startValidationError(z.object({ brandId: z.string() }), undefined);

		await expect(callWith(() => Promise.reject(error))).rejects.toBeInstanceOf(InvalidInputError);
		expect(response.status).toBe(400);
	});

	it("leaves errors raised by the function itself untouched", async () => {
		const failure = new Error("database unavailable");
		await expect(callWith(() => Promise.reject(failure))).rejects.toBe(failure);

		const parseFailure = z.object({ brandId: z.string() }).safeParse({}).error;
		await expect(callWith(() => Promise.reject(parseFailure))).rejects.toBe(parseFailure);

		expect(response.status).toBe(200);
	});

	it("passes successful calls through", async () => {
		const result = { result: "ok" };
		await expect(callWith(() => Promise.resolve(result))).resolves.toBe(result);
	});
});
