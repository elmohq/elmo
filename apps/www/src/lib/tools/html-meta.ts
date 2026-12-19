/**
 * The few facts the llms.txt generator needs from a page: what it is called and
 * what it is about. We only ever read a truncated `<head>` and never render the
 * result as HTML.
 *
 * Pure — no network, no Node built-ins.
 */
import { scanElements, scanTags } from "@/lib/html-scan";

export interface PageMeta {
	title: string | null;
	description: string | null;
}

const NAMED_ENTITIES: Record<string, string> = {
	amp: "&",
	lt: "<",
	gt: ">",
	quot: '"',
	apos: "'",
	nbsp: " ",
	mdash: "—",
	ndash: "–",
	hellip: "…",
	rsquo: "’",
	lsquo: "‘",
	rdquo: "”",
	ldquo: "“",
};

function decodeHtmlEntities(value: string): string {
	return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity: string) => {
		if (entity.startsWith("#")) {
			const code = entity[1]?.toLowerCase() === "x" ? Number.parseInt(entity.slice(2), 16) : Number(entity.slice(1));
			return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : match;
		}
		return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
	});
}

function clean(value: string | undefined): string | null {
	if (!value) return null;
	const text = decodeHtmlEntities(value).replace(/\s+/g, " ").trim();
	return text || null;
}

/** Meta tag content keyed by `name:<value>` or `property:<value>`; the first occurrence wins. */
function metaContents(html: string): Map<string, string> {
	const contents = new Map<string, string>();
	for (const { attributes } of scanTags(html, "meta")) {
		const content = attributes.get("content");
		if (content === undefined) continue;
		for (const attribute of ["name", "property"]) {
			const key = attributes.get(attribute)?.toLowerCase();
			if (key && !contents.has(`${attribute}:${key}`)) contents.set(`${attribute}:${key}`, content);
		}
	}
	return contents;
}

export function extractPageMeta(html: string): PageMeta {
	const head = html.slice(0, 200_000);
	const meta = metaContents(head);
	const firstTitle = scanElements(head, "title").next();
	const title = clean(firstTitle.done ? undefined : firstTitle.value.text) ?? clean(meta.get("property:og:title"));
	const description = clean(meta.get("name:description")) ?? clean(meta.get("property:og:description"));

	return { title, description };
}

/**
 * Fallback title for a page we could not fetch: the last path segment, made
 * readable. `/blog/ai-crawler-checker/` becomes "Ai crawler checker" — worse
 * than the real `<title>`, still better than a bare URL in a link list.
 */
export function titleFromUrl(url: string): string {
	let pathname: string;
	try {
		pathname = new URL(url).pathname;
	} catch {
		pathname = url;
	}

	const segment = pathname.split("/").filter(Boolean).pop();
	if (!segment) return "Home";

	const words = decodeURIComponent(segment)
		.replace(/\.(html?|php|aspx?)$/i, "")
		.replace(/[-_]+/g, " ")
		.trim();

	if (!words) return "Home";
	return words.charAt(0).toUpperCase() + words.slice(1);
}
