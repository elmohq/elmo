import { Scale } from "lucide-react";
import { COPILOT_TERMS_URL, type Competitor, getCopilotRisk } from "@/lib/competitors";

export function CopilotRiskNotice({ tools, className = "" }: { tools: Competitor[]; className?: string }) {
	const risk = getCopilotRisk(tools);
	if (!risk) return null;
	return (
		<div className={`max-w-3xl border-l-2 border-amber-500 pl-4 ${className}`}>
			<p className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.18em] text-amber-700">
				<Scale className="h-3.5 w-3.5" />
				Legal Risk
			</p>
			<p className="mt-1 font-medium text-balance text-zinc-950">{risk.heading}</p>
			<p className="mt-1 text-sm text-zinc-600">
				{risk.body}{" "}
				<a href={COPILOT_TERMS_URL} target="_blank" rel="noopener noreferrer" className="text-blue-700 hover:underline">
					Read the terms
				</a>
			</p>
		</div>
	);
}
