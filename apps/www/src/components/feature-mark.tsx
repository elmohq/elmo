import { Check, Minus, X } from "lucide-react";

/**
 * Lucide icons are aria-hidden, so without the text a feature table reads to
 * crawlers, answer engines, and screen readers as feature names with no answers.
 */
export function FeatureMark({ has, declined = false }: { has: boolean; declined?: boolean }) {
	if (has) {
		return (
			<>
				<Check className="mx-auto h-4 w-4 text-blue-600" />
				<span className="sr-only">Yes</span>
			</>
		);
	}
	if (declined) {
		return (
			<span title="Left out on purpose">
				<Minus className="mx-auto h-4 w-4 text-zinc-400" />
				<span className="sr-only">Left out on purpose</span>
			</span>
		);
	}
	return (
		<>
			<X className="mx-auto h-4 w-4 text-zinc-300" />
			<span className="sr-only">No</span>
		</>
	);
}
