import { Check, Minus } from "lucide-react";
import type { ReactNode } from "react";
import {
	alternativesPath,
	type Competitor,
	ELMO_PRICE_FACTS,
	type ElmoVsRow,
	elmoComparisonPath,
	hasComparisonPage,
	hasPricingPage,
	pricingPagePath,
	startingPriceLabel,
} from "@/lib/competitors";

const LINK = "text-zinc-950 underline underline-offset-2 hover:text-blue-600";

function Table({ head, children }: { head: ReactNode; children: ReactNode }) {
	return (
		<div className="overflow-x-auto rounded-md border border-zinc-200">
			<table className="w-full min-w-[40rem] text-left text-sm">
				<thead className="bg-zinc-50">{head}</thead>
				<tbody>{children}</tbody>
			</table>
		</div>
	);
}

const TH = "px-4 py-3 font-semibold text-zinc-950";
const TD = "px-4 py-3 align-top text-zinc-600";
const ROW = "border-t border-zinc-200";

export function ElmoVsTable({ name, rows }: { name: string; rows: ElmoVsRow[] }) {
	return (
		<Table
			head={
				<tr>
					<th scope="col" className={TH}>
						<span className="sr-only">Feature</span>
					</th>
					<th scope="col" className={`${TH} text-blue-700`}>
						Elmo
					</th>
					<th scope="col" className={TH}>
						{name}
					</th>
				</tr>
			}
		>
			{rows.map((row) => (
				<tr key={row.label} className={ROW}>
					<th scope="row" className="px-4 py-3 align-top font-medium text-zinc-950">
						{row.label}
					</th>
					<td className={`${TD} text-zinc-900`}>
						<span className="flex items-start gap-2">
							<Check className="mt-0.5 size-4 shrink-0 text-blue-600" strokeWidth={2.5} aria-hidden="true" />
							{row.elmo}
						</span>
					</td>
					<td className={TD}>
						<span className="flex items-start gap-2">
							{row.competitorHas ? (
								<Check className="mt-0.5 size-4 shrink-0 text-zinc-400" strokeWidth={2.5} aria-hidden="true" />
							) : (
								<Minus className="mt-0.5 size-4 shrink-0 text-zinc-300" strokeWidth={2.5} aria-hidden="true" />
							)}
							{row.competitor}
						</span>
					</td>
				</tr>
			))}
		</Table>
	);
}

function ToolName({ tool }: { tool: Competitor }) {
	return hasComparisonPage(tool) ? (
		<a href={elmoComparisonPath(tool)} className={LINK}>
			{tool.name}
		</a>
	) : (
		<>{tool.name}</>
	);
}

function PriceCell({ tool }: { tool: Competitor }) {
	const label = startingPriceLabel(tool);
	return hasPricingPage(tool) ? (
		<a href={pricingPagePath(tool)} className={LINK}>
			{label}
		</a>
	) : (
		<>{label}</>
	);
}

/** Elmo first, then the tools in their ranked order, each with price, fit, and one drawback. */
export function RankedAlternativesTable({ tools }: { tools: Competitor[] }) {
	return (
		<Table
			head={
				<tr>
					<th scope="col" className={`${TH} w-10`}>
						#
					</th>
					<th scope="col" className={TH}>
						Tool
					</th>
					<th scope="col" className={TH}>
						Starts At
					</th>
					<th scope="col" className={TH}>
						Best For
					</th>
					<th scope="col" className={TH}>
						Watch Out For
					</th>
				</tr>
			}
		>
			<tr className={`${ROW} bg-blue-50/40`}>
				<td className={`${TD} tabular-nums`}>1</td>
				<td className={`${TD} font-medium text-zinc-950`}>
					<a href="/pricing" className={LINK}>
						Elmo
					</a>
				</td>
				<td className={TD}>{ELMO_PRICE_FACTS.startingPrice}</td>
				<td className={TD}>{ELMO_PRICE_FACTS.fit}</td>
				<td className={TD}>{ELMO_PRICE_FACTS.drawback}</td>
			</tr>
			{tools.map((tool, i) => (
				<tr key={tool.slug} className={ROW}>
					<td className={`${TD} tabular-nums`}>{i + 2}</td>
					<td className={`${TD} font-medium text-zinc-950`}>
						<ToolName tool={tool} />
					</td>
					<td className={TD}>
						<PriceCell tool={tool} />
					</td>
					<td className={TD}>{tool.fit ?? tool.tagline}</td>
					<td className={TD}>{tool.drawback ?? "—"}</td>
				</tr>
			))}
		</Table>
	);
}

export function PriceListTable({ tools }: { tools: Competitor[] }) {
	return (
		<Table
			head={
				<tr>
					<th scope="col" className={TH}>
						Tool
					</th>
					<th scope="col" className={TH}>
						Starts At
					</th>
				</tr>
			}
		>
			<tr className={ROW}>
				<td className={`${TD} font-medium text-zinc-950`}>Elmo</td>
				<td className={TD}>{ELMO_PRICE_FACTS.startingPrice}</td>
			</tr>
			{tools.map((tool) => (
				<tr key={tool.slug} className={ROW}>
					<td className={`${TD} font-medium text-zinc-950`}>
						<ToolName tool={tool} />
					</td>
					<td className={TD}>
						<PriceCell tool={tool} />
					</td>
				</tr>
			))}
		</Table>
	);
}

/** Elmo next to the tools buyers most often price it against, for the pricing page. */
export function RivalPriceTable({ tools }: { tools: Competitor[] }) {
	return (
		<Table
			head={
				<tr>
					<th scope="col" className={TH}>
						Tool
					</th>
					<th scope="col" className={TH}>
						Starts At
					</th>
					<th scope="col" className={TH}>
						Engines
					</th>
					<th scope="col" className={TH}>
						Runs a Day
					</th>
					<th scope="col" className={TH}>
						API
					</th>
				</tr>
			}
		>
			<tr className={`${ROW} bg-blue-50/40`}>
				<td className={`${TD} font-medium text-zinc-950`}>Elmo</td>
				<td className={TD}>{ELMO_PRICE_FACTS.startingPrice}</td>
				<td className={TD}>{ELMO_PRICE_FACTS.engines}</td>
				<td className={TD}>{ELMO_PRICE_FACTS.runs}</td>
				<td className={TD}>{ELMO_PRICE_FACTS.api}</td>
			</tr>
			{tools.map((tool) => (
				<tr key={tool.slug} className={ROW}>
					<td className={`${TD} font-medium text-zinc-950`}>
						{tool.name}
						<span className="mt-1 block text-xs font-normal">
							<a href={alternativesPath(tool)} className={LINK}>
								Alternatives
							</a>
							{hasPricingPage(tool) ? (
								<>
									{" · "}
									<a href={pricingPagePath(tool)} className={LINK}>
										Pricing
									</a>
								</>
							) : null}
						</span>
					</td>
					<td className={TD}>
						<PriceCell tool={tool} />
					</td>
					<td className={TD}>{tool.priceSummary?.engines ?? "—"}</td>
					<td className={TD}>{tool.priceSummary?.runs ?? "—"}</td>
					<td className={TD}>{tool.priceSummary?.api ?? "—"}</td>
				</tr>
			))}
		</Table>
	);
}
