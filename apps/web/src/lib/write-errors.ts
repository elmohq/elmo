import { useCallback } from "react";
import { useDeploymentFeatures } from "@/hooks/use-deployment-features";
import { READ_ONLY_ERROR, READ_ONLY_MESSAGE } from "@/lib/read-only-errors";
import { INVALID_SLUG, TAKEN_SLUG } from "@/lib/slug-errors";
import { m } from "@/paraglide/messages";

export const readOnlyRefused = () => m.edits_are_not_allowed();

function isReadOnlyRefusal(message: string): boolean {
	return message.includes(READ_ONLY_MESSAGE) || message.includes(READ_ONLY_ERROR);
}

// Server functions throw these as English; the client swaps in the reader's locale.
const KNOWN_SERVER_ERRORS: Record<string, () => string> = {
	[INVALID_SLUG]: () => m.use_lowercase_letters_numbers(),
	[TAKEN_SLUG]: () => m.that_url_slug_is(),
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
