import { AlertTriangle } from "lucide-react";
import { COPILOT_TERMS_URL, type Competitor, getCopilotRisk } from "@/lib/competitors";

export function CopilotRiskNotice({ tools, className = "" }: { tools: Competitor[]; className?: string }) {
	const risk = getCopilotRisk(tools);
	if (!risk) return null;
	return (
		<div
			className={`max-w-3xl rounded-md border border-amber-500/30 bg-amber-50 px-4 py-3 text-sm text-amber-950 ${className}`}
		>
			<p className="flex items-start gap-2 font-medium">
				<AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
				{risk.heading}
			</p>
			<p className="mt-1 pl-6 leading-relaxed">
				{risk.body}{" "}
				<a
					href={COPILOT_TERMS_URL}
					target="_blank"
					rel="noopener noreferrer"
					className="text-amber-900 underline underline-offset-2 hover:text-amber-950"
				>
					Read Microsoft's terms
				</a>
				.
			</p>
		</div>
	);
}
