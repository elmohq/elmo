/**
 * Sitemap XML reading, split into the pure part (parsing) and the part that
 * needs the network (walking a sitemap index). Regex over a real XML parser
 * because sitemaps are a fixed, shallow shape and the bodies are byte-capped.
 */
import { fetchRemoteText } from "./fetch-remote";

export interface ParsedSitemap {
	/** `<loc>` values from `<url>` entries. */
	urls: string[];
	/** `<loc>` values from `<sitemap>` entries — this file is an index. */
	sitemaps: string[];
}

const LOC_PATTERN = /<loc>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/loc>/gi;

function locsWithin(xml: string, container: "url" | "sitemap"): string[] {
	const blocks = xml.match(new RegExp(`<${container}\\b[^>]*>[\\s\\S]*?</${container}>`, "gi")) ?? [];
	const found: string[] = [];

	for (const block of blocks) {
		LOC_PATTERN.lastIndex = 0;
		const match = LOC_PATTERN.exec(block);
		const loc = match?.[1]?.trim();
		if (loc) found.push(loc);
	}

	return found;
}

export function parseSitemap(xml: string): ParsedSitemap {
	return { urls: locsWithin(xml, "url"), sitemaps: locsWithin(xml, "sitemap") };
}

/** Paths that are never worth listing in an llms.txt. */
const SKIPPED_EXTENSIONS =
	/\.(?:png|jpe?g|gif|webp|avif|svg|ico|css|js|mjs|json|xml|txt|zip|gz|mp4|webm|mp3|wav|woff2?|ttf|eot)$/i;

export function isContentUrl(candidate: string, origin: string): boolean {
	let url: URL;
	try {
		url = new URL(candidate);
	} catch {
		return false;
	}

	if (url.origin !== origin) return false;
	if (url.protocol !== "https:" && url.protocol !== "http:") return false;
	return !SKIPPED_EXTENSIONS.test(url.pathname);
}

export function canonicalizeUrl(candidate: string): string {
	const url = new URL(candidate);
	url.hash = "";
	url.search = "";
	if (url.pathname.length > 1 && url.pathname.endsWith("/")) url.pathname = url.pathname.slice(0, -1);
	return url.toString();
}

const SITEMAP_TIMEOUT_MS = 6_000;

async function fetchSitemapXml(url: URL, timeoutMs: number): Promise<string | null> {
	try {
		const response = await fetchRemoteText(url, {
			accept: "application/xml,text/xml;q=0.9,*/*;q=0.8",
			timeoutMs,
		});
		return response.ok ? response.body : null;
	} catch {
		return null;
	}
}

function sameOriginSitemaps(children: string[], origin: string, seen: Set<string>): URL[] {
	const queued: URL[] = [];
	for (const child of children) {
		if (seen.has(child)) continue;
		seen.add(child);
		if (!URL.canParse(child)) continue;
		const childUrl = new URL(child);
		if (childUrl.origin === origin) queued.push(childUrl);
	}
	return queued;
}

/** Adds content URLs until the cap; returns false once the cap cut the list short. */
function addContentUrls(candidates: string[], origin: string, urls: Set<string>, maxUrls: number): boolean {
	for (const candidate of candidates) {
		if (!isContentUrl(candidate, origin)) continue;
		if (urls.size >= maxUrls) return false;
		urls.add(canonicalizeUrl(candidate));
	}
	return true;
}

/**
 * Reads a sitemap, descending into an index up to `maxSitemaps` children, and
 * returns same-origin content URLs. Bounded three ways — request count, URL
 * count, and a wall-clock deadline — because this runs in a serverless function
 * that will be killed mid-flight rather than return a partial answer, and a
 * partial answer is exactly what we want from a slow site.
 */
export async function collectSitemapUrls(
	entry: URL,
	origin: string,
	limits: { maxUrls: number; maxSitemaps: number; deadline: number },
): Promise<{ urls: string[]; truncated: boolean }> {
	const queue: URL[] = [entry];
	const seenSitemaps = new Set<string>([entry.toString()]);
	const urls = new Set<string>();
	let fetched = 0;

	while (queue.length > 0 && fetched < limits.maxSitemaps) {
		const remaining = limits.deadline - Date.now();
		if (remaining < 1_000) return { urls: [...urls], truncated: true };

		const next = queue.shift();
		if (!next) break;
		fetched++;

		const xml = await fetchSitemapXml(next, Math.min(SITEMAP_TIMEOUT_MS, remaining));
		if (xml === null) continue;

		const parsed = parseSitemap(xml);
		queue.push(...sameOriginSitemaps(parsed.sitemaps, origin, seenSitemaps));
		if (!addContentUrls(parsed.urls, origin, urls, limits.maxUrls)) return { urls: [...urls], truncated: true };
	}

	return { urls: [...urls], truncated: queue.length > 0 };
}
