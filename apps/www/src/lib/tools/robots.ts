/**
 * A robots.txt parser and matcher following RFC 9309: groups are keyed by
 * user-agent product token, the longest matching path pattern wins, and Allow
 * beats Disallow on a tie. `*` and `$` in patterns are honored.
 *
 * Pure — no network, no Node built-ins — so both the server handler and the
 * tests can use it directly.
 */

export interface RobotsRule {
	type: "allow" | "disallow";
	/** The raw pattern as written, e.g. `/admin/` or `/*.php$`. */
	pattern: string;
}

export interface RobotsGroup {
	/** Lowercased product tokens this group applies to. */
	agents: string[];
	rules: RobotsRule[];
	crawlDelay?: number;
}

export interface ParsedRobots {
	groups: RobotsGroup[];
	sitemaps: string[];
}

export interface AgentVerdict {
	allowed: boolean;
	/**
	 * The user-agent token whose group governs this bot, `*` for the catch-all,
	 * or null when no group matches (nothing constrains the bot).
	 */
	matchedAgent: string | null;
	/** The winning rule, or null when no pattern matched the path. */
	matchedRule: RobotsRule | null;
	/** Every disallow pattern in the governing group, for "partially blocked". */
	disallowedPatterns: string[];
	crawlDelay?: number;
}

function splitDirective(rawLine: string): { field: string; value: string } | null {
	const line = rawLine.split("#")[0].trim();
	const separator = line.indexOf(":");
	if (separator === -1) return null;
	return { field: line.slice(0, separator).trim().toLowerCase(), value: line.slice(separator + 1).trim() };
}

function applyGroupDirective(group: RobotsGroup, field: string, value: string): void {
	if (field === "crawl-delay") {
		const delay = Number.parseFloat(value);
		if (Number.isFinite(delay)) group.crawlDelay = delay;
		return;
	}
	// An empty value is a no-op: "Disallow:" disallows nothing.
	if (value && (field === "allow" || field === "disallow")) group.rules.push({ type: field, pattern: value });
}

const GROUP_DIRECTIVES = new Set(["allow", "disallow", "crawl-delay"]);

interface ParseState extends ParsedRobots {
	// Consecutive User-agent lines share one group; the first rule line closes
	// the header, so a later User-agent starts a new group.
	headerOpen: boolean;
}

function applyDirective(state: ParseState, field: string, value: string): void {
	const current = state.groups.at(-1);
	if (field === "user-agent") {
		if (!value) return;
		if (current && state.headerOpen) current.agents.push(value.toLowerCase());
		else state.groups.push({ agents: [value.toLowerCase()], rules: [] });
		state.headerOpen = true;
	} else if (field === "sitemap") {
		if (value) state.sitemaps.push(value);
	} else if (current && GROUP_DIRECTIVES.has(field)) {
		state.headerOpen = false;
		applyGroupDirective(current, field, value);
	}
}

export function parseRobotsTxt(text: string): ParsedRobots {
	const state: ParseState = { groups: [], sitemaps: [], headerOpen: false };
	for (const rawLine of text.split(/\r?\n/)) {
		const directive = splitDirective(rawLine);
		if (directive) applyDirective(state, directive.field, directive.value);
	}
	return { groups: state.groups, sitemaps: state.sitemaps };
}

/**
 * The group a bot obeys: the longest user-agent token that prefix-matches its
 * name, falling back to `*`. This is why `Googlebot-News` follows a `Googlebot`
 * group when it has none of its own, and why a named group makes the crawler
 * ignore `User-agent: *` entirely.
 */
function selectAgent(groups: RobotsGroup[], userAgent: string): string | null {
	const bot = userAgent.toLowerCase();
	let best: string | null = null;

	for (const group of groups) {
		for (const agent of group.agents) {
			if (agent === "*") continue;
			if (!bot.startsWith(agent)) continue;
			if (!best || agent.length > best.length) best = agent;
		}
	}

	if (best) return best;
	return groups.some((group) => group.agents.includes("*")) ? "*" : null;
}

/**
 * RFC 9309 path matching: `*` matches any run of characters and a trailing `$`
 * anchors the end. Taking each literal segment at its leftmost match is enough
 * for globs like these, and keeps the work bounded by path length times pattern
 * length where a regex could backtrack on a hostile pattern.
 */
export function patternMatches(pattern: string, path: string): boolean {
	const anchored = pattern.endsWith("$");
	const segments = (anchored ? pattern.slice(0, -1) : pattern).split("*");
	const first = segments[0];
	const last = segments[segments.length - 1];

	if (segments.length === 1) return anchored ? path === first : path.startsWith(first);
	if (!path.startsWith(first)) return false;

	let position = first.length;
	for (const segment of segments.slice(1, -1)) {
		const found = path.indexOf(segment, position);
		if (found === -1) return false;
		position = found + segment.length;
	}

	if (anchored) return path.length - last.length >= position && path.endsWith(last);
	return path.indexOf(last, position) !== -1;
}

export function evaluate(robots: ParsedRobots, userAgent: string, path: string): AgentVerdict {
	const matchedAgent = selectAgent(robots.groups, userAgent);
	if (!matchedAgent) {
		return { allowed: true, matchedAgent: null, matchedRule: null, disallowedPatterns: [] };
	}

	// Groups repeating the same token are merged, per RFC 9309.
	const applicable = robots.groups.filter((group) => group.agents.includes(matchedAgent));
	const rules = applicable.flatMap((group) => group.rules);
	const crawlDelay = applicable.find((group) => group.crawlDelay !== undefined)?.crawlDelay;

	let winner: RobotsRule | null = null;
	for (const rule of rules) {
		if (!patternMatches(rule.pattern, path)) continue;
		if (!winner) {
			winner = rule;
			continue;
		}
		if (rule.pattern.length > winner.pattern.length) {
			winner = rule;
		} else if (rule.pattern.length === winner.pattern.length && rule.type === "allow") {
			// Equal specificity: the permissive rule wins.
			winner = rule;
		}
	}

	return {
		allowed: winner ? winner.type === "allow" : true,
		matchedAgent,
		matchedRule: winner,
		disallowedPatterns: rules.filter((rule) => rule.type === "disallow").map((rule) => rule.pattern),
		crawlDelay,
	};
}
