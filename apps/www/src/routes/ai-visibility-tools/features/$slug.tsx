import { createFileRoute, notFound } from "@tanstack/react-router";
import { CopilotRiskNotice } from "@/components/copilot-risk-notice";
import {
	DirectoryBackLink,
	DirectoryHero,
	DirectorySection,
	ElmoCta,
	ElmoFeatureCardBanner,
	FeatureExplainerSections,
} from "@/components/directory-shell";
import { Faq } from "@/components/faq";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
import { ToolGrid, TopPicksTable } from "@/components/tool-list";
import {
	type Competitor,
	type FeatureKey,
	featurePhrase,
	getElmoFeatureCard,
	getFeatureExplainer,
	getFeatureFaqs,
	getFeatureKeyBySlug,
	getFeatureLabel,
	getFeatureListHeading,
	getFeatureVerdict,
	getTopPicks,
	MIN_TOOLS_FOR_FEATURE_PAGE,
	toolsWithFeature,
} from "@/lib/competitors";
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
			heading: getFeatureListHeading(key, tools.length),
			faqs: getFeatureFaqs(key, tools),
		};
	},
	head: ({ params, loaderData }) => {
		if (!loaderData) return {};
		const { tools, label, phrase, heading, faqs } = loaderData;
		const branded = `${heading} · Elmo`;
		const title = branded.length <= TITLE_MAX_LENGTH ? branded : heading;
		const description = `${tools.length} AI visibility tools with ${phrase}, compared on engine coverage, pricing, and export — including Elmo, the open-source option.`;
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
	const { featureKey, tools, heading } = Route.useLoaderData() as {
		featureKey: FeatureKey;
		tools: Competitor[];
		heading: string;
	};
	const explainer = getFeatureExplainer(featureKey, tools);
	const picks = getTopPicks(featureKey, tools);
	return (
		<div className="min-h-screen">
			<Navbar />
			<main>
				<DirectoryBackLink />
				<DirectoryHero title={heading} lead={getFeatureVerdict(featureKey, tools)}>
					{featureKey === "copilot" ? <CopilotRiskNotice tools={tools} /> : null}
				</DirectoryHero>
				<DirectorySection>
					<ElmoFeatureCardBanner card={getElmoFeatureCard(featureKey)} />
				</DirectorySection>
				<DirectorySection title={`Top ${picks.length} Picks`}>
					<TopPicksTable picks={picks} />
				</DirectorySection>
				{explainer ? <FeatureExplainerSections explainer={explainer} /> : null}
				<DirectorySection title="Tools That Offer This Feature">
					<ToolGrid competitors={tools} />
				</DirectorySection>
				<Faq items={getFeatureFaqs(featureKey, tools)} />
				<ElmoCta />
			</main>
			<Footer />
		</div>
	);
}
