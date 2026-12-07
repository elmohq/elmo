import { COUNTRIES } from "@workspace/config/markets";
import { CountryFlag } from "@workspace/ui/brand/country-flag";

export function MarketCoverage() {
	return (
		<div className="grid gap-x-8 gap-y-5 rounded-2xl bg-white p-5 shadow-[0_0_0_1px_rgb(24_24_27/0.08),0_1px_2px_rgb(24_24_27/0.04)] sm:p-6 lg:grid-cols-12 lg:items-center">
			<div className="lg:col-span-5">
				<h3 className="text-lg font-semibold tracking-[-0.02em] text-balance text-zinc-950">
					Ask From {COUNTRIES.length} Countries, in Any Language
				</h3>
				<p className="mt-1.5 max-w-[52ch] text-pretty text-sm/6 text-zinc-600">
					Models get each prompt as you wrote it and answer in that language. Elmo can translate prompts into others
					too.
				</p>
			</div>
			<ul className="flex flex-wrap gap-2 lg:col-span-7" aria-label="Countries Elmo can ask prompts from">
				{COUNTRIES.map((country) => (
					<li key={country.code} title={country.name} className="flex">
						<CountryFlag country={country.code} className="h-4 w-6 rounded-[3px]" />
						<span className="sr-only">{country.name}</span>
					</li>
				))}
			</ul>
		</div>
	);
}
