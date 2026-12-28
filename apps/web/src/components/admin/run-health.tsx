import { Card } from "@workspace/ui/components/card";
import { usePeriodicRender } from "@/hooks/use-periodic-render";
import { formatNumber, formatRelative } from "@/lib/admin/format";
import { m } from "@/paraglide/messages";
import type { AdminProviderHealth, AdminSystemHealth } from "@/server/admin-core";

const FAILURE_ALARM = 0.1;

export function RunHealth({ health: { queue, providers, lastCheckAt } }: { health: AdminSystemHealth }) {
	usePeriodicRender();
	return (
		<Card className="gap-4 py-5">
			<div className="flex flex-wrap items-baseline justify-between gap-x-4 px-6">
				<h2 className="font-semibold">{m.run_health()}</h2>
				<p className="text-xs text-muted-foreground">
					{queue
						? m.queue_summary({
								waiting: formatNumber(queue.waiting),
								running: formatNumber(queue.running),
								scheduled: formatNumber(queue.scheduled),
							})
						: m.queue_not_created()}
					{lastCheckAt && ` · ${m.schedules_checked({ ago: formatRelative(lastCheckAt) })}`}
				</p>
			</div>
			{providers.length === 0 ? (
				<p className="px-6 text-sm text-muted-foreground">{m.no_provider_calls()}</p>
			) : (
				<ul className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-x-8 gap-y-5 px-6">
					{providers.map((row) => (
						<Provider key={`${row.provider}|${row.model}|${row.webSearch}`} row={row} />
					))}
				</ul>
			)}
		</Card>
	);
}

function Provider({ row }: { row: AdminProviderHealth }) {
	const failed = row.failures / row.attempts;
	const alarming = failed >= FAILURE_ALARM;
	return (
		<li className="space-y-1.5">
			<div className="flex items-baseline justify-between gap-2 text-sm">
				<span className="truncate font-medium">{row.label}</span>
				<span className={`shrink-0 tabular-nums ${alarming ? "font-medium text-red-600" : "text-muted-foreground"}`}>
					{failed > 0 && failed < 0.005
						? m.under_one_percent_failed()
						: m.percent_failed({ percent: Math.round(failed * 100) })}
				</span>
			</div>
			<div className="flex h-1.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
				<div className="flex-1 bg-emerald-500" />
				<div className="bg-red-500" style={{ width: `${failed * 100}%` }} />
			</div>
			<p className="truncate text-xs text-muted-foreground">
				{m.provider_calls_today({ provider: row.provider, count: row.attempts, calls: formatNumber(row.attempts) })}
				{row.webSearch && ` · ${m.web_search()}`}
			</p>
		</li>
	);
}
