import { scanElements, scanTags } from "@/lib/html-scan";
import { fetchRemoteText } from "@/lib/tools/fetch-remote";
import { aiCrawlerAccess } from "./robots";
import type { SiteSignals } from "./types";

const NAMED_ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decodeEntities(text: string): string {
	return text
		.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|([a-z]+));/gi, (entity, hex?: string, dec?: string, name?: string) => {
			if (name) return NAMED_ENTITIES[name.toLowerCase()] ?? entity;
			const codePoint = hex ? Number.parseInt(hex, 16) : Number(dec);
			return codePoint > 0 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : "";
		})
		.replace(/\s+/g, " ")
		.trim();
}

/** Meta tag content by `name` or `property` value, lowercased; the first occurrence wins. */
function metaContents(html: string): Map<string, string> {
	const contents = new Map<string, string>();
	for (const { attributes } of scanTags(html, "meta")) {
		const content = attributes.get("content");
		if (content === undefined) continue;
		for (const key of [attributes.get("name"), attributes.get("property")]) {
			const normalized = key?.toLowerCase();
			if (normalized && !contents.has(normalized)) contents.set(normalized, decodeEntities(content));
		}
	}
	return contents;
}

function collectTypes(node: unknown, into: Set<string>): void {
	if (Array.isArray(node)) {
		for (const item of node) collectTypes(item, into);
		return;
	}
	if (!node || typeof node !== "object") return;
	const record = node as Record<string, unknown>;
	const type = record["@type"];
	for (const value of Array.isArray(type) ? type : [type]) {
		if (typeof value === "string") into.add(value);
	}
	if (record["@graph"]) collectTypes(record["@graph"], into);
}

export function parseHomepage(html: string): Pick<SiteSignals, "title" | "description" | "structuredDataTypes"> {
	const meta = metaContents(html);
	const firstTitle = scanElements(html, "title").next();
	const title = decodeEntities(firstTitle.done ? "" : firstTitle.value.text) || (meta.get("og:title") ?? "");
	const description = meta.get("description") || (meta.get("og:description") ?? "");
	const types = new Set<string>();
	for (const script of scanElements(html, "script")) {
		if (script.attributes.get("type")?.trim().toLowerCase() !== "application/ld+json") continue;
		try {
			collectTypes(JSON.parse(script.text), types);
		} catch {}
	}
	return {
		title: title.slice(0, 200),
		description: description.slice(0, 400),
		structuredDataTypes: [...types].slice(0, 12),
	};
}

function looksLikeHtml(contentType: string | null, text: string): boolean {
	return Boolean(contentType?.includes("text/html")) || /^\s*<(!doctype|html)/i.test(text);
}

export async function checkSite(host: string): Promise<SiteSignals> {
	const origin = `https://${host}`;
	const [homepage, robots, llms] = await Promise.allSettled([
		fetchRemoteText(new URL(`${origin}/`), { accept: "text/html,*/*;q=0.5" }),
		fetchRemoteText(new URL(`${origin}/robots.txt`), { maxBytes: 256 * 1024, accept: "text/plain,*/*;q=0.5" }),
		fetchRemoteText(new URL(`${origin}/llms.txt`), { maxBytes: 64 * 1024, accept: "text/plain,*/*;q=0.5" }),
	]);

	const page = homepage.status === "fulfilled" && homepage.value.status < 400 ? homepage.value : null;
	const parsed = page ? parseHomepage(page.body) : { title: "", description: "", structuredDataTypes: [] };

	let robotsTxt: string | null = null;
	let robotsState: SiteSignals["robotsTxt"] = "unreachable";
	if (robots.status === "fulfilled") {
		const { status, contentType, body: text } = robots.value;
		if (status >= 400 && status < 500) {
			robotsTxt = "";
			robotsState = "missing";
		} else if (status < 300 && !looksLikeHtml(contentType, text)) {
			robotsTxt = text;
			robotsState = "found";
		} else if (status < 300) {
			robotsTxt = "";
			robotsState = "missing";
		}
	}

	const llmsTxt =
		llms.status === "fulfilled" &&
		llms.value.status === 200 &&
		!looksLikeHtml(llms.value.contentType, llms.value.body) &&
		llms.value.body.trim().length > 0;

	return {
		homepageReachable: page !== null,
		...parsed,
		robotsTxt: robotsState,
		llmsTxt,
		crawlers: aiCrawlerAccess(robotsTxt).map(({ crawler, access }) => ({ ...crawler, access })),
	};
}
