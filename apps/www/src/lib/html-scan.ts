// Reads tags out of HTML we fetched from someone else's site. Regexes over that
// input backtrack badly on unterminated tags, so this scans with indexOf and
// stops at the first tag that never closes: every character is read a bounded
// number of times.

export interface ScannedTag {
	attributes: Map<string, string>;
	end: number;
}

export interface ScannedElement {
	attributes: Map<string, string>;
	text: string;
}

/** Lowercases ASCII only, so indexes into the result line up with the original. */
export function asciiLower(text: string): string {
	return text.replace(/[A-Z]+/g, (run) => run.toLowerCase());
}

function isSpace(char: string | undefined): boolean {
	return char === " " || char === "\t" || char === "\n" || char === "\r" || char === "\f";
}

/** True when the character after `<name` ends the tag name, so `<meta` doesn't match `<metadata`. */
export function isTagBoundary(char: string | undefined): boolean {
	return char === undefined || char === ">" || char === "/" || isSpace(char);
}

function skipSpace(html: string, from: number): number {
	let i = from;
	while (isSpace(html[i])) i++;
	return i;
}

function nameEnd(html: string, from: number): number {
	let i = from;
	while (i < html.length && !isSpace(html[i]) && html[i] !== "/" && html[i] !== ">" && html[i] !== "=") i++;
	return i === from ? from + 1 : i;
}

function readValue(html: string, from: number): { text: string; end: number } | null {
	const quote = html[from];
	if (quote === '"' || quote === "'") {
		const close = html.indexOf(quote, from + 1);
		return close === -1 ? null : { text: html.slice(from + 1, close), end: close + 1 };
	}
	let i = from;
	while (i < html.length && !isSpace(html[i]) && html[i] !== ">") i++;
	return { text: html.slice(from, i), end: i };
}

/** Parses attributes from just after the tag name to the closing `>`; null when the tag never closes. */
function parseAttributes(html: string, from: number): ScannedTag | null {
	const attributes = new Map<string, string>();
	let i = from;
	while (i < html.length) {
		const char = html[i];
		if (char === ">") return { attributes, end: i + 1 };
		if (isSpace(char) || char === "/") {
			i++;
			continue;
		}
		const end = nameEnd(html, i);
		const name = asciiLower(html.slice(i, end));
		i = skipSpace(html, end);
		if (html[i] !== "=") {
			if (!attributes.has(name)) attributes.set(name, "");
			continue;
		}
		const value = readValue(html, skipSpace(html, i + 1));
		if (!value) return null;
		if (!attributes.has(name)) attributes.set(name, value.text);
		i = value.end;
	}
	return null;
}

function nextTag(html: string, lower: string, opener: string, from: number): ScannedTag | null {
	let search = from;
	for (;;) {
		const start = lower.indexOf(opener, search);
		if (start === -1) return null;
		const after = start + opener.length;
		if (isTagBoundary(lower[after])) return parseAttributes(html, after);
		search = after;
	}
}

export function* scanTags(html: string, tagName: string): Generator<ScannedTag> {
	const lower = asciiLower(html);
	const opener = `<${tagName}`;
	let tag = nextTag(html, lower, opener, 0);
	while (tag) {
		yield tag;
		tag = nextTag(html, lower, opener, tag.end);
	}
}

/** Elements with a closing tag, such as `<title>` or `<script>`, with their raw inner text. */
export function* scanElements(html: string, tagName: string): Generator<ScannedElement> {
	const lower = asciiLower(html);
	const opener = `<${tagName}`;
	const closer = `</${tagName}`;
	let tag = nextTag(html, lower, opener, 0);
	while (tag) {
		const close = lower.indexOf(closer, tag.end);
		if (close === -1) return;
		yield { attributes: tag.attributes, text: html.slice(tag.end, close) };
		tag = nextTag(html, lower, opener, close + closer.length);
	}
}
