import { createFileRoute } from "@tanstack/react-router";
import {
	CompareExplainerSection,
	DirectoryBackLink,
	DirectoryHero,
	DirectorySection,
	ElmoCta,
	LinkedText,
} from "@/components/directory-shell";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
import { comparePairSlug, comparePairs, compareSetSlug, compareSets } from "@/lib/competitors";
import { breadcrumbJsonLd, canonicalUrl, itemListJsonLd, ogMeta } from "@/lib/seo";

const title = "Compare AI Visibility Tools Head-to-Head · Elmo";
const description =
	"Head-to-head comparisons of the leading AI visibility platforms and SEO suites — Profound, Peec AI, Ahrefs Brand Radar, HubSpot AEO, Semrush, Scrunch, and more — feature by feature, with Elmo as the free, open-source alternative.";

const setItems = compareSets.map((tools) => ({
	name: tools.map((t) => t.name).join(" vs "),
	path: `/ai-visibility-tools/compare/${compareSetSlug(tools)}`,
}));

const pairItems = comparePairs.map(([a, b]) => ({
	name: `${a.name} vs ${b.name}`,
	path: `/ai-visibility-tools/compare/${comparePairSlug(a, b)}`,
}));

const items = [...setItems, ...pairItems];

const guides = [
	{
		heading: "Dedicated AI Visibility Tools or an All-in-One SEO Suite?",
		paragraphs: [
			"A dedicated AI visibility tool focuses on how AI answers describe, mention, and cite your brand. An all-in-one SEO suite starts with broader SEO work and adds AI search tracking alongside it. The better fit depends on whether AI visibility is your main job or one part of a wider SEO workflow.",
			"For a dedicated-tool comparison, see [Profound vs Peec AI](/ai-visibility-tools/compare/profound-vs-peec-ai). For a suite comparison, see [Ahrefs Brand Radar vs Semrush AI Toolkit](/ai-visibility-tools/compare/ahrefs-brand-radar-vs-semrush-ai-toolkit). If you are looking for an [AI visibility tool alternative](/ai-visibility-tools/alternatives), the alternatives hub covers more vendors and use cases. Elmo is the open-source, self-hosted and free alternative in this comparison set.",
		],
	},
	{
		heading: "Comparing AI Visibility Tool Pricing",
		paragraphs: [
			"Pricing is easiest to compare on the detailed matchup pages, where each tool comparison provides the relevant buying context without forcing every vendor into one table. Start with a matchup that includes the tools you are considering, then check [Elmo's pricing page](/pricing) for its current pricing information.",
		],
	},
	{
		heading: "Comparisons for Agencies",
		paragraphs: [
			"Agencies need more than a single brand view when they compare AI visibility tools. Look for an agency workflow that fits client reporting and white-label delivery, then review [AI visibility software for agencies](/aeo-for/agencies) for Elmo's agency-focused approach.",
		],
	},
];

export const Route = createFileRoute("/ai-visibility-tools/compare/")({
	loader: () => ({ items }),
	head: ({ loaderData }) => ({
		meta: [
			{ title },
			{ name: "description", content: description },
			...ogMeta({ title, description, path: "/ai-visibility-tools/compare" }),
		],
		links: [{ rel: "canonical", href: canonicalUrl("/ai-visibility-tools/compare") }],
		scripts: [
			breadcrumbJsonLd([
				{ name: "Home", path: "/" },
				{ name: "AI Visibility Tool Directory", path: "/ai-visibility-tools" },
				{ name: "Compare", path: "/ai-visibility-tools/compare" },
			]),
			itemListJsonLd(loaderData?.items ?? []),
		],
	}),
	component: CompareHub,
});

function CompareHub() {
	return (
		<div className="min-h-screen">
			<Navbar />
			<main>
				<DirectoryBackLink />
				<DirectoryHero
					title="AI visibility tools, head-to-head"
					lead={
						<LinkedText text="Weighing the AI visibility tools against each other? These side-by-side breakdowns compare tracking, analytics, and pricing across dedicated AEO platforms and SEO suites that added AI search monitoring, then route you to the matchup that fits your decision. For the wider [AI visibility tool directory](/ai-visibility-tools), browse tools by category and feature." />
					}
				/>
				{guides.map((guide) => (
					<CompareExplainerSection key={guide.heading} explainer={guide} />
				))}
				<DirectorySection title="Compare several at once">
					<ul className="grid gap-3 sm:grid-cols-2">
						{setItems.map((item) => (
							<li key={item.path}>
								<a
									href={item.path}
									className="block rounded-md border border-zinc-200 bg-white px-4 py-3 text-sm font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950"
								>
									{item.name}
								</a>
							</li>
						))}
					</ul>
				</DirectorySection>
				<DirectorySection title="Head-to-Head Tool Comparisons">
					<ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
						{pairItems.map((item) => (
							<li key={item.path}>
								<a
									href={item.path}
									className="block rounded-md border border-zinc-200 bg-white px-4 py-3 text-sm font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950"
								>
									{item.name}
								</a>
							</li>
						))}
					</ul>
					<p className="mt-8 text-sm text-zinc-600">
						<LinkedText text="Looking to replace one tool rather than pick between two? [Browse alternatives to every AI visibility tool](/ai-visibility-tools/alternatives)." />
					</p>
				</DirectorySection>
				<ElmoCta cloudSignUp />
			</main>
			<Footer />
		</div>
	);
}
