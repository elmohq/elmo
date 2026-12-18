import { createFileRoute } from "@tanstack/react-router";
import { DirectoryBackLink, DirectoryHero, DirectorySection, ElmoCta, LinkedText } from "@/components/directory-shell";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
import {
	CATEGORY_LABELS,
	hasOwnPages,
	indexableCategories,
	indexedCompetitors,
	toolsInCategory,
} from "@/lib/competitors";
import { breadcrumbJsonLd, canonicalUrl, itemListJsonLd, ogMeta } from "@/lib/seo";

const title = "AI Visibility Tool Alternatives · Elmo";
const description =
	"Find open-source and self-hosted alternatives to the AI visibility tools you're evaluating. Each guide compares the closest options, with Elmo as the free, auditable pick.";

const items = indexedCompetitors.filter(hasOwnPages).map((c) => ({
	name: `${c.name} alternatives`,
	path: `/ai-visibility-tools/alternatives/${c.slug}`,
}));

export const Route = createFileRoute("/ai-visibility-tools/alternatives/")({
	loader: () => ({ items }),
	head: ({ loaderData }) => ({
		meta: [
			{ title },
			{ name: "description", content: description },
			...ogMeta({
				title,
				description,
				path: "/ai-visibility-tools/alternatives",
			}),
		],
		links: [
			{
				rel: "canonical",
				href: canonicalUrl("/ai-visibility-tools/alternatives"),
			},
		],
		scripts: [
			breadcrumbJsonLd([
				{ name: "Home", path: "/" },
				{ name: "AI Visibility Tool Directory", path: "/ai-visibility-tools" },
				{ name: "Alternatives", path: "/ai-visibility-tools/alternatives" },
			]),
			itemListJsonLd(loaderData?.items ?? []),
		],
	}),
	component: AlternativesHub,
});

function AlternativesHub() {
	return (
		<div className="min-h-screen">
			<Navbar />
			<main>
				<DirectoryBackLink />
				<DirectoryHero
					title="Alternatives to every AI visibility tool"
					lead="Shopping for a replacement, or just want to know your options? Pick a tool to see its closest alternatives, including the open-source, self-hosted option you can run for free."
				/>
				<DirectorySection title="How to use this directory">
					<div className="max-w-3xl space-y-4 leading-relaxed text-zinc-600">
						<p>
							Each tool below links to a dedicated alternatives page, where you will find its closest competitors side
							by side with the free, open-source option. Start there if you already know the tool you are replacing.
						</p>
						<p>
							<LinkedText text="If you have narrowed it down to two tools, go straight to the [head-to-head AI visibility tool comparisons](/ai-visibility-tools/compare). And if you came for the free route, the shortlist of the [best free and open-source AI visibility tools](/ai-visibility-tools/category/open-source) saves you scrolling through the full list." />
						</p>
					</div>
				</DirectorySection>
				{indexableCategories.map((category) => (
					<DirectorySection key={category} title={CATEGORY_LABELS[category]}>
						<ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
							{toolsInCategory(category)
								.filter(hasOwnPages)
								.map((c) => (
									<li key={c.slug}>
										<a
											href={`/ai-visibility-tools/alternatives/${c.slug}`}
											className="block rounded-md border border-zinc-200 bg-white px-4 py-3 text-sm font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:text-zinc-950"
										>
											{c.name} alternatives
										</a>
									</li>
								))}
						</ul>
					</DirectorySection>
				))}
				<ElmoCta />
			</main>
			<Footer />
		</div>
	);
}
