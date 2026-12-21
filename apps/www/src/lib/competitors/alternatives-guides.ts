import { CLOUD_ENTRY_PRICE_USD } from "@workspace/config/plans";
import type { FaqItem } from "@/lib/faqs";
import { getCompetitorBySlug } from "./data";
import type { Competitor } from "./types";

interface GuideSection {
	heading: string;
	paragraphs: string[];
}

interface GuideConfig {
	slugs: string[];
	title: (count: number) => string;
	description: (count: number) => string;
	lead: string;
	about: GuideSection;
	elmoPitch: string;
	blurbs: Record<string, string>;
	sections: GuideSection[];
	faqs: FaqItem[];
	closing: GuideSection;
}

export interface AlternativesGuide extends Omit<GuideConfig, "slugs" | "title" | "description"> {
	tools: Competitor[];
	title: string;
	description: string;
}

const CLOUD_PRICE = `$${CLOUD_ENTRY_PRICE_USD} a month`;

const GUIDES: Record<string, GuideConfig> = {
	"llm-pulse": {
		slugs: ["profound", "peec-ai", "athenahq", "otterly-ai", "brandlight", "evertune"],
		title: (count) => `${count} Best LLM Pulse Alternatives: Free & Paid, Compared · Elmo`,
		description: (count) =>
			`Compare ${count} LLM Pulse alternatives: free open-source Elmo, plus paid tools from $29/mo, with pricing context, agency fit, and API options in one place.`,
		lead: "Looking for an LLM Pulse alternative? Elmo is the free, open-source pick: you self-host it, pay no license or per-seat fees, and can read exactly how every visibility metric is calculated. The rest of this page covers the paid, hosted options, including Profound, Peec AI, and OtterlyAI, with entry prices from $29 a month.",
		about: {
			heading: "About LLM Pulse and What It Costs",
			paragraphs: [
				"LLM Pulse is a hosted, closed-source AI visibility tracker. It monitors how AI engines like ChatGPT, Gemini, Google AI Mode, Google AI Overviews, and Perplexity mention and cite your brand, with weekly, monthly, or daily prompt tracking and plans covering visibility, share of voice, mentions and citations. Paid plans start at EUR 49 per month on its [pricing page](https://llmpulse.ai/pricing), which lists API access on the Scale tier, and a REST API, CLI, and SDKs are described in [its API documentation](https://llmpulse.ai/api-docs). Because it is hosted and closed-source, you cannot audit how its metrics are computed or keep the tracking data on your own infrastructure.",
			],
		},
		elmoPitch: `Elmo tracks how ChatGPT, Google AI Overviews and AI Mode, Gemini, Perplexity, Bing AI Mode, and Claude mention and cite your brand. It is open source, so you can self-host it for free, keep your prompts and data in-house, and read exactly how each metric is calculated. There is no per-seat pricing and no lock-in. If you would rather not run it yourself, managed Elmo Cloud hosting starts at ${CLOUD_PRICE}.`,
		blurbs: {
			profound:
				"Profound is an AI marketing suite with answer engine tracking, prompt volume estimates, and agents. It fits larger teams that want visibility tracking bundled with broader marketing tools. Pricing is not published here, so expect a quote.",
			"peec-ai":
				"A $21M-funded Berlin AI visibility tracker with actions, an agent, and a Data Studio connector. Paid plans start at $95 a month, which puts it in the middle of this list on price.",
			athenahq:
				"Credit-based AI search tracking with content, site health, and shopping tools. There is a free tier to try, and paid plans start at $295 a month, the highest published entry price on this page.",
			"otterly-ai":
				"Self-serve, credit-based AI search monitoring from $29 a month, on engines you pick from 11. At that entry price it is the cheapest paid option on this page.",
			brandlight:
				"A managed enterprise AI visibility platform with content, shopping, and AI ads modules. Pricing is not published here, so it works on a sales-led basis rather than self-serve signup.",
			evertune:
				"An AI visibility and GEO platform that uses consumer panel data alongside prompt tracking. Paid plans start at $60 a month.",
		},
		sections: [
			{
				heading: "Cheaper Than LLM Pulse?",
				paragraphs: [
					`Two options on this page cost less than a typical paid LLM Pulse plan. Elmo is free if you self-host it: you pay only for your own infrastructure and the AI provider keys you choose. OtterlyAI starts at $29 a month, and Elmo's managed cloud also starts at ${CLOUD_PRICE}. For Elmo's current plans, see [Elmo pricing](/pricing).`,
				],
			},
			{
				heading: "LLM Pulse Alternatives for Agencies",
				paragraphs: [
					"Agencies need to track AI visibility for many clients without a per-seat charge on every account, and ideally under their own brand. Elmo handles this with white-label deployments, so you can offer the platform to clients as your own product. Read more on [AI visibility software for agencies](/aeo-for/agencies).",
				],
			},
		],
		faqs: [
			{
				question: "Does LLM Pulse have an API?",
				answer:
					"Yes. LLM Pulse offers a REST API, CLI, and SDKs on its Scale tier and above. If API access is your priority, our AI visibility tools with API access list compares which alternatives expose their data this way; Elmo offers API, SDK, and MCP access too.",
				links: [{ text: "AI visibility tools with API access", href: "/ai-visibility-tools/features/data-export-api" }],
			},
			{
				question: "What do LLM Pulse alternatives cost?",
				answer: `They range from free to enterprise quotes. Elmo is free to self-host, with managed cloud from ${CLOUD_PRICE}. Among the paid tools, OtterlyAI starts at $29 a month, Evertune at $60, Peec AI at $95, and AthenaHQ at $295 with a free tier. Profound and Brandlight do not publish entry pricing on this page.`,
			},
		],
		closing: {
			heading: "When LLM Pulse Is Still a Good Choice",
			paragraphs: [
				"Switching tools costs time too. If LLM Pulse already covers the engines and reports you need and its pricing fits your budget, you do not have to move. The alternatives above matter most when self-hosting, transparent metrics, lower price, or multi-client white-label use is what you need and your current setup does not provide it.",
			],
		},
	},
};

export function getAlternativesGuide(c: Competitor): AlternativesGuide | undefined {
	const config = GUIDES[c.slug];
	if (!config) return undefined;
	const { slugs, title, description, ...copy } = config;
	const tools = slugs.map(getCompetitorBySlug).filter((t): t is Competitor => Boolean(t));
	const count = tools.length + 1;
	return { ...copy, tools, title: title(count), description: description(count) };
}
