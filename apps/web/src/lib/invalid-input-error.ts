export const INVALID_INPUT = "Bad Request: Invalid server function input";

export class InvalidInputError extends Error {
	constructor() {
		super(INVALID_INPUT);
		this.name = "InvalidInputError";
	}
}
