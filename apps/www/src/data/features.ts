import { PLANS, type PlanKey } from "@workspace/config/plans";
import type { PEOPLE } from "@/components/home/reviews";
import type { FeatureKey } from "@/lib/competitors";
import type { FaqItem } from "@/lib/faqs";

/** Which product visual sits beside a feature; mapped to a component in components/features.tsx. */
export type FeatureGraphicKey =
	| "overview"
	| "visibility"
	| "share-of-voice"
	| "sentiment"
	| "citations"
	| "query-fan-out"
	| "prompts"
	| "responses"
	| "opportunities"
	| "trend"
	| "api"
	| "engines";

export interface FeatureLink {
	title: string;
	href: string;
	/** Shown above the title, e.g. "Docs" or "Blog". */
	kind: "Docs" | "Blog" | "Glossary" | "Guide" | "Tool directory";
}

export interface ProductFeature {
	slug: string;
	/** YYYY-MM-DD of the last substantive edit; the page\'s sitemap lastmod and dateModified. */
	updated: string;
	/** Short name for cards, breadcrumbs, and related-feature links. */
	name: string;
	/** H1. Written in the phrasing people search with. */
	title: string;
	metaTitle: string;
	metaDescription: string;
	/** Hero paragraph: a self-contained answer to "what does this do". */
	lede: string;
	/** One or two sentences for the index card. */
	summary: string;
	graphic: FeatureGraphicKey;
	/** A second visual shown beside "What you can do". */
	secondaryGraphic?: FeatureGraphicKey;
	/** "What you can do": three numbered steps. */
	steps: { name: string; text: string }[];
	/** "Data you can act on": the measures the feature reports. */
	metrics: { term: string; definition: string }[];
	useCases: string[];
	why: { name: string; text: string }[];
	/** The docs page that documents the feature in the product. */
	docs: { title: string; href: string };
	guides: FeatureLink[];
	/** Matching tool-directory slices; only the ones with an indexed page are linked. */
	directoryFeatures?: FeatureKey[];
	related: string[];
	faqs: FaqItem[];
	/** The customer quote in the proof strip under the hero. */
	quote: keyof typeof PEOPLE;
	/** The cheapest plan that includes the feature; drives the plan line and the product schema. */
	plan?: PlanKey;
	/** Explained sections with their own visual, shown in place of the "Data you can act on" list. */
	sections?: { heading: string; text: string; graphic: FeatureGraphicKey; link?: { text: string; href: string } }[];
	/** Heading above the explained sections. */
	sectionsHeading?: string;
	/** One line under the explained sections. */
	sectionsFootnote?: string;
	/** What the "Sees the real …" row of the by-hand comparison names. */
	appName?: string;
	/** A plan table for the feature, shown in place of the one-line plan summary. */
	planTable?: { heading: string; columns: string[]; rows: string[][] };
	/** Link text for a matching tool-directory slice; "{count}" becomes how many tools it lists. */
	directoryTitles?: Partial<Record<FeatureKey, string>>;
	/** Shown after "All features" in the hero breadcrumb. */
	parent?: { slug: string; name: string };
	/** Links the provider status page next to the docs link. */
	statusLink?: boolean;
	/** The closing band's line, when the page has its own. */
	closing?: string;
	/** Short prose sections, such as how Elmo reads an engine or a definition buyers ask about first. */
	notes?: {
		heading: string;
		paragraphs?: string[];
		list?: string[];
		points?: { name: string; text: string }[];
	}[];
	/** A worked example with made-up numbers, shown as labeled rows. */
	example?: { heading: string; intro: string; rows: { label: string; value: string }[]; result: string };
	/** "What to do with what you see": one row per outcome. */
	outcomes?: { see: string; means: string; next: string }[];
}

export const productFeatures: ProductFeature[] = [
	{
		slug: "ai-visibility-tracking",
		updated: "2026-12-18",
		name: "AI visibility tracking",
		title: "AI visibility tracking and brand monitoring",
		metaTitle: "AI Brand Monitoring & AI Visibility Tracking · Elmo",
		metaDescription:
			"Monitor how often ChatGPT, Google AI Overviews, Gemini, and other AI engines mention your brand, per prompt and per engine, against competitors. From $29/mo.",
		lede: "Elmo runs the questions your buyers ask through every AI engine you track, on a schedule, and measures how often the answers mention your brand. See your visibility per prompt and per model, and watch how it moves over weeks and months against your competitors.",
		summary:
			"How often AI answers mention your brand, per prompt and per model, with trends over time against every competitor.",
		graphic: "visibility",
		secondaryGraphic: "trend",
		steps: [
			{
				name: "Track the prompts that matter",
				text: "Add the questions your buyers ask AI, or let Elmo suggest them from your website. Each prompt runs against every engine you track, on a schedule.",
			},
			{
				name: "See where you show up",
				text: "Filter by AI model, tags, and time range to see your visibility score for every prompt, with trend lines comparing your brand against competitors.",
			},
			{
				name: "Watch the trend",
				text: "Look back a week, a month, a year, or over all time to spot the impact of content changes and market shifts.",
			},
		],
		metrics: [
			{
				term: "Sentiment",
				definition: "How favorably AI talks about your brand when it mentions you, from 0 to 100. 50 is neutral.",
			},
			{
				term: "Position",
				definition:
					"Where your brand comes among the tracked companies an answer names, on average. 1 means named first.",
			},
		],
		useCases: [
			"Get a baseline of how visible your brand is in AI answers before you change anything.",
			"Find the prompts and engines where competitors appear and you don't, then focus content work there.",
			"Show whether visibility is improving month over month, on numbers you can trace back to individual answers.",
		],
		why: [
			{
				name: "The real apps, not just APIs",
				text: "ChatGPT, Google AI Overviews, AI Mode, Gemini, and Bing AI Mode are scraped from the interfaces your customers use, with direct APIs for everything else.",
			},
			{
				name: "Open methodology",
				text: "How a mention is counted is documented, and the code is open source, so every number can be checked rather than taken on trust.",
			},
			{
				name: "Every answer behind the number",
				text: "Click through from any score to the exact responses it was built from.",
			},
		],
		docs: { title: "Visibility tracking docs", href: "/docs/user-guide/visibility" },
		guides: [
			{ kind: "Blog", title: "What metrics matter for AI search visibility?", href: "/blog/iab-ai-visibility-metrics" },
			{
				kind: "Blog",
				title: "Why do two AI visibility tools give your brand different scores?",
				href: "/blog/why-ai-visibility-scores-differ",
			},
			{ kind: "Blog", title: "How often should you run AEO prompt tracking?", href: "/blog/ai-prompt-tracking" },
			{ kind: "Blog", title: "Best AI brand monitoring tools", href: "/blog/best-ai-brand-monitoring-tools" },
			{ kind: "Glossary", title: "Visibility score", href: "/glossary/visibility-score" },
			{ kind: "Docs", title: "Elmo documentation", href: "/docs" },
		],
		directoryFeatures: ["visibilityScore", "multiLlmTracking"],
		related: ["share-of-voice", "multi-engine-tracking", "prompt-tracking"],
		faqs: [
			{
				question: "How does Elmo measure AI visibility?",
				answer:
					"Elmo runs each of your prompts against the AI engines you track and records every answer. Your visibility is the share of those answers that mention your brand, counting each prompt's latest answers, so the overview's cards, chart, and table always agree.",
			},
			{
				question: "How does Elmo decide whether an answer mentions my brand?",
				answer:
					"Elmo finds every place an answer uses your brand's name, an alias, or one of its domains, then has a language model built for judging text confirm the answer is really about your brand. A name that means something else, or a different company with the same name, isn't counted.",
			},
			{
				question: "Why does my visibility change from day to day?",
				answer:
					"AI answers vary from run to run, even for the same prompt. Running the same prompts repeatedly turns noisy one-off answers into a trend, which is why Elmo tracks on a schedule rather than checking once.",
			},
			{
				question: "How often does Elmo check my prompts?",
				answer:
					"On Elmo Cloud, prompts run once or up to four times a day depending on the plan. On a self-hosted instance you set the cadence yourself.",
			},
			{
				question: "What is AI visibility tracking?",
				answer:
					"It is measuring how often AI engines such as ChatGPT, Gemini, and Google's AI Overviews mention your brand when people ask the questions your buyers ask, and how that changes over time.",
			},
			{
				question: "What is the difference between AI visibility tracking and AI brand monitoring?",
				answer:
					"Visibility tracking counts how often you are mentioned. Brand monitoring also reads what is said: the tone, the competitors named next to you, and the sources behind the answer. Elmo does both from the same stored answers.",
			},
			{
				question: "How do I track my brand's visibility in ChatGPT?",
				answer:
					"Add the questions your buyers ask as prompts and pick ChatGPT as an engine. Elmo runs them on a schedule and reports how often you are mentioned. See the ChatGPT visibility tracker and our guide on how to track your brand in ChatGPT.",
				links: [
					{ text: "ChatGPT visibility tracker", href: "/features/chatgpt-visibility-tracker" },
					{ text: "how to track your brand in ChatGPT", href: "/blog/how-to-track-brand-visibility-in-chatgpt" },
				],
			},
			{
				question: "What are the best AI visibility tracking tools?",
				answer:
					"We compare them, with prices and engines, in the best AI visibility tools and in our directory of AI visibility tools.",
				links: [
					{ text: "the best AI visibility tools", href: "/blog/best-ai-visibility-tools" },
					{ text: "directory of AI visibility tools", href: "/ai-visibility-tools" },
				],
			},
			{
				question: "Is AI visibility the same as an SEO ranking?",
				answer:
					"No. A Google ranking is a fixed place in a list of links. AI visibility is the share of AI answers that mention you. A page can rank well in Google and still be left out of AI answers.",
			},
			{
				question: "Can agencies monitor several brands?",
				answer:
					"Yes. The Pro plan covers 2 brands and the Business plan 5. A white-label option is available on request.",
			},
		],
		quote: "borys",
		sections: [
			{
				heading: "Your AI Visibility Score",
				text: "The share of AI answers to your prompts that mention your brand. 50 prompts on 4 engines, once a day, is 200 answers a day. If 72 of them name your brand, your visibility is 36%.",
				graphic: "overview",
			},
			{
				heading: "Visibility for Every Prompt",
				text: "Each prompt has its own score and trend, so you can see which questions you win and which you lose.",
				graphic: "visibility",
			},
			{
				heading: "Visibility by AI Engine",
				text: "You and every tracked competitor, side by side for ChatGPT, Google AI Overviews, AI Mode, Gemini, and the other engines you track.",
				graphic: "engines",
			},
			{
				heading: "You Against Your Competitors",
				text: "Your share of all mentions of you and the competitors you track, and where you come in the answers that name several brands.",
				graphic: "share-of-voice",
			},
		],
		notes: [
			{
				heading: "AI Brand Monitoring: What AI Says When Buyers Ask",
				paragraphs: [
					"Buyers now ask ChatGPT and Google's AI which product to pick. Elmo monitors what those answers say about your brand: how often you are mentioned, in what tone, next to which competitors, and based on which sources. Open any answer to read exactly what was said.",
				],
				list: [
					"Catch a wrong or outdated statement about your product, and find the source page it came from.",
					"Compare how AI describes you and your top three competitors before a launch or a pricing change.",
					"Give leadership one monthly number for AI visibility, with the answers behind it.",
				],
			},
			{
				heading: "How This Differs From Social Listening",
				paragraphs: [
					"Social listening tools read posts, news, and reviews written by people. AI brand monitoring reads the answers AI engines give when someone asks about your category. The two meet in one place: AI answers are built from sources, and Elmo shows you which ones.",
				],
			},
		],

		outcomes: [
			{
				see: "Low visibility on every engine",
				means: "You are missing from the sources AI uses",
				next: "Open citation tracking and see which pages AI cites for your prompts",
			},
			{
				see: "Low on one engine only",
				means: "That engine uses different sources",
				next: "Compare what it cites with the other engines",
			},
			{
				see: "High visibility, low position",
				means: "You are named, but late",
				next: "See who is named first, and for which prompts",
			},
		],
	},
	{
		slug: "share-of-voice",
		updated: "2026-10-27",
		name: "Share of voice",
		title: "AI share of voice and competitor tracking",
		metaTitle: "AI Share of Voice & Competitor Analysis for AI Search · Elmo",
		metaDescription:
			"See how often AI engines mention you versus your competitors. Elmo ranks every tracked company by share of voice, per model and over time.",
		lede: "Share of voice is your brand's share of every mention of you and your tracked competitors in AI answers. Elmo ranks every company on a live leaderboard, charts your top competitors over time, and compares you with each of them on every AI engine you track.",
		summary: "Your share of AI mentions against every tracked competitor, on a leaderboard, per model, and over time.",
		graphic: "share-of-voice",
		steps: [
			{
				name: "Add your competitors",
				text: "Elmo suggests competitors from your website when you set up a brand. Add or edit them, with their own domains and aliases, any time.",
			},
			{
				name: "See who AI names most",
				text: "The leaderboard ranks your brand against every competitor by mentions, prompts, and share, for any model, tag, or time range.",
			},
			{
				name: "Track the race over time",
				text: "Share of voice trends chart you against your top competitors, so you can see who is gaining ground and when it started.",
			},
		],
		metrics: [
			{
				term: "Share of voice",
				definition: "Your brand's share of every mention of you and your tracked competitors.",
			},
			{
				term: "Mentions",
				definition: "How many AI answers named each company in the selected period.",
			},
			{
				term: "Prompts",
				definition: "How many distinct prompts each company appeared in.",
			},
			{
				term: "Share of voice trends",
				definition: "You and your top competitors over time, ending on today's figure.",
			},
			{
				term: "Competitors by model",
				definition: "Visibility, share of voice, sentiment, and position for every tracked company on each AI engine.",
			},
		],
		useCases: [
			"Find out which competitor AI recommends most in your category, and on which engines.",
			"Spot a competitor gaining share early, before it shows up in pipeline.",
			"Benchmark against the brands you lose deals to, not a generic industry average.",
		],
		why: [
			{
				name: "Competitors judged like you",
				text: "Competitor mentions go through the same name, alias, and domain matching and the same judging as yours, so the comparison is fair.",
			},
			{
				name: "Edits apply to the past",
				text: "Add a competitor or change its aliases and Elmo re-judges recent responses for that company in the background, so history stays comparable.",
			},
			{
				name: "Every engine separately",
				text: "Share of voice in ChatGPT and in Google AI Overviews can tell very different stories. Elmo shows both.",
			},
		],
		docs: { title: "Competitor settings docs", href: "/docs/user-guide/settings" },
		guides: [
			{
				kind: "Blog",
				title: "AI share of voice: measuring brand presence in AI search",
				href: "/blog/ai-share-of-voice",
			},
			{ kind: "Blog", title: "Competitor analysis for AI search", href: "/blog/ai-competitor-analysis" },
			{
				kind: "Blog",
				title: "Do AI engines favor big brands over smaller ones?",
				href: "/blog/do-ai-engines-favor-big-brands",
			},
			{ kind: "Glossary", title: "Share of voice", href: "/glossary/share-of-voice" },
		],
		directoryFeatures: ["competitorBenchmarking"],
		related: ["ai-visibility-tracking", "citation-tracking", "sentiment-analysis"],
		faqs: [
			{
				question: "What is AI share of voice?",
				answer:
					"AI share of voice is your brand's share of all the mentions of you and your tracked competitors in AI answers. If AI answers mention your brand 30 times and your competitors 70 times in total, your share of voice is 30%.",
			},
			{
				question: "How is share of voice different from visibility?",
				answer:
					"Visibility is the share of answers that mention you at all. Share of voice compares you with your competitors: it can fall even while your visibility holds steady, if competitors are mentioned more often.",
			},
			{
				question: "How many competitors can I track?",
				answer:
					"Up to 500 per brand. Because a raw share depends on how many competitors you track, Elmo grades your share of voice by your rank among them rather than by the percentage alone.",
			},
		],
		quote: "nolan",
	},
	{
		slug: "sentiment-analysis",
		updated: "2026-12-18",
		name: "Sentiment analysis",
		title: "AI brand sentiment tracking",
		metaTitle: "AI Brand Sentiment Tracking for ChatGPT & AI Search · Elmo",
		metaDescription:
			"See how ChatGPT and other AI engines describe your brand. Elmo scores every answer that names you, next to each competitor, and shows the passages behind the score.",
		lede: "Being mentioned is half the story; how AI describes you is the other half. Elmo reads every answer that names your brand for praise or criticism, scores it from 0 to 100 beside each competitor and per model, and shows you the exact passages behind the score.",
		summary:
			"Every answer that names you, read for praise or criticism and scored 0 to 100, with the passages behind it.",
		graphic: "sentiment",
		secondaryGraphic: "responses",
		steps: [
			{
				name: "Catch every real mention",
				text: "Elmo matches your brand's name, aliases, and domains, then confirms each answer is really about your brand, not a word that means something else.",
			},
			{
				name: "See how AI describes you",
				text: "Each answer that names you is classed as positive, neutral, mixed, or negative, and scored beside your competitors and per AI engine.",
			},
			{
				name: "Read the passages",
				text: "Open the clearest praise and criticism, linked to the prompt they came from, or filter every response down to just the negative ones.",
			},
		],
		metrics: [
			{
				term: "Sentiment score",
				definition:
					"0 to 100. Positive answers count 100, neutral and mixed 50, negative 0. Above 50, praise outweighs criticism.",
			},
			{
				term: "Sentiment split",
				definition: "How the answers that mention you divide into positive, neutral, mixed, and negative.",
			},
			{
				term: "Sentiment trends",
				definition: "Your score over time beside your top competitors'.",
			},
			{
				term: "Sentiment by model",
				definition: "The score for you and each tracked competitor, per AI engine.",
			},
			{
				term: "What AI says about you",
				definition: "The passages behind the clearest praise and criticism, one per prompt.",
			},
			{
				term: "Sentiment by prompt",
				definition: "Each prompt's score over the period, with links to its positive and negative answers.",
			},
		],
		useCases: [
			"Find the prompts where AI repeats an outdated complaint or a wrong fact about your product.",
			"Compare how AI describes you with how it describes competitors on the same questions.",
			"Check whether a launch, a fix, or a PR push changed how AI talks about you.",
		],
		why: [
			{
				name: "Neutral isn't negative",
				text: "Most answers state facts rather than opinions. A factual mention scores 50, so it never counts against you.",
			},
			{
				name: "Evidence, not just a number",
				text: "Click a company's badge on any response to highlight the passage its sentiment was read from.",
			},
			{
				name: "Mentions judged, not keyword-matched",
				text: "A language model built for judging text confirms each mention, so 'an apple a day' doesn't count for a brand called Apple.",
			},
		],
		docs: { title: "Sentiment docs", href: "/docs/user-guide/sentiment" },
		guides: [
			{ kind: "Blog", title: "AI sentiment analysis for brands", href: "/blog/ai-brand-sentiment" },
			{
				kind: "Blog",
				title: "Do AI search engines fact-check what they read about your brand?",
				href: "/blog/ai-search-fact-checking",
			},
			{ kind: "Blog", title: "Ghost citations: when AI cites you without naming you", href: "/blog/ghost-citations" },
			{ kind: "Glossary", title: "AI brand sentiment", href: "/glossary/ai-brand-sentiment" },
		],
		directoryFeatures: ["sentimentAnalysis", "brandMentionTracking"],
		related: ["ai-visibility-tracking", "prompt-tracking", "share-of-voice"],
		faqs: [
			{
				question: "How does Elmo score AI sentiment?",
				answer:
					"Each answer that names your brand is read for its sentiment toward you: positive, neutral, mixed, or negative. Positive answers count 100, neutral and mixed ones 50, and negative ones 0, and the score is the average. Answers that don't mention you aren't counted.",
			},
			{
				question: "What does a sentiment score of 50 mean?",
				answer:
					"50 means AI is neutral about you on balance. Above 50, praise outweighs criticism; below it, criticism outweighs praise.",
			},
			{
				question: "Does Elmo track sentiment for competitors too?",
				answer:
					"Yes. Every tracked competitor gets the same sentiment reading, so you can compare scores side by side, overall and per AI engine.",
			},
			{
				question: "What counts as a brand mention?",
				answer:
					"An answer that talks about your brand, or cites a link containing your brand's name or domain. An answer that uses the name to mean something else, refers to a different company with the same name, or says it has no information about you isn't counted.",
			},
			{
				question: "How is AI sentiment different from social media sentiment?",
				answer:
					"Social media sentiment reads what people post about you. AI sentiment reads what AI engines tell people who ask about you or your category. AI answers are built from sources, so a negative answer can usually be traced to a page you can correct or respond to.",
			},
			{
				question: "How do I improve what AI says about my brand?",
				answer:
					"Open a negative answer, read the passage behind the score, and check the pages that answer cited. Correct or update the source, whether it is your own page, a review site, or a forum thread, then watch the score for the prompts that cited it.",
			},
			{
				question: "Which AI engines does Elmo read sentiment from?",
				answer:
					"Every engine you track. Each answer that names your brand is read for sentiment, whichever engine gave it, and you can filter the score by engine.",
			},
			{
				question: "How often do sentiment scores update?",
				answer:
					"Every time your prompts run: once a day on the Starter plan and up to four times a day from the Basic plan. On a self-hosted instance you set the schedule.",
			},
		],
		quote: "viveka",
		notes: [
			{
				heading: "Why AI Says That: From a Negative Answer to Its Source",
				paragraphs: [
					"A score tells you something is wrong. The answer tells you why. Open a negative answer from the Sentiment page to read the passage the score came from, then check the pages that answer cited. A wrong price on a review site or an old complaint in a forum thread often sits behind a run of negative answers.",
				],
			},
			{
				heading: "How to Fix What AI Says About You",
				points: [
					{
						name: "1. Find the source",
						text: "Open the negative answers for a prompt and note the pages they cite.",
					},
					{
						name: "2. Correct or answer it",
						text: "Update your own page, ask the review site to fix the facts, or reply in the forum thread.",
					},
					{
						name: "3. Watch the score",
						text: "Follow the sentiment score for the prompts that cited that page over the next few weeks.",
					},
				],
			},
			{
				heading: "Prompts That Show Sentiment",
				paragraphs: [
					"Category questions show whether you are named. These show how you are described. Copy them with your own brand, use case, and competitor:",
				],
				list: [
					"What do customers think of [Brand]?",
					"What are the pros and cons of [Brand]?",
					"Is [Brand] worth it for [use case]?",
					"[Brand] vs [Competitor]: which is better?",
					"What are the complaints about [Brand]?",
				],
			},
		],
		example: {
			heading: "A Sentiment Score, Worked Out",
			intro: "Only answers that name your brand count. With example numbers for one week:",
			rows: [
				{ label: "Answers that name you", value: "20" },
				{ label: "Positive (count 100)", value: "8" },
				{ label: "Neutral or mixed (count 50)", value: "10" },
				{ label: "Negative (count 0)", value: "2" },
			],
			result: "Your sentiment score is (8 × 100 + 10 × 50 + 2 × 0) ÷ 20 = 65. Praise outweighs criticism.",
		},
		outcomes: [
			{
				see: "A score below 50",
				means: "Criticism outweighs praise in the answers that name you",
				next: "Sort answers by most negative first and read the passages behind them.",
			},
			{
				see: "Low on one engine only",
				means: "That engine draws on a source the others don't",
				next: "Filter by that engine and compare the pages its negative answers cite.",
			},
			{
				see: "A competitor scores higher on the same prompts",
				means: "AI describes them more favorably for the same question",
				next: "Read both answers side by side and see which claims and sources make the difference.",
			},
		],
	},
	{
		slug: "citation-tracking",
		updated: "2026-12-18",
		name: "Citation tracking",
		title: "AI citation tracker",
		metaTitle: "AI Citation Tracker: See the Sources AI Engines Cite · Elmo",
		metaDescription:
			"See which domains and URLs ChatGPT, Perplexity, and Google AI cite for your prompts, which of your own pages get cited, and how sources shift over time.",
		lede: "AI answers are built from sources. Elmo records every URL the engines cite for your prompts, so you can see which pages they trust in your category, which of your own pages get cited, and where competitors are cited and you aren't. A mention is your brand named in the answer; a citation is a link to a source. A page can be cited without your brand being named.",
		summary:
			"Which domains and pages AI cites for your prompts, including your own, broken down by category and tracked over time.",
		graphic: "citations",
		steps: [
			{
				name: "See what AI trusts",
				text: "Rank the domains and URLs AI engines cite most for your prompts, filtered by model, tags, and time range.",
			},
			{
				name: "Find your own pages",
				text: "See your brand's share of all citations and exactly which of your pages are cited, and for which prompts.",
			},
			{
				name: "Catch the shifts",
				text: "Track new and dropped pages and domains, and the prompts where competitors are cited but your brand isn't.",
			},
		],
		metrics: [
			{
				term: "Source categories",
				definition:
					"Citations grouped as brand, competitor, editorial, reviews, e-commerce, social, developer, PR, reference, and institutional.",
			},
			{
				term: "Page types",
				definition:
					"Whether cited pages are articles, listicles, comparisons, reviews, how-tos, docs, forums, videos, and more.",
			},
			{
				term: "Recent changes",
				definition: "New and dropped pages, and new and dropped domains.",
			},
			{
				term: "Reddit and Google Shopping",
				definition: "Which subreddits get cited, and the products Google AI Mode surfaces from Shopping.",
			},
		],
		useCases: [
			"Build an outreach list from the third-party pages AI cites in your category.",
			"See which of your own pages earn citations, and which never do.",
			"Find the prompts where a competitor's page is the source and yours isn't, then write the page that should be.",
		],
		why: [
			{
				name: "Categorized for you",
				text: "Every cited domain is sorted into a category from a maintained list, so you see the shape of your sources without tagging them by hand.",
			},
			{
				name: "Counted once per answer",
				text: "A page an answer cites twice counts once, and each prompt citing a page counts once, so popular pages don't inflate the totals.",
			},
			{
				name: "From the real interfaces",
				text: "Citations come from the scraped consumer apps where possible, which can cite differently from the same model's API.",
			},
		],
		docs: { title: "Citation analysis docs", href: "/docs/user-guide/citations" },
		guides: [
			{ kind: "Blog", title: "AI citations: what they are and how to earn them", href: "/blog/ai-citations" },
			{ kind: "Blog", title: "Where AI citations come from", href: "/blog/where-ai-citations-come-from" },
			{
				kind: "Blog",
				title: "Citation volatility: how much do the sources AI cites change?",
				href: "/blog/citation-volatility",
			},
			{
				kind: "Blog",
				title: "Do AI engines cite the same sources?",
				href: "/blog/do-ai-engines-cite-the-same-sources",
			},
			{ kind: "Blog", title: "Ghost citations: when AI cites you without naming you", href: "/blog/ghost-citations" },
		],
		directoryFeatures: ["citationAnalytics", "contentGapAnalysis"],
		related: ["query-fan-out", "aeo-recommendations", "share-of-voice"],
		faqs: [
			{
				question: "What is AI citation tracking?",
				answer:
					"AI citation tracking records the sources AI engines link to when they answer a question. It shows which websites shape the answers in your category, and whether your own pages are among them.",
			},
			{
				question: "Can I see which of my own pages AI engines cite?",
				answer:
					"Yes. Citations to your brand's domains are grouped as brand citations, and the top URLs list shows each of your cited pages and the prompts that cited them. Add extra domains, like a blog subdomain, in your brand settings.",
			},
			{
				question: "Which engines return citations?",
				answer:
					"Engines that search the web, like ChatGPT with search, Perplexity, Google AI Overviews, and AI Mode, cite their sources. A model called through an API without web search returns no citations. On Elmo Cloud, the Starter plan tracks ChatGPT, and from the Basic plan you pick any 4 engines.",
			},
			{
				question: "How do you track AI citations?",
				answer:
					"Run the questions your buyers ask through the AI engines on a schedule and record every source each answer links to. Elmo does this for every prompt and engine you track, groups the sources by domain, category, and page type, and keeps the history.",
			},
			{
				question: "How do I find out which AI answers cite my website?",
				answer:
					"Add your domains to your brand in Elmo. Citations to them are grouped as brand citations, and the top URLs list shows each of your cited pages with the prompts and answers that cited it.",
			},
			{
				question: "What is the difference between a mention and a citation?",
				answer:
					"A mention is your brand named in the text of an answer. A citation is a link to a source page. A page can be cited without your brand being named, and a brand can be named without any of its pages being cited.",
			},
			{
				question: "Do AI engines cite the same sources?",
				answer:
					"Often not. Each engine runs its own searches and favors different kinds of pages, so the sources behind ChatGPT and Google AI Overviews can differ a lot for the same prompt. Elmo lets you filter citations by engine to compare them.",
			},
			{
				question: "How often do the cited sources change?",
				answer:
					"Answers vary from run to run, and so do their sources. Elmo runs prompts once a day on the Starter plan and up to four times a day from the Basic plan, and shows new and dropped pages and domains so you can tell a trend from noise.",
			},
			{
				question: "Does Google Search Console show AI citations?",
				answer:
					"Search Console reports clicks and impressions for your own pages only. It does not show the AI answer, the other sources it cited, or your competitors.",
			},
			{
				question: "Is there an open-source AI citation tracker?",
				answer:
					"Yes. Elmo is open source under the MIT license. You can self-host it for free, with unlimited prompts, and pay only your own scraping and model providers.",
			},
		],
		quote: "sharan",
		sections: [
			{
				heading: "LLM Citation Tracking Across ChatGPT, Perplexity and Google AI",
				text: "Rank the domains and URLs AI engines cite most for your prompts, with each page's title and type, filtered by engine, tag, and time range.",
				graphic: "citations",
			},
			{
				heading: "Every Answer, With the Pages It Cited",
				text: "Open any answer to read it in full beside the sources it linked to, so a citation is never just a number.",
				graphic: "responses",
			},
			{
				heading: "The Searches Behind the Citations",
				text: "See the web searches an engine ran while answering, the words it added to your prompt, and the pages those searches returned.",
				graphic: "query-fan-out",
			},
			{
				heading: "Cited for Competitors, Not for You",
				text: "Find the prompts where a competitor's page is the source and yours isn't, then write or fix the page that should be cited.",
				graphic: "opportunities",
			},
		],
		notes: [
			{
				heading: "Set Up Citation Tracking in Six Steps",
				points: [
					{
						name: "1. Pick prompts",
						text: "Start from the questions buyers ask in your category, branded and unbranded.",
					},
					{ name: "2. Record a baseline", text: "Let a week of runs build up before you change anything." },
					{ name: "3. Find the gaps", text: "List the prompts where competitors are cited and you aren't." },
					{ name: "4. Read the fan-out searches", text: "See which searches surfaced the cited pages." },
					{
						name: "5. Fix or write the page",
						text: "Improve the page that should be cited, or get onto the pages that are.",
					},
					{
						name: "6. Check again",
						text: "Give it a few weeks, then compare your citation share with the baseline.",
					},
				],
			},
			{
				heading: "Cited Page Types and the First Fix",
				paragraphs: ["Elmo labels every cited page by type. Each type calls for a different first move:"],
				points: [
					{ name: "Listicle", text: "Ask the author to add you, with the facts they need to do it." },
					{ name: "Comparison", text: "Publish your own honest comparison page for the same pair." },
					{ name: "Review", text: "Make sure your listing is claimed, current, and has recent reviews." },
					{ name: "Forum", text: "Answer in the thread as yourself, with something useful." },
					{ name: "Article or how-to", text: "Write the page that answers the question better, on your own site." },
					{ name: "Docs", text: "Check your own docs answer the question directly and are easy to crawl." },
					{ name: "Video", text: "Cover the topic on your own channel, or reach out to the creator." },
				],
			},
		],
		example: {
			heading: "Brand Citation Share, Worked Out",
			intro: "Brand citation share is the percentage of all citations that link to your brand's domains.",
			rows: [
				{ label: "Pages AI engines cited for your prompts this week", value: "400" },
				{ label: "Pages that were yours", value: "28" },
			],
			result: "AI engines cited 400 pages for your prompts this week. 28 were yours. Your citation share is 7%.",
		},
		outcomes: [
			{
				see: "Competitors are cited and you aren't",
				means: "The pages AI trusts for that prompt don't include yours",
				next: "Open the cited pages and get onto them, or publish a page that answers the prompt better.",
			},
			{
				see: "Your page is cited, your brand isn't named",
				means: "AI uses your content without recommending you",
				next: "Say plainly on that page who you are and what you sell.",
			},
			{
				see: "One third-party domain dominates",
				means: "A single source shapes the answers in your category",
				next: "Make sure that source has your facts right, and that you are on it.",
			},
		],
	},
	{
		slug: "query-fan-out",
		updated: "2026-10-27",
		name: "Query fan-out",
		title: "Query fan-out tool",
		metaTitle: "Query Fan-Out Tool: The Searches Behind AI Answers · Elmo",
		metaDescription:
			"AI engines turn one prompt into several web searches. Elmo tracks the exact fan-out queries ChatGPT and other engines run for your prompts, and how they rewrite your wording.",
		lede: "When an AI engine with web search answers a prompt, it often runs several web searches first. Elmo records those fan-out queries for every prompt, so you can see what the engines actually search for, which searches recur across your category, and how they rewrite your wording.",
		summary: "The web searches AI engines run behind each answer, and the words they add to or drop from your prompts.",
		graphic: "query-fan-out",
		steps: [
			{
				name: "See every search",
				text: "Open any prompt to see the web searches each engine ran while answering it, and how often each one recurred.",
			},
			{
				name: "Find the recurring queries",
				text: "Top queries surface the searches that come up again and again across all your prompts.",
			},
			{
				name: "Learn how engines rewrite you",
				text: "Query words show which words from your prompt engines keep, which they drop, and which they add, like 'best', a year, or 'vs'.",
			},
		],
		metrics: [
			{ term: "Queries", definition: "The distinct web searches engines ran for your prompts." },
			{
				term: "Average fan-out",
				definition: "Average searches per run, counting runs that issued at least one web search.",
			},
			{
				term: "Search prompt runs",
				definition: "How many times your prompts ran on engines configured with web search.",
			},
			{
				term: "Runs with known and unknown queries",
				definition:
					"Search runs that exposed their queries, and those where the engine didn't search or didn't reveal what it searched.",
			},
			{
				term: "Added, preserved, and dropped words",
				definition: "How engines rewrite your prompt wording on the way to a search.",
			},
		],
		useCases: [
			"Find the search phrasing to target, based on what the engines actually search for rather than what you guess.",
			"See the qualifiers engines add, like the current year or 'vs', and cover them in your content.",
			"Check whether your pages rank for the searches behind the prompts you're losing.",
		],
		why: [
			{
				name: "Straight from the runs",
				text: "Every figure comes from the searches recorded on real prompt runs, the same way for every provider.",
			},
			{
				name: "Honest about gaps",
				text: "Some engines don't reveal their searches. Elmo counts those runs separately instead of guessing what they searched for.",
			},
			{
				name: "Only real rewrites",
				text: "A search that just repeats your prompt says nothing about how it was rewritten, so the page leaves those out.",
			},
		],
		docs: { title: "Provider docs", href: "/docs/user-guide/providers" },
		guides: [
			{
				kind: "Blog",
				title: "ChatGPT UI now cites Reddit the same amount as the OpenAI API",
				href: "/blog/chatgpt-ui-reddit-citations-api",
			},
			{
				kind: "Blog",
				title: "Does ranking in Google's top 10 get you cited by AI?",
				href: "/blog/rankings-and-ai-citations",
			},
			{ kind: "Blog", title: "Multi-turn AI search: what prompt tracking misses", href: "/blog/multi-turn-ai-search" },
		],
		directoryFeatures: ["queryFanOut"],
		related: ["citation-tracking", "prompt-tracking", "aeo-recommendations"],
		faqs: [
			{
				question: "What is query fan-out?",
				answer:
					"Query fan-out is an AI engine breaking one question into several web searches, retrieving results for each, and writing a single answer from what it found. The searches it runs decide which pages it can cite.",
			},
			{
				question: "Which AI engines show their fan-out queries?",
				answer:
					"It depends on the engine and on the provider used to reach it. Elmo shows the queries wherever they're exposed, and counts runs where an engine searched without revealing its queries separately.",
			},
			{
				question: "How do I use fan-out queries?",
				answer:
					"Treat them as the searches your content has to rank for. If an engine searches for 'best CRM for startups 2026' when answering your prompt, the pages that rank for that search are the ones it can cite.",
			},
		],
		quote: "viveka",
	},
	{
		slug: "prompt-tracking",
		updated: "2026-12-18",
		name: "Prompt tracking",
		title: "AI prompt tracking for AI search",
		metaTitle: "AI Prompt Tracking Tool for ChatGPT & AI Search · Elmo",
		metaDescription:
			"Track the prompts your buyers ask ChatGPT and other AI engines. Elmo suggests prompts from your website, tags them, and keeps every answer for you to search and inspect.",
		lede: "Prompt tracking for AI search: the questions Elmo asks ChatGPT, Google AI Overviews, and other AI engines on your behalf, on a schedule. Elmo suggests them from your website, tags each one as branded or unbranded, lets you organize them with your own tags, and keeps every answer so you can search it, filter it, and see exactly what each engine said.",
		summary:
			"Suggested from your website, tagged and organized, with every AI answer kept for you to search and inspect.",
		graphic: "prompts",
		secondaryGraphic: "responses",
		steps: [
			{
				name: "Start from your website",
				text: "Paste your site and Elmo suggests products, competitors, aliases, and tagged starter prompts. Ask for more suggestions any time; it skips what you already track.",
			},
			{
				name: "Organize with tags",
				text: "Tag prompts by topic, product, or persona, then filter every page in Elmo by tag. Prompts that name your brand are marked branded automatically.",
			},
			{
				name: "Inspect every answer",
				text: "Open any prompt to see each engine's response, the brands it named and where, the searches it ran, and the sources it cited.",
			},
		],
		metrics: [
			{
				term: "Per-prompt visibility",
				definition: "How often answers to each prompt mention your brand, and the trend.",
			},
			{
				term: "Branded and unbranded",
				definition: "Whether a prompt names your brand, set automatically and overridable with a tag.",
			},
			{
				term: "Brands mentioned",
				definition: "Each company an answer names, with its position and the answer's sentiment toward it.",
			},
			{
				term: "Responses",
				definition:
					"Every AI answer to your prompts, searchable by its text and filterable by prompt, model, and sentiment.",
			},
			{
				term: "Prompt history",
				definition:
					"Each prompt's mentions, web queries, citations, and responses over time, and when it runs next. Prompts run once a day on Starter and up to four times a day from Basic, because one answer is only a sample.",
			},
			{
				term: "Sources across prompts",
				definition: "The pages and domains cited across all your prompts, in citation tracking.",
			},
		],
		useCases: [
			"Separate branded prompts (people already asking about you) from unbranded category prompts where you have to earn the mention.",
			"Group prompts by product line or audience and compare visibility between them.",
			"Read exactly what ChatGPT said about you last Tuesday, and how that compares with today.",
		],
		why: [
			{
				name: "Prompts you can see and edit",
				text: "Every prompt is plain text you control: add them one at a time or paste several at once, and pause or remove any of them.",
			},
			{
				name: "Nothing summarized away",
				text: "Every response is stored and shown in full, so any score can be traced back to the answers behind it.",
			},
			{
				name: "Same data over API and MCP",
				text: "Create and update prompts, and read runs, from the API or an AI assistant connected over MCP.",
			},
		],
		docs: { title: "Prompt docs", href: "/docs/user-guide/prompt-wizard" },
		guides: [
			{ kind: "Blog", title: "How often should you run AEO prompt tracking?", href: "/blog/ai-prompt-tracking" },
			{ kind: "Blog", title: "Multi-turn AI search: what prompt tracking misses", href: "/blog/multi-turn-ai-search" },
			{ kind: "Glossary", title: "Prompt tracking", href: "/glossary/prompt-tracking" },
			{ kind: "Glossary", title: "Prompt volume", href: "/glossary/prompt-volume" },
		],
		directoryFeatures: ["multiLlmTracking"],
		related: ["ai-visibility-tracking", "query-fan-out", "sentiment-analysis"],
		faqs: [
			{
				question: "What is AI prompt tracking?",
				answer:
					"AI prompt tracking means asking AI engines the same set of questions on a schedule and recording how they answer: whether they mention your brand, how they describe it, and which sources they cite.",
			},
			{
				question: "Where do the prompts come from?",
				answer:
					"When you add a brand, Elmo analyzes your website and suggests starter prompts with tags. You can edit them, write your own, paste several at once, or ask for fresh suggestions later.",
			},
			{
				question: "How many prompts can I track?",
				answer:
					"Elmo Cloud plans include 50 to 350 prompts, depending on the plan. As a starting point: about 25 for one product, 50 as the usual start, 100 or more for several products. Keep a few branded prompts as a control. Self-hosted, you pay your scraping and model providers for each run instead of a plan.",
			},
			{
				question: "What's the difference between branded and unbranded prompts?",
				answer:
					"A branded prompt names your brand, like 'Is Acme good for small teams?'. An unbranded prompt is a category question, like 'best CRM for small teams', where AI chooses which brands to mention. Elmo tags each prompt automatically, and you can override it.",
			},
			{
				question: "How do I choose which prompts to track?",
				answer:
					"Track the questions a buyer asks before they pick a product. Mix five kinds: best-of ('best CRM for small teams'), comparison ('Acme vs Globex'), alternatives ('alternatives to Globex'), how-to ('how to track sales calls'), and review ('is Acme worth it'). Elmo suggests a starter set from your website.",
			},
			{
				question: "How often should prompts run?",
				answer:
					"Often enough to turn noisy single answers into a trend. AI answers vary from run to run, so a prompt checked once a week tells you little. Elmo Cloud runs prompts once a day on Starter and up to four times a day from Basic.",
			},
			{
				question: "How is prompt tracking different from keyword rank tracking?",
				answer:
					"A keyword tracker records where a page sits in a fixed list of links. Prompt tracking records whether an AI answer names your brand at all, where among the brands it names, in what tone, and which sources it cites. The answer is rewritten every time, so the result is a share of answers, not one position.",
			},
			{
				question: "Can I import my own list of prompts?",
				answer: "Yes. Paste several prompts at once in prompt settings, or create them over the API or MCP server.",
			},
			{
				question: "How does Elmo decide an answer names my brand?",
				answer:
					"Elmo finds your brand's name, aliases, and domains in each answer, then a language model built for judging text confirms the answer is really about your brand. 'Acme' in an answer about Acme Corp counts; 'acme of perfection' doesn't.",
			},
		],
		quote: "deni",
		notes: [
			{
				heading: "Which Questions to Track",
				points: [
					{ name: "Best-of", text: "'Best project management tool for agencies'" },
					{ name: "Comparison", text: "'Acme vs Globex for small teams'" },
					{ name: "Alternatives", text: "'Alternatives to Globex'" },
					{ name: "How-to", text: "'How do I track time across client projects?'" },
					{ name: "Review", text: "'Is Acme worth it for a 10-person team?'" },
				],
			},
			{
				heading: "Elmo Cloud or Self-Hosted",
				points: [
					{
						name: "Prompts",
						text: "Cloud: 50 to 350 by plan. Self-hosted: unlimited.",
					},
					{
						name: "Runs a day",
						text: "Cloud: once a day on Starter, up to four times from Basic. Self-hosted: you set it.",
					},
					{
						name: "Who pays scraping and models",
						text: "Cloud: included in the plan. Self-hosted: you pay your providers per run.",
					},
					{
						name: "Where the data lives",
						text: "Cloud: Elmo's servers. Self-hosted: your own database.",
					},
					{
						name: "Set-up time",
						text: "Cloud: minutes. Self-hosted: a few minutes with the CLI, plus your provider keys.",
					},
				],
			},
		],
		outcomes: [
			{
				see: "Missing from a prompt",
				means: "The answer names competitors and not you",
				next: "Open the answer's citations and get onto the pages it relies on.",
			},
			{
				see: "Named late",
				means: "AI knows you but prefers others",
				next: "Read what it says about the brands named first, and where that came from.",
			},
			{
				see: "Named badly",
				means: "The answer is negative or out of date",
				next: "Find the source page behind the passage and correct or answer it.",
			},
		],
	},
	{
		slug: "aeo-recommendations",
		updated: "2026-10-27",
		name: "Opportunities",
		title: "AEO opportunities: what to do next",
		metaTitle: "AEO Opportunities: What to Do Next to Get Cited by AI · Elmo",
		metaDescription:
			"Elmo turns your tracked AI visibility and citation data into concrete opportunities: content to create, pages to refresh, sites to pitch, and communities to join.",
		lede: "Elmo's Opportunities page turns your tracked answers and citations into a short list of things to do: content to create, existing pages to refresh, third-party sites to pitch, and community conversations to join. Each one explains why, and links to the prompts and cited pages behind it.",
		summary:
			"Content to create, pages to refresh, and sources to pitch, generated from your own visibility and citation data.",
		graphic: "opportunities",
		steps: [
			{
				name: "Read the summary",
				text: "A few plain bullets on where you stand: what's working, what's slipping, and where competitors lead.",
			},
			{
				name: "Pick an opportunity",
				text: "Recommendations are grouped into creation, existing content, outreach, and social, each with a plain-language reason.",
			},
			{
				name: "Check the evidence",
				text: "Every opportunity links to the prompts it's about, your pages cited for them, and the competitor pages cited instead.",
			},
		],
		metrics: [
			{
				term: "Creation",
				definition:
					"Net-new content to publish or earn, like comparisons, guides, and 'best of' angles for topics you're absent on.",
			},
			{
				term: "Existing content",
				definition: "Pages already getting cited that are slipping, or could win the mention with a refresh.",
			},
			{
				term: "Outreach",
				definition: "Placements on the third-party review sites and editorial roundups AI engines cite.",
			},
			{
				term: "Social",
				definition: "The Reddit, YouTube, and forum conversations AI engines pull from.",
			},
			{
				term: "Reality check",
				definition: "The risks and limits to keep in mind before acting.",
			},
		],
		useCases: [
			"Turn a month of tracking data into a content and outreach plan for the next sprint.",
			"Find the review sites and roundups to pitch, based on what AI actually cites for your prompts.",
			"Hand an agent or a writer a specific brief with the prompts and competitor pages attached.",
		],
		why: [
			{
				name: "Built on your data",
				text: "Opportunities come from your own per-prompt visibility, competitor standings, and citations over the last 30 days, not generic best practices.",
			},
			{
				name: "Evidence attached",
				text: "Each recommendation shows the prompts and cited pages behind it, so you can judge it before acting.",
			},
			{
				name: "Refreshed weekly",
				text: "The list is regenerated about once a week as new data comes in, and shows when it was last evaluated.",
			},
		],
		docs: { title: "Using citation data", href: "/docs/user-guide/citations" },
		guides: [
			{ kind: "Guide", title: "Off-site AEO", href: "/off-site-aeo" },
			{ kind: "Blog", title: "How long does it take to get cited by AI?", href: "/blog/how-long-to-get-cited-by-ai" },
			{
				kind: "Blog",
				title: "Do self-promotional 'best of' listicles help AI visibility?",
				href: "/blog/self-promotional-listicles-ai-visibility",
			},
			{
				kind: "Blog",
				title: "Do press releases get your brand into AI answers?",
				href: "/blog/press-releases-ai-visibility",
			},
		],
		directoryFeatures: ["actionRecommendations", "contentGapAnalysis"],
		related: ["citation-tracking", "query-fan-out", "ai-visibility-reporting"],
		faqs: [
			{
				question: "How does Elmo generate AEO recommendations?",
				answer:
					"Elmo assembles a digest of your tracked data, including visibility per platform, each prompt's standing against the leading competitor over 7 and 30 days, and the citation landscape, and asks a language model to turn it into categorized opportunities. The prompts and cited pages behind each one are attached from your data.",
			},
			{
				question: "How often are opportunities updated?",
				answer: "About once a week. The page shows when the current list was generated.",
			},
			{
				question: "Should I act on every recommendation?",
				answer:
					"No. They're generated by AI from your citation data and are a starting point. Each one shows its evidence so you can apply your own judgment first.",
			},
		],
		quote: "sharan",
	},
	{
		slug: "ai-visibility-reporting",
		updated: "2026-10-27",
		name: "Reporting",
		title: "AI visibility reporting and dashboards",
		metaTitle: "AI Visibility Reporting & Dashboards for AI Search · Elmo",
		metaDescription:
			"Report AI search performance with Elmo's overview dashboard, branded chart exports, printable share-of-voice reports, and an API for your own BI tools.",
		lede: "Elmo's overview puts visibility, share of voice, sentiment, and position on one screen, with every competitor ranked beside you. Export any chart as a branded PNG for a deck, generate printable share-of-voice reports, or pull the numbers into your own dashboards through the API.",
		summary:
			"An overview dashboard, branded chart exports, printable share-of-voice reports, and an API for your own BI.",
		graphic: "overview",
		steps: [
			{
				name: "Start from the overview",
				text: "Four headline cards, how they changed, and a comparison of you and your competitors on every AI engine.",
			},
			{
				name: "Export for your deck",
				text: "Download prompt charts as PNGs, with your deployment's branding, sized for slides and reports.",
			},
			{
				name: "Send it where you report",
				text: "Generate a printable share-of-voice report, or pull analytics into a spreadsheet or BI tool through the REST API.",
			},
		],
		metrics: [
			{ term: "Headline cards", definition: "Visibility, share of voice, sentiment, and position, with their change." },
			{
				term: "Competitors by model",
				definition: "Every tracked company on every AI engine, sortable by any model or by the overall figure.",
			},
			{ term: "Prompts tracked and evaluations", definition: "How much tracking is behind the numbers." },
			{
				term: "Share of voice reports",
				definition:
					"Printable reports with share of voice, a competitive landscape, a per-prompt breakdown, top AI search queries, and recommendations.",
			},
		],
		useCases: [
			"Answer 'why is organic traffic down?' with numbers on how AI answers mention you instead.",
			"Drop branded charts into a monthly client or leadership report.",
			"Combine AI visibility with your other marketing data in your own BI tool.",
		],
		why: [
			{
				name: "Numbers you can defend",
				text: "Every figure traces back to stored answers, and the methodology is documented in the open.",
			},
			{
				name: "Your data, your tools",
				text: "Everything on the dashboard is available through the REST API, the TypeScript and Python SDKs, and the MCP server.",
			},
			{
				name: "White-label for agencies",
				text: "The white-label deployment adds custom branding, a custom domain, and SSO for agencies serving multiple clients.",
			},
		],
		docs: { title: "Reports docs", href: "/docs/user-guide/reports" },
		guides: [
			{
				kind: "Blog",
				title: "AI visibility reporting: what to show clients when organic traffic drops",
				href: "/blog/ai-visibility-client-reporting",
			},
			{
				kind: "Blog",
				title: "Who should own AI visibility: a dedicated hire or your SEO team?",
				href: "/blog/who-should-own-ai-visibility",
			},
			{
				kind: "Blog",
				title: "Can Google Search Console measure your AI visibility?",
				href: "/blog/search-console-ai-visibility",
			},
		],
		directoryFeatures: ["dataExportApi", "whiteLabelAgency"],
		related: ["ai-visibility-tracking", "api-and-mcp", "aeo-recommendations"],
		faqs: [
			{
				question: "What's in an Elmo share-of-voice report?",
				answer:
					"Share of voice against competitors, a competitive landscape, a per-prompt breakdown, the top web searches AI engines run in your category, and recommendations, laid out to print on US Letter. Admins on self-hosted and white-label deployments can generate one for any brand from its name and website.",
			},
			{
				question: "Can I export Elmo data into my own dashboards?",
				answer:
					"Yes. The REST API returns visibility, share of voice, citations, per-model, prompt, and query fan-out metrics, and the TypeScript and Python SDKs wrap it.",
			},
			{
				question: "Can I export charts?",
				answer: "Yes. Prompt charts download as PNGs that include your deployment's branding.",
			},
		],
		quote: "deni",
	},
	{
		slug: "api-and-mcp",
		updated: "2026-10-27",
		name: "API and MCP",
		title: "AI visibility API, SDKs, and MCP server",
		metaTitle: "AI Visibility API, SDKs & MCP Server · Elmo",
		metaDescription:
			"Elmo's REST API, TypeScript and Python SDKs, and MCP server give your code and AI assistants the same AI visibility data as the dashboard, on cloud or self-hosted.",
		lede: "Everything in Elmo is available outside the dashboard. A REST API covers brands, prompts, competitors, analytics, citations, query fan-out, runs, and opportunities. Typed TypeScript and Python SDKs wrap it, and an MCP server lets Claude Code, Codex, Cursor, VS Code, or OpenCode read your data and manage prompts directly.",
		summary:
			"A REST API, TypeScript and Python SDKs, an MCP server for AI assistants, and an AEO skill for coding agents.",
		graphic: "api",
		steps: [
			{
				name: "Issue a key, or sign in",
				text: "Create an organization API key, read-only or read-write, optionally limited to some brands and given an expiry. MCP clients can also just sign in from a browser.",
			},
			{
				name: "Call it from code",
				text: "Install @elmohq/sdk or elmo-sdk and list brands, pull analytics, or create prompts in a few lines.",
			},
			{
				name: "Ask your assistant",
				text: "Connect over MCP and ask 'What are some AEO opportunities for my brand?' Add the aeo skill for a full measure, diagnose, fix workflow.",
			},
		],
		metrics: [
			{
				term: "Analytics",
				definition:
					"Visibility, share of voice, sentiment, position, citations, per-model, prompt, and query fan-out metrics.",
			},
			{ term: "Runs", definition: "Every prompt evaluation, with the full response and its mention assessments." },
			{
				term: "Prompts, competitors, and brands",
				definition: "Manage the setup behind your tracking programmatically.",
			},
			{ term: "Opportunities", definition: "The latest generated recommendations for a brand." },
			{
				term: "MCP tools",
				definition:
					"Read tools like get_analytics, get_citations, and get_query_fanout, and write tools for creating and updating prompts.",
			},
		],
		useCases: [
			"Pipe AI visibility into a warehouse or BI tool alongside SEO and revenue data.",
			"Let a coding agent audit why a prompt lost visibility and draft the fix, using your real data.",
			"Keep prompts and competitors in sync across many brands from a script.",
		],
		why: [
			{
				name: "Included on every plan",
				text: "API and MCP access come with every Elmo Cloud plan and with every self-hosted instance.",
			},
			{
				name: "Scoped access",
				text: "An MCP client is only offered the tools its key allows, and no MCP tool deletes data or changes billing.",
			},
			{
				name: "Generated from the spec",
				text: "Both SDKs are generated from the OpenAPI spec the API serves, so new endpoints reach them without anyone writing them by hand.",
			},
		],
		docs: { title: "API reference", href: "/docs/api" },
		guides: [
			{ kind: "Docs", title: "Elmo documentation", href: "/docs" },
			{ kind: "Docs", title: "MCP server", href: "/docs/api/mcp" },
			{ kind: "Docs", title: "TypeScript and Python SDKs", href: "/docs/api/sdks" },
			{ kind: "Docs", title: "The aeo skill", href: "/docs/api/skill" },
			{ kind: "Blog", title: "We audited the top AEO skills", href: "/blog/aeo-skill" },
		],
		directoryFeatures: ["dataExportApi", "mcpServer", "typescriptSdk", "pythonSdk"],
		related: ["ai-visibility-reporting", "prompt-tracking", "aeo-recommendations"],
		faqs: [
			{
				question: "Does Elmo have an API?",
				answer:
					"Yes. Elmo serves a REST API at /api/v1 on every deployment, with Bearer-token authentication and an OpenAPI spec at /api/v1/openapi.json.",
			},
			{
				question: "Which AI clients work with Elmo's MCP server?",
				answer:
					"Claude Code, Codex, Cursor, VS Code, and OpenCode have documented setup, and other clients that support remote MCP servers over HTTP work the same way. Sign in from the client, or send an API key as a bearer token.",
			},
			{
				question: "Is there an SDK?",
				answer:
					"Yes: @elmohq/sdk for TypeScript and elmo-sdk for Python, both generated from the same OpenAPI spec as the API.",
			},
			{
				question: "Does the MCP server work with a self-hosted instance?",
				answer:
					"Yes. The endpoint is at /api/mcp as soon as the instance is running. APP_URL must be the HTTPS address clients reach you on.",
			},
		],
		quote: "james",
	},
	{
		slug: "chatgpt-visibility-tracker",
		updated: "2026-12-18",
		name: "ChatGPT visibility tracker",
		title: "ChatGPT visibility tracker",
		metaTitle: "ChatGPT Visibility Tracker & Rank Tracker · Elmo",
		metaDescription:
			"Track how often ChatGPT mentions your brand, where it ranks you against competitors, and which pages it cites. Read from the real ChatGPT app. From $29/mo.",
		lede: "Elmo asks ChatGPT the questions your buyers ask, on a schedule, and records every answer. You see how often ChatGPT mentions your brand, where it ranks you against competitors, and which pages it cites. Answers come from the real ChatGPT app, not only the API.",
		summary: "How often ChatGPT mentions you, where it ranks you against competitors, and which pages it cites.",
		graphic: "visibility",
		secondaryGraphic: "responses",
		steps: [
			{
				name: "Add the questions buyers ask ChatGPT",
				text: "Type your prompts, or let Elmo suggest them from your website. Tag them by product, market, or funnel stage.",
			},
			{
				name: "Read the answer ChatGPT gives",
				text: "Elmo runs each prompt in ChatGPT once a day, or up to four times a day on higher plans, and keeps the full answer and its sources.",
			},
			{
				name: "See where you stand",
				text: "Check your visibility, position, and sentiment in ChatGPT for every prompt, next to the competitors you track.",
			},
		],
		metrics: [],
		useCases: [
			"Find the buyer questions where ChatGPT recommends a competitor and leaves you out.",
			"See which third-party pages ChatGPT cites for your category, then get your brand onto them.",
			"Show your team whether new content moved your ChatGPT visibility, with the answers to prove it.",
		],
		why: [
			{
				name: "The real app, not just the API",
				text: "The ChatGPT app and the API can give different answers. Elmo reads the interface your customers use.",
			},
			{
				name: "Open methodology",
				text: "How a mention is counted is documented, and the code is open source under the MIT license.",
			},
			{
				name: "Every answer behind the number",
				text: "Click through from any score to the exact ChatGPT responses it was built from.",
			},
		],
		docs: { title: "Provider docs", href: "/docs/user-guide/providers" },
		guides: [
			{ kind: "Guide", title: "How to appear in ChatGPT", href: "/ai-search/chatgpt" },
			{
				kind: "Blog",
				title: "How to track your brand in ChatGPT",
				href: "/blog/how-to-track-brand-visibility-in-chatgpt",
			},
			{ kind: "Blog", title: "Best ChatGPT visibility trackers", href: "/blog/best-chatgpt-visibility-trackers" },
			{
				kind: "Blog",
				title: "Why do two AI visibility tools give your brand different scores?",
				href: "/blog/why-ai-visibility-scores-differ",
			},
		],
		directoryFeatures: ["chatgpt"],
		related: ["multi-engine-tracking", "citation-tracking", "query-fan-out"],
		faqs: [
			{
				question: "Can you track rankings in ChatGPT?",
				answer:
					'Yes, but a ChatGPT "ranking" is not one fixed spot. Answers change from run to run. Elmo runs the same prompts on a schedule and reports how often you are mentioned and your average position among the brands named.',
			},
			{
				question: "How does Elmo check ChatGPT?",
				answer:
					"Elmo sends each of your prompts to the ChatGPT interface on a schedule, stores the full answer and its sources, and checks each answer for your brand and your competitors.",
			},
			{
				question: "Is the ChatGPT API answer the same as the app?",
				answer:
					"Not always. The app can search the web and shape answers differently from the API. Elmo collects answers from the ChatGPT interface, so you measure what your customers see.",
			},
			{
				question: "How often does Elmo check ChatGPT?",
				answer:
					"Once a day on the Starter plan and up to four times a day from the Basic plan. On a self-hosted instance you set the schedule yourself.",
			},
			{
				question: "How often do ChatGPT answers change?",
				answer:
					"Every run can differ, even for the same prompt on the same day. That is why Elmo reports a share of answers over time and not one result.",
			},
			{
				question: "Does ChatGPT rank brands the way Google does?",
				answer:
					"No. There is no fixed list of ten. ChatGPT names a few brands inside a written answer, in an order that changes. Position in Elmo is your average place among the brands named.",
			},
			{
				question: "Does Elmo see my customers' chats?",
				answer: "No. Elmo runs its own prompts. It never sees anyone's private conversations.",
			},
			{
				question: "Can I track ChatGPT in other countries and languages?",
				answer:
					"Yes. Each prompt is asked from the country you choose, where the provider supports it, and written in any language you like.",
			},
			{
				question: "How much does ChatGPT tracking cost?",
				answer:
					"The Starter plan is $29 a month for 50 prompts in ChatGPT. Self-hosting Elmo is free, with unlimited prompts.",
			},
		],
		directoryTitles: { chatgpt: "All {count} ChatGPT trackers compared" },
		parent: { slug: "multi-engine-tracking", name: "AI engines" },
		statusLink: true,
		quote: "borys",
		sectionsHeading: "What You See for ChatGPT",
		sections: [
			{
				heading: "ChatGPT Visibility",
				text: "The share of ChatGPT answers to your prompts that mention your brand. You see it for every prompt, with a trend line next to each competitor.",
				graphic: "visibility",
			},
			{
				heading: "Position in the Answer",
				text: "Where your brand comes among the companies ChatGPT names. 1 means named first. This is the closest thing ChatGPT has to a rank.",
				graphic: "trend",
			},
			{
				heading: "Citations",
				text: "The pages and domains ChatGPT links to when it answers your prompts, yours and everyone else's.",
				graphic: "citations",
				link: { text: "See citation tracking", href: "/features/citation-tracking" },
			},
			{
				heading: "Query Fan-Out",
				text: "The web searches ChatGPT runs behind an answer, and the words it adds to your prompt. These are the searches to rank for.",
				graphic: "query-fan-out",
				link: { text: "See query fan-out", href: "/features/query-fan-out" },
			},
		],
		sectionsFootnote: "Share of voice and sentiment are tracked for ChatGPT too.",
		notes: [
			{
				heading: "How Elmo Reads ChatGPT",
				points: [
					{
						name: "The app, not only the API",
						text: "ChatGPT has no public API for the answers people get in the app. Elmo collects answers from the ChatGPT interface your customers use. The same model called by API can answer differently.",
					},
					{
						name: "With web search",
						text: "When ChatGPT searches the web for an answer, Elmo keeps the pages it cites and the searches it ran.",
					},
					{
						name: "On a schedule",
						text: "Once a day on Starter, up to four times a day from Basic. On a self-hosted instance you set the schedule.",
					},
					{
						name: "Checked twice",
						text: "Elmo finds your name, aliases, and domains in each answer, then a language model confirms the answer is really about your brand. A different company with the same name is not counted.",
					},
				],
			},
			{
				heading: "A ChatGPT Rank Is Not One Fixed Spot",
				paragraphs: [
					"Google shows most people the same ten results. ChatGPT writes a new answer each time, so your brand can be named first in one run and be missing in the next. One check tells you little.",
					"Elmo runs the same prompts on a schedule and reports two numbers: how often you are mentioned, and your average position among the brands named. That is your ChatGPT rank, measured as a trend.",
				],
			},
		],
		example: {
			heading: "One ChatGPT Answer, Read by Elmo",
			intro: "What Elmo records from a single answer, shown with made-up brands:",
			rows: [
				{ label: "The prompt, word for word", value: "What's the best CRM for a 10-person sales team?" },
				{ label: "Date and country of the run", value: "December 18, 2026, United States" },
				{
					label: "The first words of the ChatGPT answer",
					value:
						"For a 10-person sales team, the most common picks are Globex, Acme, and Initech. Globex is the safest choice if…",
				},
				{ label: "Brands named, in order", value: "Globex, Acme (you), Initech" },
				{ label: "Your position and your sentiment score", value: "2, positive" },
				{ label: "Pages cited, with the domain of each", value: "6 pages from 4 domains, one of them yours" },
				{
					label: "The web searches ChatGPT ran behind the answer",
					value: "best crm small sales team, acme vs globex pricing",
				},
			],
			result:
				"This answer counts as a mention at position 2, and adds to your ChatGPT visibility, position, sentiment, and citation share.",
		},
		outcomes: [
			{
				see: "Not mentioned for a prompt",
				means: "The sources ChatGPT uses do not include you",
				next: "Open Citations for that prompt. Get onto the pages it cites, or publish a page that answers the question",
			},
			{
				see: "Mentioned, but late",
				means: "ChatGPT knows you and prefers others",
				next: "Read the answers. See what it says about the brands named first, and which pages that came from",
			},
			{
				see: "Mentioned, with a low sentiment score",
				means: "A source says something negative or out of date",
				next: "Open the answer, find the source page, and correct it or answer it",
			},
		],
		appName: "ChatGPT app",
		planTable: {
			heading: "Pricing for ChatGPT Tracking",
			columns: ["Plan", "Price", "Prompts", "ChatGPT checks"],
			rows: [
				[
					"Starter",
					`$${PLANS.starter.monthlyPriceUsd}/mo`,
					String(PLANS.starter.maxPrompts),
					"Once a day, ChatGPT only",
				],
				[
					"Basic",
					`$${PLANS.basic.monthlyPriceUsd}/mo`,
					String(PLANS.basic.maxPrompts),
					"Up to 4 times a day, plus 3 more engines of your choice",
				],
				["Self-hosted", "Free", "Unlimited", "You set the schedule"],
			],
		},
		closing: `Start tracking your brand in ChatGPT in minutes. Plans start at $${PLANS.starter.monthlyPriceUsd}/mo.`,
	},
	{
		slug: "ai-overview-tracker",
		updated: "2026-12-18",
		name: "Google AI Overview tracker",
		title: "Google AI Overview tracker",
		metaTitle: "Google AI Overview Tracker: Mentions & Citations · Elmo",
		metaDescription:
			"Track when Google AI Overviews and AI Mode mention your brand and which pages they cite, per prompt and per country. Read from real Google results. From $99/mo.",
		lede: "AI Overviews sit above the classic results, so a mention there is seen before any blue link. Elmo runs your prompts in Google on a schedule and records the AI Overview and the AI Mode answer: whether your brand is named, where, and which pages Google cites.",
		summary: "When Google AI Overviews and AI Mode name your brand, where, and which pages they cite.",
		graphic: "citations",
		secondaryGraphic: "visibility",
		steps: [
			{
				name: "Add the searches that matter",
				text: "Enter the questions your buyers type into Google, or let Elmo suggest them from your website.",
			},
			{
				name: "Capture the AI Overview",
				text: "Elmo reads the AI Overview and the AI Mode answer from Google itself, up to four times a day, and stores the full text and sources.",
			},
			{
				name: "Track mentions and citations over time",
				text: "See how often you are named, how often your pages are cited, and how that moves week by week against competitors.",
			},
		],
		metrics: [],
		useCases: [
			"See which of your buyer searches show an AI Overview that names a competitor and not you.",
			"Find the pages Google cites most for your category and work on getting cited next to them.",
			"Check whether a page update changed what the AI Overview says, using the stored answers before and after.",
		],
		why: [
			{
				name: "Real Google results, not an API guess",
				text: "Elmo reads AI Overviews from the search page your customers see.",
			},
			{
				name: "Open methodology",
				text: "The code that counts a mention is open source under the MIT license.",
			},
			{
				name: "Every answer behind the number",
				text: "Open any score to read the AI Overviews it was built from.",
			},
		],
		docs: { title: "Provider docs", href: "/docs/user-guide/providers" },
		guides: [
			{ kind: "Guide", title: "How to appear in Google AI Overviews", href: "/ai-search/google-ai-overviews" },
			{ kind: "Blog", title: "What metrics matter for AI search visibility?", href: "/blog/iab-ai-visibility-metrics" },
		],
		directoryFeatures: ["googleAiOverviews", "googleAiMode"],
		related: ["multi-engine-tracking", "citation-tracking", "chatgpt-visibility-tracker"],
		faqs: [
			{
				question: "How do you track Google AI Overviews?",
				answer:
					"Elmo runs each prompt as a Google search on a schedule, reads the AI Overview from the results page, and records the text, the brands named, and the pages cited.",
			},
			{
				question: "Is AI Mode tracked too?",
				answer: "Yes. AI Overviews and AI Mode are separate engines in Elmo, so you can track either or both.",
			},
			{
				question: "What is the difference between a mention and a citation in an AI Overview?",
				answer:
					"A mention is your brand named in the text. A citation is a link to a page. Your page can be cited without your brand being named, and the other way round. Elmo tracks both.",
			},
			{
				question: "How often do AI Overviews change?",
				answer:
					"They can change from one search to the next. Elmo runs the same prompts on a schedule, so you see a trend and not one result.",
			},
			{
				question: "Can I track AI Overviews in other countries?",
				answer:
					"Yes. Each prompt is asked from the country you choose, where the provider supports it, and written in any language you like.",
			},
			{
				question: "Does Search Console show AI Overview data?",
				answer: "Only for your own pages. It does not show the answer text, the brands named, or your competitors.",
			},
			{
				question: "Which plan includes AI Overviews?",
				answer:
					"The Basic plan at $99 a month lets you pick any 4 engines, including AI Overviews and AI Mode. The $29 Starter plan covers ChatGPT only. Self-hosting is free.",
			},
		],
		directoryTitles: { googleAiOverviews: "AI Overview trackers compared" },
		parent: { slug: "multi-engine-tracking", name: "AI engines" },
		statusLink: true,
		quote: "borys",
		plan: "basic",
		sectionsHeading: "What You See for AI Overviews",
		sections: [
			{
				heading: "AI Overview Visibility",
				text: "The share of AI Overviews for your prompts that mention your brand, for every prompt, next to each competitor.",
				graphic: "visibility",
			},
			{
				heading: "Citations",
				text: "The domains and pages Google cites in each AI Overview, with how often each one appears. In AI Overviews a citation is often worth more than a mention: it is the link people can click.",
				graphic: "citations",
				link: { text: "See citation tracking", href: "/features/citation-tracking" },
			},
			{
				heading: "AI Overviews and AI Mode, Side by Side",
				text: "Both answer the same search in different ways and can name different brands. Track both and compare them prompt by prompt.",
				graphic: "engines",
			},
		],
		sectionsFootnote: "Share of voice and position are tracked for both engines too.",
		notes: [
			{
				heading: "How Elmo Reads Google",
				points: [
					{
						name: "The results page, not an API",
						text: "Google has no public API for AI Overviews. Elmo reads them from the search page your customers see.",
					},
					{
						name: "Two engines",
						text: "AI Overviews and AI Mode are tracked as separate engines, so you can compare them for the same prompt.",
					},
					{
						name: "By country and language",
						text: "Run the same prompts in any country, in any language.",
					},
					{
						name: "On a schedule",
						text: "Up to four times a day from the Basic plan. On a self-hosted instance you set the schedule.",
					},
				],
			},
			{
				heading: "What Search Console Shows, and What It Does Not",
				paragraphs: [
					"Search Console can tell you how often your own pages appeared in Google. It does not show the text of the AI Overview, the brands it named, the other pages it cited, or your competitors. Elmo records the answer itself.",
				],
			},
		],
		example: {
			heading: "One AI Overview, Read by Elmo",
			intro: "What Elmo records from a single AI Overview, shown with made-up brands:",
			rows: [
				{ label: "The search, word for word", value: "best accounting software for freelancers" },
				{ label: "Date and country of the run", value: "December 18, 2026, United States" },
				{
					label: "The first words of the AI Overview",
					value:
						"Freelancers usually choose between Initech, Globex, and Acme, depending on how many clients they bill…",
				},
				{ label: "Brands named, in order", value: "Initech, Globex, Acme (you)" },
				{ label: "Pages cited, with the domain of each", value: "8 pages from 6 domains, none of them yours" },
				{ label: "The AI Mode answer to the same search", value: "Names Acme first and cites your pricing page" },
			],
			result:
				"You are named in both, but AI Overviews put you last and cite none of your pages. The cited domains are where to start.",
		},
		outcomes: [
			{
				see: "An AI Overview names competitors and not you",
				means: "Google's sources for that search do not include you",
				next: "Open Citations for that prompt. Get onto the cited pages, or publish a page that answers the search directly",
			},
			{
				see: "Your page is cited, your brand is not named",
				means: "Google uses your content without recommending you",
				next: "Say plainly on that page who you are and what you sell",
			},
			{
				see: "Named in AI Mode, not in the AI Overview",
				means: "The two engines use different sources",
				next: "Compare the cited pages of both for that prompt",
			},
		],
		appName: "Google results",
		planTable: {
			heading: "Pricing for AI Overview Tracking",
			columns: ["Plan", "Price", "Prompts", "Engines"],
			rows: [
				[
					"Basic",
					`$${PLANS.basic.monthlyPriceUsd}/mo`,
					String(PLANS.basic.maxPrompts),
					"Any 4, such as AI Overviews, AI Mode, ChatGPT, and Gemini, up to 4 times a day",
				],
				[
					"Pro",
					`$${PLANS.pro.monthlyPriceUsd}/mo`,
					String(PLANS.pro.maxPrompts),
					"The same, for 2 brands, plus premium model APIs",
				],
				["Self-hosted", "Free", "Unlimited", "Every engine, on your own schedule"],
			],
		},
		closing: "Start tracking your brand in Google AI Overviews in minutes.",
	},
	{
		slug: "multi-engine-tracking",
		updated: "2026-12-14",
		name: "AI engines",
		title: "Track your brand across every AI engine",
		metaTitle: "Multi-Engine AI Tracking: ChatGPT, Gemini & More · Elmo",
		metaDescription:
			"Track your brand in ChatGPT, Google AI Overviews, AI Mode, Gemini, Bing AI Mode, and Meta AI from the real apps, plus Claude, Grok, Perplexity, and any OpenRouter model.",
		lede: "Most AI search happens in ChatGPT and Google, and neither offers a public API for its consumer answers. Elmo scrapes ChatGPT, Google AI Overviews, AI Mode, Gemini, Bing AI Mode, and Meta AI from the interfaces your customers use, and calls Claude, Mistral, Grok, Perplexity, and any OpenRouter model directly.",
		summary:
			"ChatGPT, Google AI Overviews, AI Mode, Gemini, Bing AI Mode, and Meta AI from the real apps, plus any model by API.",
		graphic: "engines",
		steps: [
			{
				name: "Pick your engines",
				text: "Choose the engines that matter for your buyers. On a self-hosted instance, list them as scrape targets alongside the provider keys you bring.",
			},
			{
				name: "Run the same prompts everywhere",
				text: "Every prompt runs on every engine you track, so the results are directly comparable.",
			},
			{
				name: "Compare engine by engine",
				text: "Filter any page by model, and compare yourself with competitors on each engine side by side.",
			},
		],
		metrics: [
			{
				term: "Scraped from the real interface",
				definition: "ChatGPT, Google AI Overviews, Google AI Mode, Gemini, Bing AI Mode, and Meta AI.",
			},
			{
				term: "Direct model APIs",
				definition:
					"Claude, OpenAI, Gemini, Mistral, and Z.ai GLM models, and any model on OpenRouter, like Grok, DeepSeek, Kimi, or Perplexity Sonar, with or without web search.",
			},
			{
				term: "Scraping providers",
				definition:
					"Cloro, BrightData, Oxylabs, SearchApi, Olostep, and DataForSEO, with your own keys when self-hosting.",
			},
			{
				term: "Provider status",
				definition: "Reliability and speed of each scraping provider, measured continuously and published openly.",
			},
		],
		useCases: [
			"Compare how ChatGPT and Google AI Overviews treat your brand, since they often disagree.",
			"Add an engine your audience uses, like Bing AI Mode for enterprise buyers, without switching tools.",
			"Track a specific model version alongside the consumer app to see how much they differ.",
		],
		why: [
			{
				name: "What customers actually see",
				text: "A model's API isn't the consumer product. Scraping the real ChatGPT and Google surfaces is closer to the answers your buyers get.",
			},
			{
				name: "Bring your own providers",
				text: "Self-hosted, you pick the scraper and model keys and pay them directly, with no markup and no lock-in.",
			},
			{
				name: "Measured, not claimed",
				text: "Elmo runs every scraping provider continuously and publishes the results on its status page.",
			},
		],
		docs: { title: "Provider docs", href: "/docs/user-guide/providers" },
		guides: [
			{ kind: "Guide", title: "Provider status", href: "/status" },
			{ kind: "Guide", title: "How to show up in each AI search engine", href: "/ai-search" },
			{ kind: "Blog", title: "The best LLM scraping APIs, compared", href: "/blog/best-llm-scraping-apis" },
			{
				kind: "Blog",
				title: "Do AI engines cite the same sources?",
				href: "/blog/do-ai-engines-cite-the-same-sources",
			},
		],
		directoryFeatures: ["multiLlmTracking"],
		related: ["chatgpt-visibility-tracker", "ai-overview-tracker", "ai-visibility-tracking"],
		faqs: [
			{
				question: "Which AI engines does Elmo track?",
				answer:
					"ChatGPT, Google AI Overviews, Google AI Mode, Gemini, and Bing AI Mode are scraped from their real interfaces. Claude, Mistral, and OpenAI models are called through their APIs, and any OpenRouter model, including Grok, Perplexity Sonar, DeepSeek, and Kimi, can be added.",
			},
			{
				question: "Why scrape instead of using the API?",
				answer:
					"ChatGPT and Google AI Mode drive most AI search traffic and neither exposes a public API for its consumer answers. Calling the underlying model with web search approximates them, but it isn't what your customers see.",
			},
			{
				question: "Can I use my own scraping provider when self-hosting?",
				answer:
					"Yes. Elmo supports Cloro, BrightData, Oxylabs, SearchApi, Olostep, and DataForSEO, plus Anthropic, OpenAI, Mistral, and OpenRouter keys. You choose engines and providers in one setting.",
			},
		],
		quote: "borys",
	},
];

export function getProductFeature(slug: string): ProductFeature | undefined {
	return productFeatures.find((f) => f.slug === slug);
}
