import { IconInfoCircle } from "@tabler/icons-react";
import { useRouteContext } from "@tanstack/react-router";
import type { ClientConfig } from "@workspace/config/types";
import { Tooltip, TooltipContent, TooltipTrigger } from "@workspace/ui/components/tooltip";
import { m } from "@/paraglide/messages.js";

export function DemoModePill() {
	const context = useRouteContext({ strict: false }) as { clientConfig?: ClientConfig };
	const isReadOnly = context.clientConfig?.features.readOnly ?? false;

	if (!isReadOnly) return null;

	return (
		<Tooltip>
			<TooltipTrigger
				render={
					<span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-amber-700" />
				}
			>
				<IconInfoCircle className="size-3" />
				{m.demo_mode_pill_demo()}
			</TooltipTrigger>
			<TooltipContent>{m.demo_mode_pill_this_is_a_read_only_demo()}</TooltipContent>
		</Tooltip>
	);
}
