import { useLoaderData } from "@tanstack/react-router";
import { PLANS, type PlanKey } from "@workspace/config/plans";
import { ArrowRight, Star } from "lucide-react";
import { FeatureGraphic } from "@/components/features";
import { CustomerLogos } from "@/components/home/logos";
import { PEOPLE } from "@/components/home/reviews";
import { CARD, SectionHeading } from "@/components/home/ui";
import type { ProductFeature } from "@/data/features";
import { formatStarCount } from "@/lib/github-stars";

const TABLE_HEAD = "border-b border-zinc-200 py-3 pr-4 text-left text-sm font-semibold text-zinc-950";
const TABLE_CELL = "border-b border-zinc-100 py-3 pr-4 align-top text-pretty text-[15px]/6 text-zinc-600";

export function ProofStrip({ feature }: { feature: ProductFeature }) {
	const rootData = useLoaderData({ from: "__root__" });
	const stars = rootData?.githubStars ?? 0;
	const person = PEOPLE[feature.quote];
	return (
		<section aria-labelledby="feature-proof" className="border-t border-zinc-200/80 bg-white">
			<div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 md:px-6 lg:grid-cols-12 lg:items-center lg:gap-12">
				<div className="lg:col-span-6">
					<h2 id="feature-proof" className="text-xl font-semibold tracking-[-0.02em] text-zinc-950">
						Used by 300+ brands
						{stars > 0 ? (
							<span className="ml-3 inline-flex items-center gap-1 align-middle text-sm font-medium text-zinc-500">
								<Star className="size-3.5" aria-hidden="true" />
								{formatStarCount(stars)} GitHub stars
							</span>
						) : null}
					</h2>
					<CustomerLogos className="mt-8 justify-items-start" />
				</div>
				<figure className={`p-6 lg:col-span-6 ${CARD}`}>
					<blockquote className="text-pretty text-[16px]/7 tracking-[-0.01em] text-zinc-950">
						“{person.quote}”
					</blockquote>
					<figcaption className="mt-4 text-sm text-zinc-500">
						<span className="font-semibold text-zinc-950">{person.name}</span>
						{person.role ? `, ${person.role}` : null}
					</figcaption>
				</figure>
			</div>
		</section>
	);
}

export function ExplainedSections({ feature }: { feature: ProductFeature }) {
	if (!feature.sections) return null;
	return (
		<section className="border-t border-zinc-200/80 bg-white">
			<div className="mx-auto max-w-6xl space-y-20 px-4 py-20 md:px-6 lg:space-y-24 lg:py-24">
				{feature.sectionsHeading ? <SectionHeading title={feature.sectionsHeading} /> : null}
				{feature.sections.map((section, i) => (
					<div key={section.heading} className="grid gap-10 lg:grid-cols-12 lg:items-center lg:gap-12">
						<div className={`lg:col-span-5 ${i % 2 ? "lg:order-last" : ""}`}>
							<h2 className="text-2xl font-semibold tracking-[-0.02em] text-balance text-zinc-950 md:text-3xl">
								{section.heading}
							</h2>
							<p className="mt-4 text-pretty text-[17px]/7 text-zinc-600">{section.text}</p>
							{section.link ? (
								<a
									href={section.link.href}
									className="group mt-4 inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:text-blue-700"
								>
									{section.link.text}
									<ArrowRight
										className="size-3.5 transition-transform group-hover:translate-x-0.5"
										aria-hidden="true"
									/>
								</a>
							) : null}
						</div>
						<div className="lg:col-span-7">
							<FeatureGraphic graphic={section.graphic} />
						</div>
					</div>
				))}
				{feature.sectionsFootnote ? (
					<p className="text-pretty text-[17px]/7 text-zinc-600">{feature.sectionsFootnote}</p>
				) : null}
			</div>
		</section>
	);
}

/** The measures a feature reports, as one line each, when explained sections already carry the main ones. */
export function MetricLines({ feature }: { feature: ProductFeature }) {
	if (feature.metrics.length === 0) return null;
	return (
		<section className="border-t border-zinc-200/80 bg-zinc-50/70">
			<div className="mx-auto max-w-6xl px-4 py-16 md:px-6 lg:py-20">
				<h2 className="text-2xl font-semibold tracking-[-0.02em] text-zinc-950">Also in This View</h2>
				<dl className="mt-6 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
					{feature.metrics.map((m) => (
						<div key={m.term} className="border-t border-zinc-200 py-4">
							<dt className="font-semibold text-zinc-950">{m.term}</dt>
							<dd className="mt-1 text-pretty text-[15px]/6 text-zinc-600">{m.definition}</dd>
						</div>
					))}
				</dl>
			</div>
		</section>
	);
}

export function Notes({ feature }: { feature: ProductFeature }) {
	if (!feature.notes) return null;
	return (
		<>
			{feature.notes.map((note) => (
				<section key={note.heading} className="border-t border-zinc-200/80 bg-white">
					<div className="mx-auto grid max-w-6xl gap-8 px-4 py-16 md:px-6 lg:grid-cols-12 lg:gap-12 lg:py-20">
						<div className="lg:col-span-4">
							<h2 className="text-2xl font-semibold tracking-[-0.02em] text-balance text-zinc-950">{note.heading}</h2>
						</div>
						<div className="space-y-4 lg:col-span-8">
							{note.paragraphs?.map((p) => (
								<p key={p} className="text-pretty text-[17px]/7 text-zinc-600">
									{p}
								</p>
							))}
							{note.list ? (
								<ul className="list-disc space-y-2 pl-5 text-pretty text-[17px]/7 text-zinc-600 marker:text-zinc-400">
									{note.list.map((item) => (
										<li key={item}>{item}</li>
									))}
								</ul>
							) : null}
							{note.points ? (
								<dl className="grid gap-x-10 sm:grid-cols-2">
									{note.points.map((point) => (
										<div key={point.name} className="border-t border-zinc-200 py-4">
											<dt className="font-semibold text-zinc-950">{point.name}</dt>
											<dd className="mt-1 text-pretty text-[15px]/6 text-zinc-600">{point.text}</dd>
										</div>
									))}
								</dl>
							) : null}
						</div>
					</div>
				</section>
			))}
		</>
	);
}

export function WorkedExample({ feature }: { feature: ProductFeature }) {
	const example = feature.example;
	if (!example) return null;
	return (
		<section className="border-t border-zinc-200/80 bg-zinc-50/70">
			<div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 md:px-6 lg:grid-cols-12 lg:gap-12 lg:py-24">
				<div className="lg:col-span-5">
					<SectionHeading title={example.heading} />
					<p className="mt-4 text-pretty text-[17px]/7 text-zinc-600">{example.intro}</p>
				</div>
				<div className={`p-6 md:p-8 lg:col-span-7 ${CARD}`}>
					<dl className="divide-y divide-zinc-100">
						{example.rows.map((row) => (
							<div key={row.label} className="grid gap-1 py-3 sm:grid-cols-3 sm:gap-4">
								<dt className="text-sm font-medium text-zinc-500">{row.label}</dt>
								<dd className="text-pretty text-[15px]/6 text-zinc-950 sm:col-span-2">{row.value}</dd>
							</div>
						))}
					</dl>
					<p className="mt-4 rounded-md bg-blue-50 px-4 py-3 text-pretty text-[15px]/6 font-medium text-blue-900">
						{example.result}
					</p>
				</div>
			</div>
		</section>
	);
}

export function Outcomes({ feature }: { feature: ProductFeature }) {
	if (!feature.outcomes) return null;
	return (
		<section className="border-t border-zinc-200/80 bg-white">
			<div className="mx-auto max-w-6xl px-4 py-20 md:px-6 lg:py-24">
				<SectionHeading title="What to Do With What You See" />
				<div className="mt-8 overflow-x-auto">
					<table className="w-full min-w-[40rem] border-collapse">
						<thead>
							<tr>
								<th scope="col" className={TABLE_HEAD}>
									What you see
								</th>
								<th scope="col" className={TABLE_HEAD}>
									What it means
								</th>
								<th scope="col" className={TABLE_HEAD}>
									Next step
								</th>
							</tr>
						</thead>
						<tbody>
							{feature.outcomes.map((o) => (
								<tr key={o.see}>
									<th scope="row" className={`${TABLE_CELL} text-left font-medium text-zinc-950`}>
										{o.see}
									</th>
									<td className={TABLE_CELL}>{o.means}</td>
									<td className={TABLE_CELL}>{o.next}</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			</div>
		</section>
	);
}

function planPrice(plan: PlanKey) {
	return `$${PLANS[plan].monthlyPriceUsd}/mo`;
}

export function WaysToTrack({ feature }: { feature: ProductFeature }) {
	const columns = ["By hand", "Your own script", "Elmo Cloud", "Elmo self-hosted"];
	const rows: { label: string; cells: string[] }[] = [
		{
			label: "Cost",
			cells: [
				"Free",
				"API costs and your time",
				`From ${planPrice(feature.plan ?? "starter")}`,
				"Free, plus your own scraping and model costs",
			],
		},
		{ label: `Sees the real ${feature.appName ?? "AI apps"}`, cells: ["Yes", "No, the API only", "Yes", "Yes"] },
		{ label: "Runs on a schedule", cells: ["No", "If you build it", "Yes", "Yes"] },
		{ label: "Keeps history and competitors", cells: ["No", "If you build it", "Yes", "Yes"] },
	];
	return (
		<section className="border-t border-zinc-200/80 bg-zinc-50/70">
			<div className="mx-auto max-w-6xl px-4 py-20 md:px-6 lg:py-24">
				<SectionHeading title="Check by Hand, Write a Script, or Use Elmo" />
				<div className="mt-8 overflow-x-auto">
					<table className="w-full min-w-[44rem] border-collapse">
						<thead>
							<tr>
								<td className={TABLE_HEAD} />
								{columns.map((c) => (
									<th key={c} scope="col" className={TABLE_HEAD}>
										{c}
									</th>
								))}
							</tr>
						</thead>
						<tbody>
							{rows.map((row) => (
								<tr key={row.label}>
									<th scope="row" className={`${TABLE_CELL} text-left font-medium text-zinc-950`}>
										{row.label}
									</th>
									{row.cells.map((cell, i) => (
										<td key={columns[i]} className={TABLE_CELL}>
											{cell}
										</td>
									))}
								</tr>
							))}
						</tbody>
					</table>
				</div>
			</div>
		</section>
	);
}

export function PlanLine({ feature }: { feature: ProductFeature }) {
	const plan = feature.plan ?? "starter";
	const text =
		plan === "starter"
			? `Included in every plan, from ${planPrice(plan)}. Free if you self-host.`
			: `Included from the ${PLANS[plan].name} plan at ${planPrice(plan)}. Free if you self-host.`;
	return (
		<section className="border-t border-zinc-200/80 bg-white">
			<div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-10 md:px-6">
				<p className="text-pretty text-lg font-medium text-zinc-950">{text}</p>
				<a
					href="/pricing"
					className="group inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:text-blue-700"
				>
					See All Plans
					<ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
				</a>
			</div>
		</section>
	);
}

export function PlanTable({ feature }: { feature: ProductFeature }) {
	const table = feature.planTable;
	if (!table) return null;
	return (
		<section className="border-t border-zinc-200/80 bg-white">
			<div className="mx-auto max-w-6xl px-4 py-20 md:px-6 lg:py-24">
				<SectionHeading title={table.heading} />
				<div className="mt-8 overflow-x-auto">
					<table className="w-full min-w-[40rem] border-collapse">
						<thead>
							<tr>
								{table.columns.map((c) => (
									<th key={c} scope="col" className={TABLE_HEAD}>
										{c}
									</th>
								))}
							</tr>
						</thead>
						<tbody>
							{table.rows.map(([first, ...rest]) => (
								<tr key={first}>
									<th scope="row" className={`${TABLE_CELL} text-left font-medium text-zinc-950`}>
										{first}
									</th>
									{rest.map((cell, i) => (
										<td key={table.columns[i + 1]} className={TABLE_CELL}>
											{cell}
										</td>
									))}
								</tr>
							))}
						</tbody>
					</table>
				</div>
				<p className="mt-6 text-pretty text-[15px]/6 text-zinc-600">
					Every plan includes unlimited seats, the API, and the MCP server.{" "}
					<a href="/pricing" className="font-medium text-blue-600 hover:text-blue-700">
						See all plans
					</a>
					.
				</p>
			</div>
		</section>
	);
}
