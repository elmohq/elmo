import { createFileRoute, notFound } from "@tanstack/react-router";
import { CopilotRiskNotice } from "@/components/copilot-risk-notice";
import { DataProvenance } from "@/components/data-provenance";
import {
	DirectoryBackLink,
	DirectoryElmoBanner,
	DirectoryHero,
	DirectorySection,
	ElmoCta,
	LinkedText,
} from "@/components/directory-shell";
import { Faq } from "@/components/faq";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
import { ToolGrid } from "@/components/tool-list";
import {
	type AlternativesCopy,
	type Competitor,
	getAlternatives,
	getAlternativesCopy,
	getAlternativesFaqs,
	getAlternativesVerdict,
	getComparisonSlug,
	getCompetitorBySlug,
	hasOwnPages,
	isMostReplaced,
	tracksCopilot,
} from "@/lib/competitors";
import { breadcrumbJsonLd, canonicalUrl, faqJsonLd, ogMeta } from "@/lib/seo";

export const Route = createFileRoute("/ai-visibility-tools/alternatives/$slug")({
	loader: ({ params }) => {
		const c = getCompetitorBySlug(params.slug);
		if (!c || !hasOwnPages(c)) throw notFound();
		const alternatives = getAlternatives(c);
		return {
			competitor: c,
			alternatives,
			faqs: getAlternativesFaqs(c, alternatives),
			copy: getAlternativesCopy(c, alternatives),
		};
	},
	head: ({ params, loaderData }) => {
		if (!loaderData) return {};
		const { competitor: c, faqs, copy } = loaderData;
		const title = copy?.metaTitle ?? `${c.name} Alternatives | Open-Source AI Visibility · Elmo`;
		const description =
			copy?.metaDescription ??
			`The best ${c.name} alternatives for AI visibility tracking, including Elmo — the open-source, self-hosted option you can run for free.`;
		const path = `/ai-visibility-tools/alternatives/${params.slug}`;
		return {
			meta: [{ title }, { name: "description", content: description }, ...ogMeta({ title, description, path })],
			links: [{ rel: "canonical", href: canonicalUrl(path) }],
			scripts: [
				breadcrumbJsonLd([
					{ name: "Home", path: "/" },
					{ name: "AI Visibility Tool Directory", path: "/ai-visibility-tools" },
					{ name: `${c.name} alternatives`, path },
				]),
				faqJsonLd(faqs, { path, dateModified: c.checkedAt }),
			],
		};
	},
	component: AlternativesPage,
});

function AlternativesPage() {
	const { competitor, alternatives, faqs, copy } = Route.useLoaderData() as {
		competitor: Competitor;
		alternatives: Competitor[];
		faqs: ReturnType<typeof getAlternativesFaqs>;
		copy?: AlternativesCopy;
	};
	return (
		<div className="min-h-screen">
			<Navbar />
			<main>
				<DirectoryBackLink />
				<DirectoryHero
					title={`${competitor.name} alternatives`}
					lead={copy?.lead ?? getAlternativesVerdict(competitor)}
				>
					{copy ? (
						<div className="max-w-3xl">
							<h2 className="font-heading text-2xl text-zinc-950">{copy.about.heading}</h2>
							<p className="mt-3 leading-relaxed text-zinc-600">
								<LinkedText text={copy.about.body} />
							</p>
						</div>
					) : tracksCopilot(competitor) ? (
						<CopilotRiskNotice tools={[competitor]} />
					) : null}
				</DirectoryHero>

				<DirectoryElmoBanner
					pitch={
						copy?.pitch ??
						"Elmo tracks how ChatGPT, Google AI Overviews and AI Mode, Gemini, Perplexity, Bing AI Mode, and Claude mention and cite your brand. It is open source, so you self-host it for free, keep your data in-house, and verify exactly how each metric is calculated. No per-seat pricing, no black-box scores, no lock-in."
					}
					comparison={{
						slug: getComparisonSlug(competitor),
						name: competitor.name,
					}}
					cta={copy?.cta}
				/>

				{competitor.switching ? (
					<DirectorySection title={`Why teams leave ${competitor.name}`}>
						<p className="mb-8 max-w-3xl leading-relaxed text-zinc-600">
							What people tell us when they move to Elmo, and what we do differently. {competitor.name} is a capable
							product with real customers, so take this as the case for a different set of tradeoffs rather than a
							verdict on the tool.
						</p>
						<div className="max-w-3xl space-y-8">
							{competitor.switching.reasons.map((reason) => (
								<div key={reason.headline}>
									<h3 className="font-heading mb-2 text-lg text-zinc-950">{reason.headline}</h3>
									<p className="leading-relaxed text-zinc-600">{reason.detail}</p>
									<p className="mt-3 border-l-2 border-zinc-200 pl-4 leading-relaxed text-zinc-700">{reason.elmo}</p>
								</div>
							))}
						</div>
						<DataProvenance tools={[competitor]} className="mt-8" />
					</DirectorySection>
				) : null}

				<DirectorySection title={`Other ${competitor.name} alternatives`}>
					{isMostReplaced(competitor) ? (
						<p className="mb-8 max-w-3xl leading-relaxed text-zinc-600">
							Comparing more than one? See{" "}
							<a
								className="underline underline-offset-2 hover:text-zinc-950"
								href="/blog/open-source-alternatives-to-profound-peec-otterly"
							>
								open-source alternatives to Profound, Peec AI, and OtterlyAI
							</a>
							.
						</p>
					) : null}
					<ToolGrid competitors={alternatives} blurbs={copy?.blurbs} />
				</DirectorySection>

				{copy?.sections.map((section) => (
					<DirectorySection key={section.heading} title={section.heading}>
						<p className="max-w-3xl leading-relaxed text-zinc-600">
							<LinkedText text={section.body} />
						</p>
					</DirectorySection>
				))}

				<Faq items={faqs} />
				{copy ? (
					<DirectorySection title={copy.closing.heading}>
						<p className="max-w-3xl leading-relaxed text-zinc-600">{copy.closing.body}</p>
					</DirectorySection>
				) : null}
				<ElmoCta />
			</main>
			<Footer />
		</div>
	);
}
