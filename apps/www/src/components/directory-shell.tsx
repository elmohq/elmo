import { Link } from "@tanstack/react-router";
import { cloudAppUrl } from "@workspace/config/referrals";
import { buttonVariants } from "@workspace/ui/components/button";
import { ArrowLeft, ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import type {
	CompareExplainer,
	ElmoFeatureCard,
	ExplainerBlock,
	ExplainerTable,
	FeatureExplainer,
} from "@/lib/competitors";
import { SELF_HOST_LINK } from "@/lib/self-host-link";

const CLOUD_URL = cloudAppUrl("marketing-directory-card");
const TEXT_LINK = "text-zinc-950 underline underline-offset-2 hover:text-blue-600";

export function DirectoryBackLink({ label = "AI Visibility Tool Directory" }: { label?: string }) {
	return (
		<div className="mx-auto max-w-6xl px-4 pt-8 md:px-6">
			<Link
				to="/ai-visibility-tools"
				className="inline-flex items-center gap-1 text-sm text-zinc-500 transition-colors hover:text-zinc-950"
			>
				<ArrowLeft className="h-3 w-3" />
				{label}
			</Link>
		</div>
	);
}

/**
 * Page hero with an H1 and a lead "answer block" written to be
 * lifted verbatim into an AI answer. Mirrors the comparison page hero.
 */
export function DirectoryHero({
	title,
	summary,
	lead,
	children,
}: {
	title: string;
	summary?: ReactNode;
	lead: ReactNode;
	children?: ReactNode;
}) {
	return (
		<section className="border-b border-zinc-200 bg-white py-12 lg:py-20">
			<div className="mx-auto max-w-6xl px-4 md:px-6">
				<h1 className="font-heading text-4xl text-balance text-zinc-950 md:text-5xl">{title}</h1>
				{summary ? <div className="mt-8 max-w-3xl">{summary}</div> : null}
				<p className="mt-4 max-w-3xl text-lg text-balance text-zinc-600">{lead}</p>
				{children ? <div className="mt-8">{children}</div> : null}
			</div>
		</section>
	);
}

/**
 * The "Elmo: the open-source alternative" banner, surfaced high on a page right
 * under the hero. `pitch` is the page-specific paragraph; `comparison` points the
 * secondary button at the matching Elmo-vs comparison page.
 */
export function DirectoryElmoBanner({
	pitch,
	comparison,
	cloudSignUp = false,
}: {
	pitch: string;
	comparison: { slug: string; name: string };
	cloudSignUp?: boolean;
}) {
	return (
		<section className="border-b border-zinc-200 bg-zinc-50 py-10">
			<div className="mx-auto max-w-6xl px-4 md:px-6">
				<div className="rounded-md border border-blue-200 bg-blue-50/40 p-6">
					<h2 className="font-heading text-xl text-zinc-950">Elmo: the open-source alternative</h2>
					<p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-600">{pitch}</p>
					{cloudSignUp ? (
						<p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-600">
							Ready to try it?{" "}
							<a href={CLOUD_URL} className={TEXT_LINK}>
								Sign up to start using Elmo Cloud
							</a>
							, or see the{" "}
							<Link to="/ai-visibility-tools/$slug" params={{ slug: comparison.slug }} className={TEXT_LINK}>
								Elmo vs {comparison.name} head-to-head comparison
							</Link>
							.
						</p>
					) : null}
					<div className="mt-4 flex flex-wrap gap-3">
						<Link {...SELF_HOST_LINK} className={buttonVariants({ size: "sm" })}>
							Deploy Elmo
						</Link>
						{cloudSignUp ? null : (
							<Link
								to="/ai-visibility-tools/$slug"
								params={{ slug: comparison.slug }}
								className={buttonVariants({ variant: "outline", size: "sm" })}
							>
								Elmo vs {comparison.name}
								<ArrowRight className="h-3.5 w-3.5" />
							</Link>
						)}
					</div>
				</div>
			</div>
		</section>
	);
}

export function ElmoFeatureCardBanner({ card }: { card: ElmoFeatureCard }) {
	return (
		<div className="rounded-md border border-blue-200 bg-blue-50/40 p-6">
			<h2 className="font-heading text-xl text-zinc-950">{card.heading}</h2>
			<p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-600">
				<LinkedText text={card.pitch} />
			</p>
			<p className="mt-2 text-sm font-medium text-zinc-950">
				Elmo Cloud from ${card.monthlyPriceUsd}/mo, or free to self-host.{card.priceNote ? ` ${card.priceNote}` : null}
			</p>
			<div className="mt-4 flex flex-wrap items-center gap-4">
				<a href={CLOUD_URL} className={buttonVariants({ size: "sm" })}>
					Get Started
				</a>
				<span className="text-sm text-zinc-600">
					See Elmo's{" "}
					<a href={card.link.href} className="font-medium text-blue-700 underline-offset-2 hover:underline">
						{card.link.text}
					</a>
				</span>
			</div>
		</div>
	);
}

export function ElmoCta({ cloudSignUp = false, followUp }: { cloudSignUp?: boolean; followUp?: string }) {
	return (
		<section className="border-b border-zinc-200 bg-white py-16 lg:py-24">
			<div className="mx-auto max-w-3xl px-4 text-center md:px-6">
				<h2 className="font-heading text-3xl text-zinc-950 md:text-4xl">Ready to track your AI visibility?</h2>
				<p className="mx-auto mt-4 max-w-xl text-lg text-balance text-zinc-600">
					{cloudSignUp ? (
						<>
							<a href={CLOUD_URL} className={TEXT_LINK}>
								Sign up to start using Elmo Cloud
							</a>
							. Elmo is open source, self-hosted, and free, and helps you monitor how AI search engines describe,
							mention, and cite your brand.
						</>
					) : (
						"Deploy Elmo in minutes and start monitoring how ChatGPT, Claude, and Google AI Overviews talk about your brand. Open source, self-hosted, free."
					)}
				</p>
				{followUp ? (
					<p className="mx-auto mt-4 max-w-xl text-balance text-zinc-600">
						<LinkedText text={followUp} />
					</p>
				) : null}
				<div className="mt-8 flex flex-wrap justify-center gap-3">
					{cloudSignUp ? null : (
						<Link {...SELF_HOST_LINK} className={buttonVariants({ size: "sm" })}>
							Deploy Elmo
						</Link>
					)}
					<a
						href="https://github.com/elmohq/elmo"
						target="_blank"
						rel="noopener noreferrer"
						className={buttonVariants({ variant: "outline", size: "sm" })}
					>
						{cloudSignUp ? "View Elmo on GitHub" : "View on GitHub"}
					</a>
				</div>
			</div>
		</section>
	);
}

export function DirectorySection({ title, id, children }: { title?: string; id?: string; children: ReactNode }) {
	return (
		<section id={id} className="scroll-mt-16 border-b border-zinc-200 bg-white py-12">
			<div className="mx-auto max-w-6xl px-4 md:px-6">
				{title ? <h2 className="font-heading mb-8 text-2xl text-zinc-950">{title}</h2> : null}
				{children}
			</div>
		</section>
	);
}

export function LinkedText({ text }: { text: string }) {
	const parts = text.split(/(\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*)/);
	return (
		<>
			{parts.map((part) => {
				const bold = part.match(/^\*\*([^*]+)\*\*$/);
				if (bold) {
					return (
						<strong key={part} className="font-semibold text-zinc-950">
							<LinkedText text={bold[1]} />
						</strong>
					);
				}
				const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
				if (!link) return part;
				const [, label, href] = link;
				const external = href.startsWith("http");
				return (
					<a
						key={`${href}-${label}`}
						href={href}
						{...(external ? { target: "_blank", rel: "noopener noreferrer nofollow" } : {})}
						className={TEXT_LINK}
					>
						{label}
					</a>
				);
			})}
		</>
	);
}

export function CompareExplainerSection({
	explainer,
}: {
	explainer: Pick<CompareExplainer, "heading" | "paragraphs">;
}) {
	return (
		<section className="border-b border-zinc-200 bg-white py-12">
			<div className="mx-auto max-w-3xl px-4 md:px-6">
				<h2 className="font-heading text-2xl text-zinc-950">{explainer.heading}</h2>
				{explainer.paragraphs.map((paragraph) => (
					<p key={paragraph} className="mt-4 leading-relaxed text-zinc-600">
						<LinkedText text={paragraph} />
					</p>
				))}
			</div>
		</section>
	);
}

function ExplainerTableBlock({ table }: { table: ExplainerTable }) {
	return (
		<div className="mt-4 overflow-x-auto rounded-md border border-zinc-200">
			<table className="w-full text-left text-sm">
				<thead className="bg-zinc-50 text-zinc-950">
					<tr>
						{table.columns.map((column) => (
							<th key={column} scope="col" className="px-4 py-3 font-semibold">
								{column}
							</th>
						))}
					</tr>
				</thead>
				<tbody className="divide-y divide-zinc-200">
					{table.rows.map((row) => (
						<tr key={row.join()}>
							{row.map((cell, index) => (
								<td
									key={table.columns[index]}
									className={index === 0 ? "px-4 py-3 font-medium text-zinc-950" : "px-4 py-3 text-zinc-600"}
								>
									<LinkedText text={cell} />
								</td>
							))}
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}

export function ExplainerBlocks({ blocks }: { blocks: ExplainerBlock[] }) {
	return blocks.map((block) => {
		if (typeof block === "string") {
			return (
				<p key={block} className="mt-4 leading-relaxed text-zinc-600">
					<LinkedText text={block} />
				</p>
			);
		}
		if (Array.isArray(block)) {
			return (
				<ul key={block.join()} className="mt-4 list-disc space-y-2 pl-5 leading-relaxed text-zinc-600">
					{block.map((item) => (
						<li key={item}>
							<LinkedText text={item} />
						</li>
					))}
				</ul>
			);
		}
		return <ExplainerTableBlock key={block.columns.join()} table={block} />;
	});
}

export function FeatureExplainerSections({ explainer }: { explainer: FeatureExplainer }) {
	return (
		<section className="border-b border-zinc-200 bg-white py-12">
			<div className="mx-auto max-w-3xl space-y-10 px-4 md:px-6">
				{explainer.sections.map((section) => (
					<div key={section.heading}>
						<h2 className="font-heading text-2xl text-zinc-950">{section.heading}</h2>
						<ExplainerBlocks blocks={section.blocks} />
					</div>
				))}
			</div>
		</section>
	);
}
