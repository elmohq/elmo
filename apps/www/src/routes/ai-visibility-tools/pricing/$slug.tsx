import { createFileRoute, notFound } from "@tanstack/react-router";
import { cloudAppUrl, demoSiteUrl } from "@workspace/config/referrals";
import { buttonVariants } from "@workspace/ui/components/button";
import { ArrowRight } from "lucide-react";
import {
	DirectoryBackLink,
	DirectorySection,
	FeatureExplainerSections,
	LinkedText,
} from "@/components/directory-shell";
import { Faq } from "@/components/faq";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
import { PriceListTable } from "@/components/price-tables";
import {
	alternativesPath,
	costPerAnswerRows,
	elmoComparisonPath,
	getPricingPage,
	type PricingPage,
	type PricingTable,
	pricingPagePath,
} from "@/lib/competitors";
import { externalRel } from "@/lib/external-link";
import { breadcrumbJsonLd, canonicalUrl, faqJsonLd, ogMeta } from "@/lib/seo";

export const Route = createFileRoute("/ai-visibility-tools/pricing/$slug")({
	loader: ({ params }) => {
		const page = getPricingPage(params.slug);
		if (!page) throw notFound();
		return page;
	},
	head: ({ loaderData }) => {
		if (!loaderData) return {};
		const { title, description, faqs, competitor: c } = loaderData;
		const path = pricingPagePath(c);
		return {
			meta: [{ title }, { name: "description", content: description }, ...ogMeta({ title, description, path })],
			links: [{ rel: "canonical", href: canonicalUrl(path) }],
			scripts: [
				breadcrumbJsonLd([
					{ name: "Home", path: "/" },
					{ name: "AI Visibility Tool Directory", path: "/ai-visibility-tools" },
					{ name: `${c.name} pricing`, path },
				]),
				faqJsonLd(faqs, { path, dateModified: c.plans?.checkedAt }),
			],
		};
	},
	component: PricingPageView,
});

const FROM = "marketing-page-cta";
const LINK = "text-zinc-950 underline underline-offset-2 hover:text-blue-600";
const TH = "px-4 py-3 text-left font-semibold text-zinc-950";
const TD = "px-4 py-3 align-top text-zinc-600";

function CopyTable({ table, minWidth = "min-w-[32rem]" }: { table: PricingTable; minWidth?: string }) {
	const [corner, ...columns] = table.head;
	return (
		<div className="overflow-x-auto rounded-md border border-zinc-200">
			<table className={`w-full ${minWidth} text-sm`}>
				<thead className="bg-zinc-50">
					<tr>
						<th scope="col" className={TH}>
							{corner || <span className="sr-only">Detail</span>}
						</th>
						{columns.map((column) => (
							<th key={column} scope="col" className={TH}>
								{column}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{table.rows.map(([label, ...cells]) => (
						<tr key={label} className="border-t border-zinc-200">
							<th scope="row" className="px-4 py-3 text-left align-top font-medium text-zinc-950">
								{label}
							</th>
							{cells.map((cell, i) => (
								<td key={`${label}-${columns[i]}`} className={TD}>
									{cell || "—"}
								</td>
							))}
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}

function CostPerAnswer({ page }: { page: PricingPage }) {
	const rows = costPerAnswerRows(page.competitor);
	if (rows.length === 0 || !page.costPerAnswerIntro) return null;
	return (
		<DirectorySection title="What You Pay per Answer">
			<p className="mb-8 max-w-3xl leading-relaxed text-zinc-600">{page.costPerAnswerIntro}</p>
			<CopyTable
				minWidth="min-w-[40rem]"
				table={{
					head: ["Plan", "Price", "Answers a Month", "Cost per Answer"],
					rows: rows.map((row) => [row.plan, row.price, row.answers, row.cost]),
				}}
			/>
		</DirectorySection>
	);
}

function PricingPageView() {
	const page = Route.useLoaderData() as PricingPage;
	const c = page.competitor;
	const cloudUrl = cloudAppUrl(FROM);
	const demoUrl = demoSiteUrl(FROM);
	return (
		<div className="min-h-screen">
			<Navbar />
			<main>
				<DirectoryBackLink />
				<section className="border-b border-zinc-200 bg-white py-12 lg:py-20">
					<div className="mx-auto max-w-6xl px-4 md:px-6">
						<h1 className="font-heading text-4xl text-balance text-zinc-950 md:text-5xl">{c.name} Pricing</h1>
						<p className="mt-4 max-w-3xl text-lg text-balance text-zinc-600">
							<strong className="font-semibold text-zinc-950">Short answer:</strong> {page.shortAnswer}
						</p>
						<p className="mt-6 max-w-3xl text-sm text-zinc-500">
							<LinkedText text={page.byline} />
						</p>
					</div>
				</section>

				<DirectorySection title={`${c.name} Plans in ${c.plans?.checkedAt.slice(0, 4)}`}>
					<CopyTable table={page.plans} />
					{page.plansNote ? <p className="mt-6 max-w-3xl text-sm text-zinc-600">{page.plansNote}</p> : null}
				</DirectorySection>

				<FeatureExplainerSections explainer={{ sections: page.sections, faqs: [] }} />

				<CostPerAnswer page={page} />

				{page.laterSections.length > 0 ? (
					<FeatureExplainerSections explainer={{ sections: page.laterSections, faqs: [] }} />
				) : null}

				<DirectorySection title={`${c.name} vs Elmo on Price`}>
					<CopyTable table={page.vs} />
					{page.vsNote ? <p className="mt-6 max-w-3xl text-sm leading-relaxed text-zinc-600">{page.vsNote}</p> : null}
					<div className="mt-6 flex flex-wrap gap-3">
						<a href="/pricing" className={buttonVariants({ size: "sm" })}>
							See Elmo Pricing
						</a>
						<a href={elmoComparisonPath(c)} className={buttonVariants({ variant: "outline", size: "sm" })}>
							Elmo vs {c.name}
							<ArrowRight className="h-3.5 w-3.5" />
						</a>
					</div>
				</DirectorySection>

				{page.alternativeTools.length > 0 ? (
					<DirectorySection title={page.alternatives.heading}>
						<PriceListTable tools={page.alternativeTools} />
						<p className="mt-6 text-zinc-600">
							See the full list on{" "}
							<a className={LINK} href={alternativesPath(c)}>
								{c.name} alternatives
							</a>
							.
						</p>
					</DirectorySection>
				) : null}

				<Faq items={page.faqs} />

				<section className="border-b border-zinc-200 bg-white py-16 lg:py-24">
					<div className="mx-auto max-w-3xl px-4 text-center md:px-6">
						<h2 className="font-heading text-3xl text-zinc-950 md:text-4xl">{page.closing.heading}</h2>
						<p className="mx-auto mt-4 max-w-xl text-lg text-balance text-zinc-600">{page.closing.body}</p>
						<div className="mt-8 flex flex-wrap justify-center gap-3">
							<a href={cloudUrl} className={buttonVariants({ size: "sm" })}>
								Get Started
							</a>
							{page.closing.secondary === "deploy" ? (
								<a href="/docs/getting-started" className={buttonVariants({ variant: "outline", size: "sm" })}>
									Deploy Elmo
								</a>
							) : (
								<a
									href={demoUrl}
									target="_blank"
									rel={externalRel(demoUrl)}
									className={buttonVariants({ variant: "outline", size: "sm" })}
								>
									Try the Live Demo
								</a>
							)}
						</div>
					</div>
				</section>
			</main>
			<Footer />
		</div>
	);
}
