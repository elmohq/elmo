import { createFileRoute, notFound } from "@tanstack/react-router";
import { CopilotRiskNotice } from "@/components/copilot-risk-notice";
import { DataProvenance } from "@/components/data-provenance";
import {
	CompareExplainerSection,
	DirectoryBackLink,
	DirectoryElmoBanner,
	DirectoryHero,
	DirectorySection,
	ElmoCta,
} from "@/components/directory-shell";
import { Faq } from "@/components/faq";
import { Footer } from "@/components/footer";
import { LogoStrip } from "@/components/home/logos";
import { Reviews } from "@/components/home/reviews";
import { Navbar } from "@/components/navbar";
import { ElmoVsTable, RankedAlternativesTable } from "@/components/price-tables";
import { ToolGrid } from "@/components/tool-list";
import {
	type AlternativesGuide,
	type Competitor,
	elmoComparisonPath,
	getAlternatives,
	getAlternativesFaqs,
	getAlternativesGuide,
	getAlternativesVerdict,
	getComparisonSlug,
	getCompetitorBySlug,
	getElmoVsRows,
	getRankedAlternatives,
	hasOwnPages,
	hasPricingPage,
	isMostReplaced,
	pricingPagePath,
	type RankedAlternatives,
	tracksCopilot,
} from "@/lib/competitors";
import type { FaqItem } from "@/lib/faqs";
import { breadcrumbJsonLd, canonicalUrl, faqJsonLd, ogMeta } from "@/lib/seo";

const ELMO_PITCH =
	"Elmo tracks how ChatGPT, Google AI Overviews and AI Mode, Gemini, Perplexity, Bing AI Mode, and Claude mention and cite your brand. It is open source, so you self-host it for free, keep your data in-house, and verify exactly how each metric is calculated. No per-seat pricing, no black-box scores, no lock-in.";

export const Route = createFileRoute("/ai-visibility-tools/alternatives/$slug")({
	loader: ({ params }) => {
		const c = getCompetitorBySlug(params.slug);
		if (!c || !hasOwnPages(c)) throw notFound();
		const ranked = getRankedAlternatives(c);
		const guide = getAlternativesGuide(c);
		const alternatives = ranked?.tools ?? guide?.tools ?? getAlternatives(c);
		const faqs = [...alternativesFaqs(c, alternatives, ranked?.priceLead), ...(guide?.faqs ?? [])];
		return {
			competitor: c,
			alternatives,
			ranked,
			guide,
			faqs,
			lead: guide?.lead ?? getAlternativesVerdict(c),
			elmoPitch: guide?.elmoPitch ?? ELMO_PITCH,
			copilotRisk: !guide && tracksCopilot(c),
		};
	},
	head: ({ params, loaderData }) => {
		if (!loaderData) return {};
		const { competitor: c, ranked, guide, faqs } = loaderData;
		const title =
			guide?.title ??
			(ranked
				? `${c.name} Alternatives (${ranked.year}): ${ranked.count} Tools Compared, With Prices`
				: `${c.name} Alternatives | Open-Source AI Visibility · Elmo`);
		const description =
			guide?.description ??
			(ranked
				? `${ranked.priceLead} Compare ${ranked.count} alternatives${ranked.tools.every((t) => t.pricing?.startingPrice || t.pricing?.hasFree) ? " with public prices" : ""}, from free and open-source Elmo to full suites: prices, engines, limits, and who each one fits.`
				: `The best ${c.name} alternatives for AI visibility tracking, including Elmo — the open-source, self-hosted option you can run for free.`);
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

function alternativesFaqs(c: Competitor, alternatives: Competitor[], priceLead?: string): FaqItem[] {
	const faqs = getAlternativesFaqs(c, alternatives);
	if (!priceLead || !hasPricingPage(c)) return faqs;
	const pricing = `${c.name} pricing`;
	return [
		...faqs,
		{
			question: `How much does ${c.name} cost?`,
			answer: `${priceLead} See ${pricing} for every plan, its limits, and how it compares with tools that publish their prices.`,
			links: [{ text: pricing, href: pricingPagePath(c) }],
		},
	];
}

const LINK = "underline underline-offset-2 hover:text-zinc-950";

function GuideSection({ section }: { section?: AlternativesGuide["about"] }) {
	return section ? <CompareExplainerSection explainer={section} /> : null;
}

function AlternativesPage() {
	const { competitor, alternatives, ranked, guide, faqs, lead, elmoPitch, copilotRisk } = Route.useLoaderData() as {
		competitor: Competitor;
		alternatives: Competitor[];
		ranked?: RankedAlternatives;
		guide?: AlternativesGuide;
		lead: string;
		elmoPitch: string;
		copilotRisk: boolean;
		faqs: FaqItem[];
	};
	const vsRows = getElmoVsRows(competitor);
	return (
		<div className="min-h-screen">
			<Navbar />
			<main>
				<DirectoryBackLink />
				<DirectoryHero
					title={
						ranked
							? `${competitor.name} Alternatives: ${ranked.count} Tools Compared, With Prices`
							: `${competitor.name} alternatives`
					}
					lead={lead}
				>
					{copilotRisk ? <CopilotRiskNotice tools={[competitor]} /> : null}
				</DirectoryHero>

				<GuideSection section={guide?.about} />

				{ranked ? (
					<DirectorySection title={`The ${ranked.count} Best ${competitor.name} Alternatives, Ranked`}>
						<p className="mb-8 max-w-3xl leading-relaxed text-zinc-600">
							Every tool below publishes a price or a free plan, except where noted. Prices are entry plans with monthly
							billing, taken from each tool's own pricing page.
							{hasPricingPage(competitor) ? (
								<>
									{" "}
									For {competitor.name}'s own plans and limits, see{" "}
									<a className={LINK} href={pricingPagePath(competitor)}>
										{competitor.name} pricing
									</a>
									.
								</>
							) : null}
						</p>
						<RankedAlternativesTable tools={ranked.tools} />
						<DataProvenance tools={[competitor, ...ranked.tools]} className="mt-6" />
					</DirectorySection>
				) : null}

				<DirectoryElmoBanner
					pitch={elmoPitch}
					cloudSignUp={Boolean(guide)}
					comparison={{
						slug: getComparisonSlug(competitor),
						name: competitor.name,
					}}
				/>

				{vsRows ? (
					<DirectorySection title={`Elmo and ${competitor.name}, Side by Side`}>
						<p className="mb-8 max-w-3xl leading-relaxed text-zinc-600">
							How the two compare on what you pay and how quickly you get going. For every feature, read{" "}
							<a className={LINK} href={elmoComparisonPath(competitor)}>
								Elmo vs {competitor.name}
							</a>
							.
						</p>
						<ElmoVsTable name={competitor.name} rows={vsRows} />
					</DirectorySection>
				) : null}

				{ranked ? <LogoStrip /> : null}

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

				{competitor.slug === "profound" ? <Reviews /> : null}

				{ranked ? null : (
					<DirectorySection title={`Other ${competitor.name} alternatives`}>
						<ToolGrid competitors={alternatives} blurbs={guide?.blurbs} />
					</DirectorySection>
				)}

				{guide?.sections.map((section) => (
					<GuideSection key={section.heading} section={section} />
				))}

				{isMostReplaced(competitor) ? (
					<DirectorySection>
						<p className="max-w-3xl leading-relaxed text-zinc-600">
							Comparing more than one? See{" "}
							<a className={LINK} href="/blog/open-source-alternatives-to-profound-peec-otterly">
								open-source alternatives to Profound, Peec AI, and OtterlyAI
							</a>
							.
						</p>
					</DirectorySection>
				) : null}

				<Faq items={faqs} />
				<GuideSection section={guide?.closing} />
				<ElmoCta />
			</main>
			<Footer />
		</div>
	);
}
