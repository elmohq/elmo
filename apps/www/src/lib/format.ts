/**
 * Format a "YYYY-MM-DD" frontmatter date as e.g. "May 30, 2026". Parsed and
 * rendered in UTC so the displayed day matches the frontmatter regardless of
 * the viewer's timezone.
 */
export function formatPostDate(value: string): string {
	const date = new Date(`${value}T00:00:00Z`);
	if (Number.isNaN(date.getTime())) return value;
	return date.toLocaleDateString("en-US", {
		month: "long",
		day: "numeric",
		year: "numeric",
		timeZone: "UTC",
	});
}

const MINOR_WORDS = new Set(["a", "an", "and", "for", "in", "of", "on", "or", "the", "to", "vs"]);

/** Capitalises each word and each hyphenated part, leaving minor words and existing capitals (SaaS, HR) alone. */
export function titleCase(text: string) {
	return text
		.split(" ")
		.map((word, i) => (i > 0 && MINOR_WORDS.has(word) ? word : word.replace(/(^|-)(\w)/g, (m) => m.toUpperCase())))
		.join(" ");
}
