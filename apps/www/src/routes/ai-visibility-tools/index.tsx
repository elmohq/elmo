import { createFileRoute } from "@tanstack/react-router";
import { AiVisibilitySoftwareHub } from "@/components/ai-visibility-software-hub";
import { CompetitorDirectory } from "@/components/competitor-directory";
import { Faq } from "@/components/faq";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
import { competitors, directoryCompetitors, getComparisonSlug, isLowDR, isRetired } from "@/lib/competitors";
import { DIRECTORY_FAQS } from "@/lib/faqs";
import { breadcrumbJsonLd, canonicalUrl, faqJsonLd, itemListJsonLd, ogMeta } from "@/lib/seo";

const title = "AI Visibility Tools: Compare Every AEO & GEO Platform · Elmo";
const description = `Compare ${directoryCompetitors.length} AI visibility, AEO and GEO tools side by side — engine coverage, features, and pricing — in one directory. Includes Elmo's open-source option.`;

// Indexed comparison pages (mirrors the sitemap filter), surfaced as ItemList
// structured data so AI engines can extract the full directory of tools.
const directoryItems = competitors
	.filter((c) => !isRetired(c) && c.category !== "other" && !isLowDR(c))
	.map((c) => ({
		name: c.name,
		path: `/ai-visibility-tools/${getComparisonSlug(c)}`,
	}));

export const Route = createFileRoute("/ai-visibility-tools/")({
	loader: () => ({ directoryItems }),
	head: ({ loaderData }) => ({
		meta: [
			{ title },
			{ name: "description", content: description },
			...ogMeta({
				title,
				description,
				path: "/ai-visibility-tools",
			}),
		],
		links: [{ rel: "canonical", href: canonicalUrl("/ai-visibility-tools") }],
		scripts: [
			faqJsonLd(DIRECTORY_FAQS),
			itemListJsonLd(loaderData?.directoryItems ?? []),
			breadcrumbJsonLd([
				{ name: "Home", path: "/" },
				{ name: "AI Visibility Tool Directory", path: "/ai-visibility-tools" },
			]),
		],
	}),
	component: AiVisibilitySoftwarePage,
});

const browseLinks = [
	{
		title: "Compare head-to-head",
		description: "Side-by-side comparisons, with Elmo included.",
		href: "/ai-visibility-tools/compare",
	},
	{
		title: "Find alternatives",
		description: "The closest options to any tool you're evaluating.",
		href: "/ai-visibility-tools/alternatives",
	},
	{
		title: "Browse by feature",
		description: "Which tools offer citation analytics, white-label, sentiment, and more.",
		href: "/ai-visibility-tools/features",
	},
	{
		title: "Browse by category",
		description: "Trackers, content platforms, APIs, SEO suites, and open source.",
		href: "/ai-visibility-tools/category",
	},
	{
		title: "AEO Graveyard",
		description: "Tools that shut down, pivoted, or were acquired, and what to do next.",
		href: "/ai-visibility-tools/graveyard",
	},
];

function AiVisibilitySoftwarePage() {
	return (
		<div className="min-h-screen">
			<Navbar />
			<main>
				<CompetitorDirectory />
				<AiVisibilitySoftwareHub />
				<section className="border-b border-zinc-200 bg-zinc-50 py-12 lg:py-20">
					<div className="mx-auto max-w-6xl px-4 md:px-6">
						<h2 className="font-heading text-2xl text-zinc-950 md:text-3xl">Browse the directory</h2>
						<p className="mt-3 max-w-3xl text-zinc-600">
							<a
								href="/ai-visibility-tools/compare"
								className="text-zinc-950 underline underline-offset-2 hover:text-blue-600"
							>
								Compare tools head-to-head
							</a>
							, find alternatives to one you're evaluating, or filter the field by feature and category. Tools that
							didn't make it are in the AEO Graveyard.
						</p>
						<div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
							{browseLinks.map((link) => (
								<a
									key={link.href}
									href={link.href}
									className="flex flex-col rounded-md border border-zinc-200 bg-white p-5 transition-colors hover:border-zinc-300"
								>
									<h3 className="font-semibold text-zinc-950">{link.title}</h3>
									<p className="mt-2 text-sm leading-relaxed text-zinc-600">{link.description}</p>
								</a>
							))}
						</div>
					</div>
				</section>
				<Faq items={DIRECTORY_FAQS} />
			</main>
			<Footer />
		</div>
	);
}
