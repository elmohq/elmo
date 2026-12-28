import { Link } from "@tanstack/react-router";
import { buttonVariants } from "@workspace/ui/components/button";
import { useState } from "react";
import {
	CATEGORY_LABELS,
	type Competitor,
	type CompetitorCategory,
	directoryCompetitors,
	ELMO_FEATURES,
	elmoDeclines,
	FEATURE_CATEGORIES,
	type FeatureKey,
	getComparisonSlug,
	getFeatureLabel,
	getPopularityGrade,
} from "@/lib/competitors";
import { CloudOrSelfHost } from "./cloud-cta";
import { FeatureMark } from "./feature-mark";

export const DIRECTORY_HEADING = `AI Visibility Tools Directory: ${directoryCompetitors.length} Tools Compared`;

export function CompetitorDirectory() {
	const [selectedCategory, setSelectedCategory] = useState<CompetitorCategory | "all">("all");

	const filteredCompetitors = directoryCompetitors.filter(
		(c) => selectedCategory === "all" || c.category === selectedCategory,
	);

	const categories = [...new Set(directoryCompetitors.map((c) => c.category))];

	return (
		<>
			{/* Hero */}
			<section className="relative overflow-hidden border-b border-zinc-200 bg-white py-16 lg:py-28">
				<div
					aria-hidden="true"
					className="pointer-events-none absolute inset-0 [background-image:linear-gradient(to_right,rgb(0_0_0/0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgb(0_0_0/0.04)_1px,transparent_1px)] [background-size:48px_48px] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]"
				/>
				<div className="relative mx-auto max-w-6xl px-4 md:px-6">
					<h1 className="font-heading text-4xl text-balance text-zinc-950 md:text-5xl lg:text-6xl">
						{DIRECTORY_HEADING}
					</h1>
					<p className="mt-6 max-w-3xl text-lg text-balance text-zinc-600 md:text-xl">
						Every AI visibility tool, AEO platform, LLM visibility tracker and GEO tool in one place. Compare engine
						coverage, features and pricing, and find the right platform for your team.
					</p>
					<p className="mt-4 max-w-3xl text-base text-zinc-600">
						Want a shortlist instead of the full field? Read our picks for the{" "}
						<a
							href="/blog/best-ai-visibility-tools"
							className="text-zinc-950 underline underline-offset-2 hover:text-blue-600"
						>
							best AI visibility tools
						</a>
						.
					</p>
				</div>
			</section>

			{/* Category Filters */}
			<section className="border-b border-zinc-200 bg-white pb-6 pt-6">
				<div className="mx-auto max-w-6xl px-4 md:px-6">
					<div className="flex flex-wrap gap-2">
						<button
							type="button"
							onClick={() => setSelectedCategory("all")}
							className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
								selectedCategory === "all" ? "bg-zinc-950 text-white" : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
							}`}
						>
							All
						</button>
						{categories.map((cat) => (
							<button
								type="button"
								key={cat}
								onClick={() => setSelectedCategory(cat)}
								className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
									selectedCategory === cat ? "bg-zinc-950 text-white" : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
								}`}
							>
								{CATEGORY_LABELS[cat]}
							</button>
						))}
					</div>
				</div>
			</section>

			{/* Feature Matrix */}
			<section className="border-b border-zinc-200 bg-white py-12 lg:py-16">
				<div className="mx-auto max-w-6xl px-4 md:px-6">
					<h2 className="mb-8 text-lg font-semibold text-zinc-950">{filteredCompetitors.length} tools</h2>
					<FeatureMatrix competitors={filteredCompetitors} />
				</div>
			</section>

			{/* Elmo CTA */}
			<section className="border-b border-zinc-200 bg-white py-16 lg:py-24">
				<div className="mx-auto max-w-3xl px-4 text-center md:px-6">
					<h2 className="font-heading text-3xl text-zinc-950 md:text-4xl">Why teams choose Elmo</h2>
					<p className="mx-auto mt-4 max-w-xl text-lg text-balance text-zinc-600">
						Open source and transparent, in our cloud or on your own servers. Track AI visibility without vendor lock-in
						or inflated pricing.
					</p>
					<div className="mt-6 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
						<CloudOrSelfHost from="marketing-cta" />
						<a
							href="https://github.com/elmohq/elmo"
							target="_blank"
							rel="noopener noreferrer"
							className={buttonVariants({ variant: "outline", size: "sm" })}
						>
							View on GitHub
						</a>
					</div>
				</div>
			</section>
		</>
	);
}

function CompetitorHeader({ competitor }: { competitor: Competitor }) {
	return (
		<Link
			to="/ai-visibility-tools/$slug"
			params={{ slug: getComparisonSlug(competitor) }}
			className="block text-[11px] leading-tight text-zinc-500 hover:text-zinc-950 hover:underline"
		>
			{competitor.name}
		</Link>
	);
}

// Inline icons in thousands of cells pushed the page's HTML past what crawlers will read.
function MatrixIconSymbols() {
	return (
		<svg aria-hidden="true" className="absolute size-0">
			<symbol
				id="matrix-yes"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				strokeWidth="2"
				strokeLinecap="round"
				strokeLinejoin="round"
			>
				<path d="M20 6 9 17l-5-5" />
			</symbol>
			<symbol
				id="matrix-no"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				strokeWidth="2"
				strokeLinecap="round"
				strokeLinejoin="round"
			>
				<path d="M18 6 6 18M6 6l12 12" />
			</symbol>
		</svg>
	);
}

function MatrixMark({ has }: { has: boolean }) {
	return (
		<>
			<svg aria-hidden="true" className={has ? "text-blue-600" : "text-zinc-300"}>
				<use href={has ? "#matrix-yes" : "#matrix-no"} />
			</svg>
			<span className="sr-only">{has ? "Yes" : "No"}</span>
		</>
	);
}

function FeatureMatrix({ competitors: items }: { competitors: Competitor[] }) {
	const stickyCell = "sticky left-0 z-10 bg-white shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]";

	return (
		// relative: the cells' sr-only labels are absolutely positioned, and without a
		// containing block here they stretch the whole page instead of this scroller.
		<div className="relative overflow-x-auto">
			<MatrixIconSymbols />
			<table className="w-full min-w-[800px] text-sm [&_td>svg]:mx-auto [&_td>svg]:size-4">
				<thead>
					<tr className="border-b border-zinc-200">
						<th className={`${stickyCell} py-3 pr-4 text-left font-semibold text-zinc-950`}>Feature</th>
						<th className="border-x border-zinc-200 bg-blue-50 px-2 py-3 text-center font-semibold text-zinc-950">
							Elmo
						</th>
						{items.map((c) => (
							<th key={c.slug} className="px-2 py-3 text-center font-normal">
								<CompetitorHeader competitor={c} />
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{Object.entries(FEATURE_CATEGORIES).flatMap(([catKey, cat]) => [
						<tr key={`cat-${catKey}`}>
							<td
								className={`${stickyCell} bg-zinc-50! py-2 font-mono text-[11px] uppercase tracking-[0.18em] text-zinc-500`}
							>
								{cat.label}
							</td>
							<td colSpan={1 + items.length} className="bg-zinc-50 px-0 py-2" />
						</tr>,
						...Object.keys(cat.features)
							.filter((featureKey) => featureKey !== "copilot")
							.map((featureKey) => (
								<tr key={featureKey} className="border-b border-dashed border-zinc-200 last:border-solid">
									<td className={`${stickyCell} py-2 pr-4 text-xs text-zinc-600`}>
										{getFeatureLabel(featureKey as FeatureKey)}
									</td>
									<td className="border-x border-zinc-200 bg-blue-50 px-2 py-2">
										<FeatureMark
											has={ELMO_FEATURES[featureKey as FeatureKey] ?? false}
											declined={elmoDeclines(featureKey as FeatureKey)}
										/>
									</td>
									{items.map((c) => (
										<td key={c.slug} className="px-2 py-2">
											<MatrixMark has={c.features[featureKey as FeatureKey] ?? false} />
										</td>
									))}
								</tr>
							)),
					])}
					<tr className="border-t-2 border-zinc-200">
						<td className={`${stickyCell} py-2 pr-4 text-xs font-semibold text-zinc-950`}>Popularity</td>
						<td className="border-x border-zinc-200 bg-blue-50 px-2 py-2 text-center text-xs text-blue-600">♥︎</td>
						{items.map((c) => (
							<td key={c.slug} className="px-2 py-2 text-center text-xs tabular-nums text-zinc-600">
								{getPopularityGrade(c)}
							</td>
						))}
					</tr>
				</tbody>
			</table>
		</div>
	);
}
