function languageName(tag: string): string {
	try {
		const name = new Intl.DisplayNames(["en"], { type: "language" }).of(tag);
		return name && name !== tag ? `${name} (BCP 47 "${tag}")` : `the language with BCP 47 tag "${tag}"`;
	} catch {
		return `the language with BCP 47 tag "${tag}"`;
	}
}

/** Appended to the Opportunities task so the report's prose is written in REPORT_LANGUAGE. */
export function reportLanguageInstruction(language = process.env.REPORT_LANGUAGE): string {
	const tag = language?.trim();
	if (!tag || tag.toLowerCase() === "en" || tag.toLowerCase().startsWith("en-")) return "";
	// Related prompts must match tracked prompt text exactly to resolve to a prompt id.
	return `\n- language: write every summary bullet, opportunity title, "why" and risk in ${languageName(tag)}. Keep brand, product and site names as they are, and copy relatedPrompts verbatim in their original language, exactly as written in the data.`;
}
