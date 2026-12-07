import { evaluate, parseRobotsTxt } from "@/lib/tools/robots";

export interface AiCrawler {
	token: string;
	owner: string;
	kind: "search" | "training";
	purpose: string;
}

export const AI_CRAWLERS: AiCrawler[] = [
	{ token: "OAI-SearchBot", owner: "OpenAI", kind: "search", purpose: "Indexes pages for ChatGPT search results" },
	{ token: "ChatGPT-User", owner: "OpenAI", kind: "search", purpose: "Fetches pages when a ChatGPT user asks" },
	{ token: "GPTBot", owner: "OpenAI", kind: "training", purpose: "Collects training data for OpenAI models" },
	{ token: "Claude-SearchBot", owner: "Anthropic", kind: "search", purpose: "Indexes pages for Claude's web search" },
	{ token: "ClaudeBot", owner: "Anthropic", kind: "training", purpose: "Collects training data for Claude" },
	{ token: "PerplexityBot", owner: "Perplexity", kind: "search", purpose: "Indexes pages for Perplexity answers" },
	{
		token: "Google-Extended",
		owner: "Google",
		kind: "training",
		purpose: "Controls use of your content for Gemini training and grounding",
	},
	{
		token: "Applebot-Extended",
		owner: "Apple",
		kind: "training",
		purpose: "Controls use of your content for Apple Intelligence",
	},
	{
		token: "CCBot",
		owner: "Common Crawl",
		kind: "training",
		purpose: "Builds the open web crawl many models train on",
	},
];

export type CrawlerAccess = "allowed" | "blocked" | "unknown";

export function isAllowedByRobots(robotsTxt: string, crawler: string, path = "/"): boolean {
	return evaluate(parseRobotsTxt(robotsTxt), crawler, path).allowed;
}

export function aiCrawlerAccess(robotsTxt: string | null): { crawler: AiCrawler; access: CrawlerAccess }[] {
	return AI_CRAWLERS.map((crawler) => ({
		crawler,
		access: robotsTxt === null ? "unknown" : isAllowedByRobots(robotsTxt, crawler.token) ? "allowed" : "blocked",
	}));
}
