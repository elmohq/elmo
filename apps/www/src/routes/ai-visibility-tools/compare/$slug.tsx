import { createFileRoute, notFound } from "@tanstack/react-router";
import { CopilotRiskNotice } from "@/components/copilot-risk-notice";
import { DataProvenance } from "@/components/data-provenance";
import { DirectoryBackLink, DirectoryHero, ElmoCta } from "@/components/directory-shell";
import { Faq } from "@/components/faq";
import { Footer } from "@/components/footer";
import { MultiComparison } from "@/components/multi-comparison";
import { Navbar } from "@/components/navbar";
import { PairComparison } from "@/components/pair-comparison";
import {
	type CompareExplainer,
	type Competitor,
	getCompareEntry,
	getCompareExplainer,
	getCompareFaqs,
	getCompareMeta,
	getCompareVerdict,
	lastChecked,
	tracksCopilot,
} from "@/lib/competitors";
import {
	breadcrumbJsonLd,
	canonicalUrl,
	comparisonJsonLd,
	ELMO_LISTING,
	faqJsonLd,
	ogMeta,
	softwareApplicationJsonLd,
} from "@/lib/seo";

export const Route = createFileRoute("/ai-visibility-tools/compare/$slug")({
	loader: ({ params }) => {
		const tools = getCompareEntry(params.slug);
		if (!tools) throw notFound();
		return { tools, faqs: getCompareFaqs(tools), explainer: getCompareExplainer(params.slug) };
	},
	head: ({ params, loaderData }) => {
		if (!loaderData) return {};
		const { tools, faqs, explainer } = loaderData;
		const names = tools.map((t) => t.name).join(" vs ");
		const isPair = tools.length === 2;
		const meta = getCompareMeta(params.slug);
		const title = meta?.title ?? (isPair ? `${names} | AI Visibility Tool Comparison · Elmo` : `${names} · Elmo`);
		const description =
			meta?.description ??
			(isPair
				? explainer
					? `Compare ${names} for AI visibility tracking, feature by feature. ${explainer.summary}`
					: `Compare ${names} for AI visibility tracking — feature by feature, with Elmo as the open-source alternative.`
				: `Compare ${names} for AI visibility and answer engine monitoring, feature by feature, with Elmo as the free, open-source alternative.`);
		const path = `/ai-visibility-tools/compare/${params.slug}`;
		return {
			meta: [{ title }, { name: "description", content: description }, ...ogMeta({ title, description, path })],
			links: [{ rel: "canonical", href: canonicalUrl(path) }],
			scripts: [
				breadcrumbJsonLd([
					{ name: "Home", path: "/" },
					{ name: "AI Visibility Tool Directory", path: "/ai-visibility-tools" },
					{ name: names, path },
				]),
				faqJsonLd(faqs, { path, dateModified: lastChecked(tools) }),
				comparisonJsonLd([...tools.map((t) => ({ name: t.name, url: t.url })), ELMO_LISTING]),
				softwareApplicationJsonLd(),
			],
		};
	},
	component: ComparePage,
});

function ComparePage() {
	const { tools, explainer } = Route.useLoaderData() as { tools: Competitor[]; explainer?: CompareExplainer };
	const names = tools.map((t) => t.name).join(" vs ");
	const [a, b] = tools;
	return (
		<div className="min-h-screen">
			<Navbar />
			<main>
				<DirectoryBackLink />
				<DirectoryHero title={names} lead={getCompareVerdict(tools)}>
					{tools.some(tracksCopilot) ? <CopilotRiskNotice tools={tools} /> : null}
				</DirectoryHero>
				{a && b && tools.length === 2 ? (
					<PairComparison a={a} b={b} explainer={explainer} />
				) : (
					<MultiComparison tools={tools} />
				)}
				<div className="mx-auto max-w-6xl px-4 py-6 md:px-6">
					<DataProvenance tools={tools} />
				</div>
				<Faq items={getCompareFaqs(tools)} />
				<ElmoCta />
			</main>
			<Footer />
		</div>
	);
}
