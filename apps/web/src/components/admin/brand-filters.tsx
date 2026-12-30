import { planDisplayName } from "@workspace/config/plans";
import { Input } from "@workspace/ui/components/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@workspace/ui/components/select";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { SEARCH_DEBOUNCE_MS } from "@/hooks/use-debounced-value";
import {
	ADMIN_PLAN_FILTERS,
	ADMIN_SEARCH_MAX_LENGTH,
	ADMIN_STATUS_GROUPS,
	type AdminPlanFilter,
	type AdminStatusGroup,
} from "@/lib/admin/brand-status";
import { formatNumber } from "@/lib/admin/format";
import { m } from "@/paraglide/messages";

const GROUP_LABELS: Record<AdminStatusGroup, () => string> = {
	attention: m.needs_attention,
	running: m.on_track,
	inactive: m.not_running,
};

export function StatusTabs({
	selected,
	counts,
	onSelect,
}: {
	selected: AdminStatusGroup | undefined;
	counts: Record<AdminStatusGroup, number> | undefined;
	onSelect: (group: AdminStatusGroup | undefined) => void;
}) {
	const all = counts && ADMIN_STATUS_GROUPS.reduce((sum, group) => sum + counts[group], 0);
	const tab = (group: AdminStatusGroup | undefined, label: ReactNode, count: number | undefined) => (
		<button
			key={group ?? "all"}
			type="button"
			aria-pressed={selected === group}
			onClick={() => onSelect(group)}
			className={`shrink-0 cursor-pointer whitespace-nowrap rounded px-3 py-1 text-sm ${
				selected === group ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground"
			}`}
		>
			{label}
			{count !== undefined && (
				<span
					className={`ml-1.5 text-xs tabular-nums ${group === "attention" && count > 0 ? "font-medium text-red-600" : "opacity-70"}`}
				>
					{formatNumber(count)}
				</span>
			)}
		</button>
	);
	return (
		<div className="flex max-w-full overflow-x-auto rounded-md bg-muted p-1">
			{tab(undefined, m.all(), all)}
			{ADMIN_STATUS_GROUPS.map((group) => tab(group, GROUP_LABELS[group](), counts?.[group]))}
		</div>
	);
}

export function SearchBox({ value, onSearch }: { value: string; onSearch: (term: string) => void }) {
	const [text, setText] = useState(value);
	const pending = useRef<ReturnType<typeof setTimeout>>(undefined);
	const sent = useRef(value);
	useEffect(() => () => clearTimeout(pending.current), []);
	useEffect(() => {
		if (value === sent.current) return;
		clearTimeout(pending.current);
		sent.current = value;
		setText(value);
	}, [value]);
	const search = (term: string) => {
		setText(term);
		clearTimeout(pending.current);
		pending.current = setTimeout(() => {
			sent.current = term;
			onSearch(term);
		}, SEARCH_DEBOUNCE_MS);
	};
	return (
		<Input
			type="search"
			maxLength={ADMIN_SEARCH_MAX_LENGTH}
			aria-label={m.search_brands_and_organizations()}
			placeholder={m.search_brands_and_organizations()}
			value={text}
			onChange={(event) => search(event.target.value)}
			className="h-9 w-full sm:w-72"
		/>
	);
}

const ALL_PLANS = "all";

export function PlanFilter({
	value,
	onChange,
}: {
	value: AdminPlanFilter | undefined;
	onChange: (plan: AdminPlanFilter | undefined) => void;
}) {
	const labelOf = (plan: string) => {
		const key = ADMIN_PLAN_FILTERS.find((option) => option === plan);
		if (!key) return m.all_plans();
		return key === "none" ? m.brand_status_no_plan() : planDisplayName(key);
	};
	return (
		<Select
			value={value ?? ALL_PLANS}
			onValueChange={(next) => onChange(ADMIN_PLAN_FILTERS.find((option) => option === next))}
		>
			<SelectTrigger aria-label={m.plan()} className="cursor-pointer">
				<SelectValue>{labelOf}</SelectValue>
			</SelectTrigger>
			<SelectContent>
				{[ALL_PLANS, ...ADMIN_PLAN_FILTERS].map((plan) => (
					<SelectItem key={plan} value={plan}>
						{labelOf(plan)}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}
