import { createFileRoute, notFound } from "@tanstack/react-router";
import { CLOUD_ENTRY_PRICE_USD } from "@workspace/config/plans";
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
import { ElmoVsTable, PriceListTable } from "@/components/price-tables";
import {
	alternativesPath,
	type CompetitorPlan,
	costPerAnswerRows,
	elmoComparisonPath,
	elmoPlanLine,
	getPricingPage,
	type PricingPage,
	pricingPagePath,
	pricingVsRows,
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

const PLAN_ROWS: { label: string; value: (plan: CompetitorPlan) => string | undefined }[] = [
	{ label: "Price a month", value: (p) => (p.monthlyUsd === undefined ? "Custom" : `$${p.monthlyUsd}`) },
	{ label: "Prompts", value: (p) => p.prompts },
	{ label: "AI models", value: (p) => p.engines },
	{ label: "How often prompts run", value: (p) => p.frequency },
	{ label: "AI answers a month", value: (p) => p.answersPerMonth?.toLocaleString("en-US") },
	{ label: "Projects", value: (p) => p.projects },
	{ label: "Countries", value: (p) => p.countries },
	{ label: "Users", value: (p) => p.users },
	{ label: "API access", value: (p) => (p.api ? "Yes" : "No") },
	{ label: "SSO", value: (p) => (p.sso ? "Yes" : "No") },
];

function PlansTable({ plans }: { plans: CompetitorPlan[] }) {
	const rows = PLAN_ROWS.filter((row) => plans.some((plan) => row.value(plan) !== undefined));
	return (
		<div className="overflow-x-auto rounded-md border border-zinc-200">
			<table className="w-full min-w-[32rem] text-sm">
				<thead className="bg-zinc-50">
					<tr>
						<th scope="col" className={TH}>
							<span className="sr-only">Plan detail</span>
						</th>
						{plans.map((plan) => (
							<th key={plan.name} scope="col" className={TH}>
								{plan.name}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{rows.map((row) => (
						<tr key={row.label} className="border-t border-zinc-200">
							<th scope="row" className="px-4 py-3 text-left align-top font-medium text-zinc-950">
								{row.label}
							</th>
							{plans.map((plan) => (
								<td key={plan.name} className={TD}>
									{row.value(plan) ?? "—"}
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
	if (rows.length === 0) return null;
	return (
		<DirectorySection title="What You Pay per Answer">
			<p className="mb-8 max-w-3xl leading-relaxed text-zinc-600">
				{page.competitor.name} counts AI answers: prompts times models times runs. Elmo's figures are the most a plan
				can store in a 30-day month, worked out the same way from its limits.
			</p>
			<div className="overflow-x-auto rounded-md border border-zinc-200">
				<table className="w-full min-w-[40rem] text-sm">
					<thead className="bg-zinc-50">
						<tr>
							<th scope="col" className={TH}>
								Plan
							</th>
							<th scope="col" className={TH}>
								Price
							</th>
							<th scope="col" className={TH}>
								Answers a Month
							</th>
							<th scope="col" className={TH}>
								Cost per Answer
							</th>
						</tr>
					</thead>
					<tbody>
						{rows.map((row) => (
							<tr key={row.plan} className="border-t border-zinc-200">
								<td className={`${TD} font-medium text-zinc-950`}>{row.plan}</td>
								<td className={TD}>{row.price}</td>
								<td className={TD}>{row.answers}</td>
								<td className={TD}>{row.cost}</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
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
					<PlansTable plans={c.plans?.list ?? []} />
				</DirectorySection>

				<FeatureExplainerSections explainer={{ sections: page.sections, faqs: [] }} />

				<CostPerAnswer page={page} />

				<DirectorySection title={`${c.name} vs Elmo on Price`}>
					<ElmoVsTable name={c.name} rows={pricingVsRows(c)} />
					<p className="mt-6 max-w-3xl text-sm leading-relaxed text-zinc-600">{elmoPlanLine()}</p>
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

				{page.alternatives.length > 0 ? (
					<DirectorySection title={`${c.name} Alternatives by Price`}>
						<PriceListTable tools={page.alternatives} />
						<p className="mt-6 text-zinc-600">
							See the full list, with who each tool fits, on{" "}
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
						<h2 className="font-heading text-3xl text-zinc-950 md:text-4xl">
							Track Your AI Visibility Without a Sales Call
						</h2>
						<p className="mx-auto mt-4 max-w-xl text-lg text-balance text-zinc-600">
							Plans start at ${CLOUD_ENTRY_PRICE_USD}/mo, or self-host for free.
						</p>
						<div className="mt-8 flex flex-wrap justify-center gap-3">
							<a href={cloudUrl} className={buttonVariants({ size: "sm" })}>
								Get Started
							</a>
							<a
								href={demoUrl}
								target="_blank"
								rel={externalRel(demoUrl)}
								className={buttonVariants({ variant: "outline", size: "sm" })}
							>
								Try the Live Demo
							</a>
						</div>
					</div>
				</section>
			</main>
			<Footer />
		</div>
	);
}
