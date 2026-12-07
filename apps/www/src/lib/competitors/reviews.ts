import type { CompetitorReview } from "./profiles";

const VERIFIED = "2026-12-07";

export const competitorReviews: Record<string, CompetitorReview> = {
	profound: {
		verified: VERIFIED,
		glance: {
			startingPrice: { value: "Custom quote", detail: "Enterprise only" },
			engines: { value: "Up to 10", detail: "Set by contract" },
			sampling: { value: "1× a day", detail: "Per prompt" },
			api: { value: "Enterprise", detail: "The only plan sold" },
			openSource: { value: "No", detail: "Closed and hosted" },
		},
		verdict:
			"Profound is an enterprise-only AEO suite that bundles daily answers from up to ten answer engines with prompt-volume estimates, AI crawler analytics, content agents, and ChatGPT Shopping. The catch is how you buy it. Since September 2026 there is no self-serve plan and no published price: every customer goes through sales for a custom Enterprise contract. It only makes sense for large marketing teams that will run a procurement process and actually use the agents and crawler analytics. Teams that mainly need to track AI visibility pay for a lot they won't use.",
		bestFor:
			"Large enterprises that will sign a custom contract through sales and use Profound's content agents and crawler analytics, not just tracking.",
		engines:
			"Up to ten, set by your contract: ChatGPT, Perplexity, Claude, Gemini, Google AI Mode, Google AI Overviews, DeepSeek, Qwen, Muse Spark, and Exa Search. Profound's pricing page says up to 10 engines, while its Answer Engine Insights page says up to 9.",
		collection:
			"Profound says it queries the front-end experiences people use rather than model APIs, and runs every tracked prompt once a day, in 30+ languages and 150+ regions.",
		features: [
			{
				name: "Answer Engine Insights",
				detail:
					"Visibility, share of voice, sentiment, citations and their sources, and competitor rankings, broken down by region, topic, and persona.",
			},
			{
				name: "Agent Analytics",
				detail: "Reads server and CDN logs to show AI crawler visits and AI-referred traffic across your domains.",
			},
			{
				name: "Prompt Volumes",
				detail:
					"Estimated demand for AI prompts, built from licensed opt-in consumer panels and refreshed weekly, covering ChatGPT, Gemini, Claude, and Perplexity in the US and fewer engines elsewhere.",
			},
			{
				name: "Shopping",
				detail: "Product and merchant visibility in ChatGPT Shopping.",
			},
			{
				name: "Agents and AI Marketer",
				detail:
					"Reusable content workflows and an AI Marketer that suggests opportunities for your brand. Both draw on a credit allotment.",
			},
			{
				name: "API and Integrations",
				detail:
					"REST API with Python and TypeScript SDKs, an MCP server, CSV and JSON exports, and CDN, analytics, and CMS integrations.",
			},
		],
		pros: [
			"Bundles tracking, content agents, and crawler analytics under one contract.",
			"Collects answers from the engines' web interfaces, in 30+ languages and 150+ regions.",
			"Prompt-volume estimates built from licensed consumer panels.",
		],
		cons: [
			"No self-serve plan and no published price: every customer buys a custom Enterprise contract through sales.",
			"Two meters to manage: prompts set by contract, and credits for AI work that can run into overage.",
			"Each prompt runs once a day, so day-to-day noise in AI answers isn't averaged out.",
			"Closed source, so you can't check how scores are calculated.",
		],
		pickIf: [
			"You are an enterprise team that buys through procurement and wants one vendor for tracking, crawler analytics, and content production.",
			"You need ChatGPT Shopping tracking or panel-based prompt volumes.",
		],
		lookElsewhereIf: [
			"You want to see a price and start without a sales call.",
			"You track a few dozen prompts and don't need content agents or crawler analytics.",
			"You want more than one sample a day per prompt, or to own and audit the data.",
		],
		migration: [
			"Export what you can first. Enterprise includes CSV and JSON exports and an API, so pull your prompts, topics, and answer history before the contract ends.",
			"Paste your prompt list into Elmo's bulk prompt box, or let the Prompt Wizard generate a starting set from your site, then add the competitors you tracked in Profound.",
			"Run both tools side by side for a couple of weeks. The methods differ (Elmo samples up to four times a day from the $99/mo Basic plan), so compare trends rather than expecting identical numbers.",
			"Keep your exported history as a baseline. It won't import into Elmo's charts, but Elmo's API and database make it easy to join for your own reporting.",
		],
		elmoComparison: [
			{ label: "Getting Started", competitor: "A sales call", elmo: "Self-serve signup from $29/mo" },
			{
				label: "Published Pricing",
				competitor: "None; Enterprise is custom-quoted",
				elmo: "Every plan, on the pricing page",
			},
			{ label: "Sampling", competitor: "Once a day", elmo: "Up to 4× a day from the $99/mo Basic plan" },
			{ label: "API and MCP", competitor: "Included in Enterprise", elmo: "Every plan" },
			{ label: "Content Agents and Crawler Analytics", competitor: "Included", elmo: "Not offered" },
			{ label: "Open Source", competitor: "No", elmo: "Yes, MIT-licensed and free to self-host" },
		],
		reviewFaqs: [
			{
				question: "Is Profound worth it?",
				answer:
					"Only if you are an enterprise team that will use its crawler analytics, prompt volumes, and content agents enough to justify a custom contract. If you mainly need to know how often AI engines mention and cite you, you will pay for a lot you don't use, and a self-serve tracker will cost far less.",
			},
			{
				question: "Which AI engines does Profound track?",
				answer:
					"Up to ten, set by your contract: ChatGPT, Perplexity, Claude, Gemini, Google AI Mode, Google AI Overviews, DeepSeek, Qwen, Muse Spark, and Exa Search.",
			},
			{
				question: "Is Profound open source?",
				answer:
					"No. Profound is a closed, hosted product. Elmo is an open-source alternative you can self-host for free or run on Elmo Cloud from $29/mo.",
			},
		],
		pricingFaqs: [
			{
				question: "How much does Profound cost?",
				answer:
					"Profound doesn't publish a price. It sells one plan, Enterprise, quoted by its sales team based on your prompts, engines, regions, and AI Marketer credits.",
			},
			{
				question: "Does Profound still have Starter and Growth plans?",
				answer:
					"No. Profound retired its Starter and Growth plans for brands in September 2026, and they are no longer available to new customers. Every plan is now a custom Enterprise contract.",
			},
			{
				question: "Does Profound have a free plan?",
				answer: "No. Its pricing page lists only the custom Enterprise plan, with no free tier or self-serve trial.",
			},
			{
				question: "Is there a cheaper alternative to Profound?",
				answer:
					"Yes. Elmo Cloud starts at $29/mo with public, self-serve pricing, and its $99/mo Basic plan runs 50 prompts on four platforms up to four times a day. Self-hosting Elmo is free.",
			},
		],
	},
	"peec-ai": {
		verified: VERIFIED,
		glance: {
			startingPrice: { value: "$95/mo", detail: "15% off annually" },
			engines: { value: "3 per plan", detail: "$30 to $140/mo per extra model" },
			sampling: { value: "1× a day", detail: "Per prompt" },
			api: { value: "From $245/mo", detail: "Pro and up" },
			openSource: { value: "No", detail: "Closed and hosted" },
		},
		verdict:
			"Peec AI is a hosted, self-serve AI search tracker for marketing teams and agencies. It collects answers from the engines' web interfaces once a day, reports visibility, position, sentiment, and sources, and includes CSV export and an MCP server on every plan. Its limits are in the packaging: each plan runs three models at a time and more cost extra, API-collected models such as Claude and Grok are Enterprise-only, and every prompt runs once a day. It fits teams that only need three engines and one sample per prompt per day.",
		bestFor:
			"Teams that need only three AI engines, are fine with one sample per prompt per day, and don't need Claude or Grok.",
		engines:
			"Pick three on Starter, Pro, and Advanced from ChatGPT, Perplexity, Google AI Mode, Google AI Overviews, Gemini, Bing AI Mode, Meta AI, Naver AI Briefing, and ERNIE, and pay per extra model. Enterprise adds API-collected models including Claude, Grok, DeepSeek, Qwen, and Mistral.",
		collection:
			"Peec collects answers from the engines' web interfaces with browser automation, using ChatGPT as a logged-out user sees it, and runs each prompt once a day.",
		features: [
			{
				name: "Visibility Overview",
				detail: "Visibility, position, sentiment, and share of voice, tracked daily against your competitors.",
			},
			{
				name: "Sources",
				detail:
					"Cited domains and URLs, query fan-outs, citation share, and a classification of each source as competitor, editorial, reference, or user-generated.",
			},
			{
				name: "Brand Perception",
				detail: "Attribute scoring, recurring objections from Pro up, and fact-checking against facts you set.",
			},
			{
				name: "Actions",
				detail: "Gap analysis, ranked owned and earned actions, and agent actions built from your data.",
			},
			{ name: "Prompt Volume", detail: "A relative 1 to 5 demand score for each prompt." },
			{
				name: "Agent Analytics",
				detail: "A crawlability audit, AI referral tracking, and crawler insights from CDN and log integrations.",
			},
			{
				name: "Integrations",
				detail: "CSV export and MCP on every plan, an API from Pro up, and a Looker Studio connector from Advanced.",
			},
		],
		pros: [
			"Collects answers from the engines' web interfaces.",
			"Public self-serve pricing, with unlimited users on every plan.",
			"CSV export and an MCP server on every plan.",
		],
		cons: [
			"Three active models per plan; each extra model costs $30 to $140 a month depending on plan.",
			"Claude, Grok, and other API-collected models are Enterprise-only.",
			"Each prompt runs once a day.",
			"No API on the $95/mo Starter plan.",
			"Closed source and hosted only.",
		],
		pickIf: [
			"You want a hosted tool your marketing team can use without setup.",
			"You are an agency that wants credit-based plans and free pitch projects for prospects.",
			"Three engines per brand are enough for you.",
		],
		lookElsewhereIf: [
			"You need more than three engines without paying per model.",
			"You want several samples a day to smooth out noisy AI answers.",
			"You want to self-host or audit how the numbers are produced.",
		],
		migration: [
			"Export your data from Peec: every plan includes CSV exports, and on Pro and above you can pull prompts, chats, and sources through the API.",
			"Paste your prompt list into Elmo's bulk prompt box and add the same competitors, so your share of voice is measured against the same field.",
			"Pick your platforms. Elmo's paid plans from Basic up let each brand track four platforms of your choice without per-model add-ons.",
			"Run both for a couple of weeks and compare trends, not single days. Elmo samples up to four times a day on Basic and above, so its numbers move more smoothly than a once-a-day series.",
		],
		elmoComparison: [
			{ label: "Entry Price", competitor: "$95/mo", elmo: "$29/mo, or free to self-host" },
			{
				label: "Around $100/mo",
				competitor: "Starter: 50 prompts, 3 models, once a day",
				elmo: "Basic ($99): 50 prompts, 4 platforms, up to 4× a day",
			},
			{ label: "Extra Engines", competitor: "$30 to $140/mo per model", elmo: "No per-model fees" },
			{ label: "API", competitor: "From Pro ($245/mo)", elmo: "Every plan" },
			{ label: "Cost per AI Answer", competitor: "About $0.021 on Starter", elmo: "About $0.004 on Basic" },
			{ label: "Open Source", competitor: "No", elmo: "Yes, MIT-licensed" },
		],
		reviewFaqs: [
			{
				question: "Is Peec AI good?",
				answer:
					"It covers the basics of hosted AI search tracking with data from the engines' web interfaces. The trade-offs are three active models per plan, once-a-day sampling, extra cost for each added engine, and no Claude or Grok outside Enterprise.",
			},
			{
				question: "Which AI engines does Peec AI track?",
				answer:
					"On self-serve plans you choose three from ChatGPT, Perplexity, Google AI Mode, Google AI Overviews, Gemini, Bing AI Mode, Meta AI, Naver AI Briefing, and ERNIE, and can buy more. Enterprise adds API-collected models such as Claude, Grok, and DeepSeek.",
			},
			{
				question: "Is Peec AI open source?",
				answer:
					"No. Peec AI is a closed, hosted product based in Berlin. Elmo is an open-source alternative you can self-host for free or run on Elmo Cloud from $29/mo.",
			},
		],
		pricingFaqs: [
			{
				question: "How much does Peec AI cost?",
				answer:
					"Peec AI's self-serve plans are Starter at $95/mo, Pro at $245/mo, and Advanced at $495/mo, with 15% off for annual billing. Enterprise is custom and billed annually.",
			},
			{
				question: "Does Peec AI have a free plan?",
				answer:
					"No. There is no free tier for brands. Agencies on Peec's agency plans get free pitch projects to audit prospects before they sign.",
			},
			{
				question: "Is there a cheaper alternative to Peec AI?",
				answer:
					"Yes. Elmo Cloud starts at $29/mo, and its $99/mo Basic plan covers 50 prompts on four platforms up to four times a day, with no per-model add-ons. Self-hosting Elmo is free.",
			},
		],
	},
	"otterly-ai": {
		verified: VERIFIED,
		glance: {
			startingPrice: { value: "€29/mo", detail: "2,000 credits, about 16 prompts" },
			engines: { value: "4 per plan", detail: "Chosen from 11" },
			sampling: { value: "1× a day", detail: "Weekly option on Premium" },
			api: { value: "From €189/mo", detail: "API and MCP" },
			openSource: { value: "No", detail: "Closed and hosted" },
		},
		verdict:
			"OtterlyAI is a low-cost AI search monitoring tool. Its €29/mo entry plan gets you started, it checks the engines you pick every day, and it adds practical extras like a GEO audit, prompt research, and Looker Studio reporting. The catch is the credit model: one credit is one prompt checked once on one engine, so the entry plan's 2,000 credits cover about 16 prompts on four engines, adding engines shrinks that further, and API and MCP access start on the €189/mo Standard plan. It fits solo marketers who need only a handful of prompts on a few engines; costs climb quickly once you want more.",
		bestFor: "Solo marketers tracking about 16 prompts or fewer on four engines.",
		engines:
			"Any of ChatGPT, Google AI Overviews, Google AI Mode, Gemini, Perplexity, Bing AI Mode, Claude, Grok, DeepSeek, Meta AI, and Naver. Every engine draws on the same credits, plans are sized for four, and Bing AI Mode replaced Microsoft Copilot on December 1, 2026.",
		collection:
			"OtterlyAI sends prompts through each AI search's website, except Claude, Grok, and DeepSeek, which it queries through their APIs; Claude uses Haiku with web search. Prompts are tracked daily, or weekly on Premium.",
		features: [
			{
				name: "Brand Visibility and Share of Voice",
				detail: "A Brand Visibility Index, share of voice, sentiment, and competitor comparison across your prompts.",
			},
			{
				name: "Brand Profiling",
				detail: "How AI engines describe your brand, alongside per-prompt mentions and citations.",
			},
			{ name: "Citation Tracking", detail: "Which domains and URLs AI answers cite, and how often." },
			{
				name: "GEO Audit",
				detail: "Crawlability and content checks for how ready your pages are for AI search.",
			},
			{
				name: "Prompt Research and Query Fan-Out",
				detail: "Tools for finding prompts to track and the searches behind an answer.",
			},
			{
				name: "Agent Analytics",
				detail: "AI crawler and agent traffic, on Standard and above.",
			},
			{
				name: "Integrations",
				detail: "Report exports on every plan; Looker Studio, API, and MCP from Standard.",
			},
		],
		pros: [
			"A €29/mo entry plan.",
			"Every plan can track any engine, switched per workspace at any time.",
			"Unlimited brands, competitors, team members, countries, and languages.",
		],
		cons: [
			"Lite's 2,000 credits cover about 16 daily prompts on four engines, and Lite can't buy more credits.",
			"Every engine past four uses the same credits, and each Claude answer costs three.",
			"Claude, Grok, and DeepSeek data comes from API models, unlike the engines it collects from their websites.",
			"API and MCP access start at €189/mo.",
			"No SOC 2 report yet; OtterlyAI lists it as on the roadmap without a date.",
			"Closed source and hosted only.",
		],
		pickIf: [
			"You want to start monitoring for under €30 a month.",
			"Four engines cover where your buyers search.",
			"You'd use the GEO audit and prompt research tools alongside tracking.",
		],
		lookElsewhereIf: [
			"You need many engines at once without the credits running out.",
			"You need more than about 16 prompts but not the €189/mo Standard plan.",
			"You need SOC 2, or want to self-host and own the data.",
		],
		migration: [
			"Export your prompts and reports from OtterlyAI, or pull them through the API if you are on Standard or Premium.",
			"Paste the prompt list into Elmo's bulk prompt box, add your competitors, and choose the four platforms you want per brand.",
			"Run both tools for a couple of weeks and compare trends. Elmo samples up to four times a day from the $99/mo Basic plan, so expect smoother day-to-day numbers.",
		],
		elmoComparison: [
			{ label: "Entry Price", competitor: "€29/mo for about 16 prompts", elmo: "$29/mo for 50 prompts on ChatGPT" },
			{
				label: "Around $100 to $200/mo",
				competitor: "Standard (€189): about 120 prompts on 4 engines",
				elmo: "Basic ($99): 50 prompts, 4 platforms, up to 4× a day",
			},
			{
				label: "Adding Engines",
				competitor: "Uses up the same credits",
				elmo: "4 platforms per brand, no per-engine fees",
			},
			{ label: "API and MCP", competitor: "From Standard (€189/mo)", elmo: "Every plan" },
			{ label: "Open Source", competitor: "No", elmo: "Yes, MIT-licensed" },
		],
		reviewFaqs: [
			{
				question: "Is OtterlyAI any good?",
				answer:
					"It is an inexpensive way to start monitoring a small set of prompts. The limits show quickly: about 16 prompts on four engines on Lite, credits that stretch thinner with every engine you add, and API access from €189/mo.",
			},
			{
				question: "Which AI engines does OtterlyAI track?",
				answer:
					"ChatGPT, Google AI Overviews, Google AI Mode, Gemini, Perplexity, Bing AI Mode, Claude, Grok, DeepSeek, Meta AI, and Naver. Every plan can track any of them, paid for in credits, and plans are sized for four engines at a time.",
			},
			{
				question: "Is OtterlyAI open source?",
				answer:
					"No. OtterlyAI is a closed, hosted product from Austria. Elmo is an open-source alternative you can self-host for free or run on Elmo Cloud from $29/mo.",
			},
		],
		pricingFaqs: [
			{
				question: "How much does OtterlyAI cost?",
				answer:
					"OtterlyAI's plans are Lite at €29/mo for 2,000 credits, Standard at €189/mo for 15,000, and Premium at €489/mo for 50,000, with 15% off billed annually. One credit is one prompt checked once on one engine. Enterprise is custom from 1,000 prompts.",
			},
			{
				question: "Does OtterlyAI have a free plan?",
				answer: "No. OtterlyAI offers a free trial for new users, but no free tier.",
			},
			{
				question: "Is there a cheaper alternative to OtterlyAI?",
				answer:
					"Elmo starts at $29/mo with 50 prompts on ChatGPT, and its $99/mo Basic plan covers four platforms of your choice with no per-engine fees. Self-hosting Elmo is free.",
			},
		],
	},
};
