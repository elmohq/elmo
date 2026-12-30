import { Link } from "@tanstack/react-router";
import { Badge } from "@workspace/ui/components/badge";
import { ArrowRight, ExternalLink } from "lucide-react";
import {
	CATEGORY_LABELS,
	type Competitor,
	getComparisonSlug,
	getPopularityGrade,
	type TopPick,
} from "@/lib/competitors";

function ToolCard({ competitor, blurb }: { competitor: Competitor; blurb?: string }) {
	const grade = getPopularityGrade(competitor);
	return (
		<div className="flex flex-col rounded-md border border-zinc-200 bg-white p-5">
			<div className="flex items-start justify-between gap-3">
				<h3 className="font-semibold text-zinc-950">{competitor.name}</h3>
				{grade !== "N/A" && (
					<span className="font-mono text-[11px] uppercase tracking-[0.18em] text-zinc-400">{grade}</span>
				)}
			</div>
			<div className="mt-2 flex flex-wrap gap-1.5">
				<Badge variant="secondary">{CATEGORY_LABELS[competitor.category]}</Badge>
				{competitor.pricing?.hasFree && <Badge variant="secondary">Free tier</Badge>}
				{competitor.pricing?.startingPrice && (
					<Badge variant="secondary">From {competitor.pricing.startingPrice}</Badge>
				)}
			</div>
			<p className="mt-3 flex-1 text-sm leading-relaxed text-zinc-600">{blurb ?? competitor.tagline}</p>
			<div className="mt-4 flex items-center justify-between">
				<Link
					to="/ai-visibility-tools/$slug"
					params={{ slug: getComparisonSlug(competitor) }}
					className="inline-flex items-center gap-1 text-sm font-medium text-blue-700 hover:text-blue-900"
				>
					Compare with Elmo
					<ArrowRight className="h-3.5 w-3.5" />
				</Link>
				<a
					href={competitor.url}
					target="_blank"
					rel="noopener noreferrer nofollow"
					className="inline-flex items-center gap-1 text-sm text-zinc-500 hover:text-zinc-950"
					aria-label={`Visit ${competitor.name}`}
				>
					Visit
					<ExternalLink className="h-3 w-3" />
				</a>
			</div>
		</div>
	);
}

export function ToolGrid({ competitors, blurbs }: { competitors: Competitor[]; blurbs?: Record<string, string> }) {
	return (
		<div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
			{competitors.map((c) => (
				<ToolCard key={c.slug} competitor={c} blurb={blurbs?.[c.slug]} />
			))}
		</div>
	);
}

export function TopPicksTable({ picks }: { picks: TopPick[] }) {
	return (
		<div className="overflow-x-auto rounded-md border border-zinc-200">
			<table className="w-full text-left text-sm">
				<thead className="bg-zinc-50 text-zinc-950">
					<tr>
						<th scope="col" className="w-10 px-4 py-3 font-semibold">
							#
						</th>
						<th scope="col" className="px-4 py-3 font-semibold">
							Tool
						</th>
						<th scope="col" className="px-4 py-3 font-semibold">
							Starting Price
						</th>
						<th scope="col" className="px-4 py-3 font-semibold">
							Best For
						</th>
					</tr>
				</thead>
				<tbody className="divide-y divide-zinc-200">
					{picks.map((pick, index) => (
						<tr key={pick.name}>
							<td className="px-4 py-3 font-mono text-xs text-zinc-400">{index + 1}</td>
							<td className="px-4 py-3 font-medium whitespace-nowrap text-zinc-950">
								{pick.competitor ? (
									<Link
										to="/ai-visibility-tools/$slug"
										params={{ slug: getComparisonSlug(pick.competitor) }}
										className="hover:text-blue-700 hover:underline"
									>
										{pick.name}
									</Link>
								) : (
									pick.name
								)}
							</td>
							<td className="px-4 py-3 text-zinc-600">{pick.price}</td>
							<td className="px-4 py-3 text-zinc-600">{pick.fit}</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}
