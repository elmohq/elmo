import { Link } from "@tanstack/react-router";
import { COUNTRIES } from "@workspace/config/markets";
import { CountryFlag } from "@workspace/ui/brand/country-flag";
import { ArrowRight, Languages } from "lucide-react";
import { SectionHeading } from "./ui";

const LINK = "group inline-flex items-center gap-1 text-[15px] font-medium text-blue-600 hover:text-blue-700";

export function MarketCoverage() {
	return (
		<section className="border-t border-zinc-200/80 bg-white">
			<div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 md:px-6 lg:grid-cols-12 lg:items-center lg:gap-12 lg:py-20">
				<div className="lg:col-span-5">
					<SectionHeading
						title="Every market your customers search in."
						lede={`Ask each prompt from any of ${COUNTRIES.length} countries, in any language. Elmo can translate a prompt into the languages you track and keeps every version side by side.`}
					/>
					<div className="mt-6">
						<Link to="/docs/$" params={{ _splat: "user-guide/countries-and-languages" }} className={LINK}>
							See how countries and languages work
							<ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
						</Link>
					</div>
				</div>
				<div className="lg:col-span-7">
					<ul className="flex flex-wrap gap-1.5" aria-label="Countries Elmo can ask prompts from">
						{COUNTRIES.map((country) => (
							<li
								key={country.code}
								className="inline-flex h-8 items-center gap-2 rounded-lg bg-zinc-50 px-2.5 text-[13px] font-medium text-zinc-800 ring-1 ring-zinc-200/80"
							>
								<CountryFlag country={country.code} />
								{country.name}
							</li>
						))}
					</ul>
					<p className="mt-4 flex h-12 items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-300 px-4 text-[15px] font-medium text-zinc-700">
						<Languages className="size-[18px] shrink-0 text-zinc-500" strokeWidth={2.25} aria-hidden="true" />
						Prompts in Any Language
					</p>
				</div>
			</div>
		</section>
	);
}
