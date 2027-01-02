import { createFileRoute, notFound } from "@tanstack/react-router";
import { CopilotRiskNotice } from "@/components/copilot-risk-notice";
import {
	DirectoryBackLink,
	DirectoryHero,
	DirectorySection,
	ElmoCta,
	ElmoFeatureCardBanner,
	ExplainerBlocks,
	FeatureExplainerSections,
	LinkedText,
} from "@/components/directory-shell";
import { Faq } from "@/components/faq";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
import { ToolGrid, TopPicksTable } from "@/components/tool-list";
import {
	type Competitor,
	type FeatureKey,
	type FeaturePageCopy,
	featurePhrase,
	getElmoFeatureCard,
	getFeatureExplainer,
	getFeatureKeyBySlug,
	getFeatureLabel,
	getFeaturePageCopy,
	getFeaturePageFaqs,
	getFeatureVerdict,
	getTopPicks,
	headingId,
	MIN_TOOLS_FOR_FEATURE_PAGE,
	toolsWithFeature,
} from "@/lib/competitors";
import type { FaqItem } from "@/lib/faqs";
import { breadcrumbJsonLd, canonicalUrl, faqJsonLd, ogMeta } from "@/lib/seo";

const TITLE_MAX_LENGTH = 60;

export const Route = createFileRoute("/ai-visibility-tools/features/$slug")({
	loader: ({ params }) => {
		const key = getFeatureKeyBySlug(params.slug);
		if (!key) throw notFound();
		const tools = toolsWithFeature(key);
		if (tools.length < MIN_TOOLS_FOR_FEATURE_PAGE) throw notFound();
		return {
			featureKey: key,
			tools,
			label: getFeatureLabel(key),
			phrase: featurePhrase(key),
			copy: getFeaturePageCopy(key, tools),
			faqs: getFeaturePageFaqs(key, tools),
		};
	},
	head: ({ params, loaderData }) => {
		if (!loaderData) return {};
		const { tools, label, phrase, copy, faqs } = loaderData;
		const baseTitle = copy.metaTitle ?? copy.heading;
		const branded = `${baseTitle} · Elmo`;
		const title = branded.length <= TITLE_MAX_LENGTH ? branded : baseTitle;
		const description =
			copy.metaDescription ??
			`${tools.length} AI visibility tools with ${phrase}, compared on engine coverage, pricing, and export — including Elmo, the open-source option.`;
		const path = `/ai-visibility-tools/features/${params.slug}`;
		return {
			meta: [{ title }, { name: "description", content: description }, ...ogMeta({ title, description, path })],
			links: [{ rel: "canonical", href: canonicalUrl(path) }],
			scripts: [
				breadcrumbJsonLd([
					{ name: "Home", path: "/" },
					{ name: "AI Visibility Tool Directory", path: "/ai-visibility-tools" },
					{ name: label, path },
				]),
				faqJsonLd(faqs),
			],
		};
	},
	component: FeaturePage,
});

function FeaturePage() {
	const { featureKey, tools, copy, faqs } = Route.useLoaderData() as {
		featureKey: FeatureKey;
		tools: Competitor[];
		copy: FeaturePageCopy;
		faqs: FaqItem[];
	};
	const explainer = getFeatureExplainer(featureKey, tools);
	const picks = getTopPicks(featureKey, tools);
	return (
		<div className="min-h-screen">
			<Navbar />
			<main>
				<DirectoryBackLink />
				<DirectoryHero
					title={copy.heading}
					summary={
						copy.summary ? (
							<>
								<h2 className="font-heading text-2xl text-zinc-950">{copy.summary.heading}</h2>
								<ExplainerBlocks blocks={copy.summary.blocks} />
							</>
						) : null
					}
					lead={<LinkedText text={copy.lead ?? getFeatureVerdict(featureKey, tools)} />}
				>
					{featureKey === "copilot" ? <CopilotRiskNotice tools={tools} /> : null}
				</DirectoryHero>
				<DirectorySection>
					<ElmoFeatureCardBanner card={getElmoFeatureCard(featureKey)} />
				</DirectorySection>
				{copy.introSections ? (
					<FeatureExplainerSections explainer={{ sections: copy.introSections, faqs: [] }} />
				) : null}
				<DirectorySection title={copy.topPicksHeading} id={headingId(copy.topPicksHeading)}>
					<TopPicksTable picks={picks} />
				</DirectorySection>
				{copy.afterTopPicksSections ? (
					<FeatureExplainerSections explainer={{ sections: copy.afterTopPicksSections, faqs: [] }} />
				) : null}
				{explainer?.sections.length ? <FeatureExplainerSections explainer={explainer} /> : null}
				<DirectorySection title={copy.toolListHeading} id={headingId(copy.toolListHeading)}>
					<ToolGrid competitors={tools} />
				</DirectorySection>
				<Faq items={faqs} />
				<ElmoCta followUp={copy.ctaFollowUp} />
			</main>
			<Footer />
		</div>
	);
}
