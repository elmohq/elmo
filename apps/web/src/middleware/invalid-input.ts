import { createMiddleware } from "@tanstack/react-start";
import { setResponseStatus } from "@tanstack/react-start/server";
import { InvalidInputError } from "@/lib/invalid-input-error";

/**
 * Start reports a failed `.validator()` as a plain Error whose message is the
 * JSON-encoded schema issues, and answers it with whatever status the response
 * already had.
 */
function isValidatorFailure(error: unknown): boolean {
	if (!(error instanceof Error) || Object.getPrototypeOf(error) !== Error.prototype) return false;
	try {
		const parsed: unknown = JSON.parse(error.message);
		return (
			Array.isArray(parsed) &&
			parsed.length > 0 &&
			parsed.every((issue) => typeof issue?.message === "string" && Array.isArray(issue?.path))
		);
	} catch {
		return false;
	}
}

export const invalidInputMiddleware = createMiddleware({ type: "function" }).server(async ({ next }) => {
	try {
		return await next();
	} catch (error) {
		if (!isValidatorFailure(error)) throw error;
		setResponseStatus(400);
		throw new InvalidInputError();
	}
});
