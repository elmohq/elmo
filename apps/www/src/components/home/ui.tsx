import { ArrowRight } from "lucide-react";
import { productFeatures } from "@/data/features";
import { titleCase } from "@/lib/format";

export function SectionHeading({
	title,
	lede,
	align = "left",
	as: Heading = "h2",
}: {
	title: React.ReactNode;
	lede?: React.ReactNode;
	align?: "left" | "center";
	as?: "h2" | "h3";
}) {
	const centered = align === "center";
	return (
		<div className={centered ? "mx-auto max-w-3xl text-center" : "max-w-2xl"}>
			<Heading className="text-[2rem] font-semibold leading-[1.1] tracking-[-0.03em] text-balance text-zinc-950 md:text-[2.75rem]">
				{title}
			</Heading>
			{lede ? (
				<p
					className={`mt-4 text-pretty text-base/7 text-zinc-600 md:text-lg/8 ${centered ? "mx-auto max-w-[54ch]" : "max-w-[56ch]"}`}
				>
					{lede}
				</p>
			) : null}
		</div>
	);
}

/** The frame every card on the page shares, so surfaces read as one system. */
export const CARD =
	"rounded-2xl bg-white shadow-[0_0_0_1px_rgb(24_24_27/0.07),0_1px_2px_rgb(24_24_27/0.04),0_16px_40px_-24px_rgb(24_24_27/0.16)]";

/** A text link to a feature page, labelled with the feature's name so the two never drift apart. */
export function FeatureLink({ slug, className = "" }: { slug: string; className?: string }) {
	const feature = productFeatures.find((f) => f.slug === slug);
	if (!feature) return null;
	return (
		<a
			href={`/features/${feature.slug}`}
			className={`group inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:text-blue-700 ${className}`}
		>
			{titleCase(feature.name)}
			<ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
		</a>
	);
}
