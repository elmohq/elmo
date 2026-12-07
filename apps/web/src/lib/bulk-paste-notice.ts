import type { SkippedLines } from "@workspace/lib/bulk-prompts";
import { m } from "@/paraglide/messages.js";

export function describeSkipped(skipped: SkippedLines): string | null {
	const duplicates = skipped.duplicateOfExisting.length + skipped.duplicateInPaste.length;
	if (duplicates > 0 && skipped.blank > 0) {
		return m.prompts_list_editor_skipped_duplicates_and_blank_lines({ duplicates, blank: skipped.blank });
	}
	if (duplicates > 0) return m.prompts_list_editor_skipped_duplicates({ count: duplicates });
	if (skipped.blank > 0) return m.prompts_list_editor_skipped_blank_lines({ count: skipped.blank });
	return null;
}
