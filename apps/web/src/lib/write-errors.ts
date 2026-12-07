import { useCallback } from "react";
import { useDeploymentFeatures } from "@/hooks/use-deployment-features";
import { READ_ONLY_ERROR, READ_ONLY_MESSAGE } from "@/lib/read-only-errors";
import { INVALID_SLUG, TAKEN_SLUG } from "@/lib/slug-errors";
import { m } from "@/paraglide/messages.js";

export const readOnlyRefused = () => m.write_errors_edits_are_not_allowed_in_demo_mode();

function isReadOnlyRefusal(message: string): boolean {
	return message.includes(READ_ONLY_MESSAGE) || message.includes(READ_ONLY_ERROR);
}

// Server functions throw these as English; the client swaps in the reader's locale.
const KNOWN_SERVER_ERRORS: Record<string, () => string> = {
	[INVALID_SLUG]: () => m.write_errors_use_lowercase_letters_numbers_and_hyphens(),
	[TAKEN_SLUG]: () => m.write_errors_that_url_slug_is_already_taken(),
};

export function useWriteErrorMessage(): (error: unknown, fallback: string) => string {
	const readOnly = useDeploymentFeatures()?.readOnly ?? false;

	return useCallback(
		(error: unknown, fallback: string) => {
			const message = error instanceof Error ? error.message : "";
			if (isReadOnlyRefusal(message)) return readOnlyRefused();
			if (message) return KNOWN_SERVER_ERRORS[message]?.() ?? message;
			return readOnly ? readOnlyRefused() : fallback;
		},
		[readOnly],
	);
}
