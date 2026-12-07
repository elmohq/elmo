import { COUNTRIES, LANGUAGES } from "@workspace/config/markets";
import { CountryFlag } from "@workspace/ui/brand/country-flag";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@workspace/ui/components/select";
import { cn } from "@workspace/ui/lib/utils";
import { countryName, languageName, sortedByName } from "@/lib/market-names";
import { type MarketSupport, promptCost } from "@/lib/market-support";
import { m } from "@/paraglide/messages.js";
import { getLocale } from "@/paraglide/runtime.js";

export function CountryLabel({
	country,
	abbreviated = false,
	className,
}: {
	country: string;
	abbreviated?: boolean;
	className?: string;
}) {
	return (
		<span
			className={cn("flex min-w-0 items-center gap-2", className)}
			title={abbreviated ? countryName(country) : undefined}
		>
			<CountryFlag country={country} />
			<span className="truncate">{abbreviated ? country : countryName(country)}</span>
		</span>
	);
}

export function CountrySelect({
	value,
	onChange,
	defaultCountry,
	id,
	disabled,
	abbreviated,
	className,
}: {
	value: string | null;
	onChange: (country: string | null) => void;
	defaultCountry?: string;
	id?: string;
	disabled?: boolean;
	abbreviated?: boolean;
	className?: string;
}) {
	return (
		<Select
			value={value ?? defaultCountry}
			onValueChange={(next) => onChange(next === defaultCountry ? null : (next as string))}
			disabled={disabled}
		>
			<SelectTrigger
				id={id}
				size="sm"
				aria-label={id ? undefined : m.common_country()}
				className={cn("w-full", className)}
			>
				<SelectValue>{(selected: string) => <CountryLabel country={selected} abbreviated={abbreviated} />}</SelectValue>
			</SelectTrigger>
			<SelectContent align="start">
				{sortedByName(COUNTRIES, countryName).map((country) => (
					<SelectItem key={country.code} value={country.code}>
						<CountryLabel country={country.code} />
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}

export function LanguageSelect({
	value,
	onChange,
	disabled,
	className,
}: {
	value: string;
	onChange: (language: string) => void;
	disabled?: boolean;
	className?: string;
}) {
	return (
		<Select
			items={Object.fromEntries(LANGUAGES.map((language) => [language.code, languageName(language.code)]))}
			value={value}
			onValueChange={(next) => onChange(next as string)}
			disabled={disabled}
		>
			<SelectTrigger size="sm" aria-label={m.common_language()} className={cn("w-full", className)}>
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				{sortedByName(LANGUAGES, languageName).map((language) => (
					<SelectItem key={language.code} value={language.code}>
						{languageName(language.code)}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}

function formatMonthlyUsd(amount: number): string {
	return amount < 100 ? `$${amount.toFixed(2)}` : `$${Math.round(amount).toLocaleString(getLocale())}`;
}

export function describePromptCost(support: MarketSupport): string {
	if (support.promptAllowance) {
		const { used, max } = support.promptAllowance;
		return m.country_picker_each_prompt_uses_one_of_your({ max, used });
	}
	const cost = promptCost(support);
	const models = support.targets.length;
	const calls = Number.isInteger(cost.callsPerDay) ? cost.callsPerDay : Number(cost.callsPerDay.toFixed(1));
	return cost.monthlyUsd === null
		? m.country_picker_each_prompt_runs_on_models({ models, calls })
		: m.country_picker_each_prompt_runs_on_models_priced({ models, calls, amount: formatMonthlyUsd(cost.monthlyUsd) });
}
