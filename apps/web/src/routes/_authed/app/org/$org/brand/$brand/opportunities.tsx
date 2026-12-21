/**
 * The page renders a structured opportunities report. We assemble a deterministic
 * digest of the brand's tracked citation data (per-query standing vs the leading
 * competitor over 7d + 30d, citation difficulty, where answers are sourced, and
 * per-platform visibility) and make a single structured LLM completion (no web
 * search) to turn it into categorized opportunities. The report is cached
 * server-side and regenerated only when stale — see server/opportunities.ts.
 */

import { IconClock } from "@tabler/icons-react";
import { createFileRoute } from "@tanstack/react-router";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { Spinner } from "@workspace/ui/components/spinner";
import { OpportunitiesReport } from "@/components/opportunities-report";
import { PageHeader } from "@/components/page-header";
import { useBrandId } from "@/hooks/use-brand-id";
import { useOpportunities } from "@/hooks/use-opportunities";
import { pageHead } from "@/lib/route-head";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/opportunities")({
	staticData: { crumb: m.opportunities },
	head: pageHead({ description: m.ai_generated_opportunities_to }),
	component: OpportunitiesPage,
});

function OpportunitiesPage() {
	const brandId = useBrandId();
	const { data, isLoading, error } = useOpportunities(brandId);

	const infoContent = m.recommendations_based_on_your();

	let content: React.ReactNode;
	if (isLoading) {
		content = <LoadingState />;
	} else if (error) {
		content = <EmptyCard>{m.couldnt_generate_recommendations()}</EmptyCard>;
	} else if (!data || data.reason === "insufficient-data" || !data.report) {
		content = <EmptyCard>{m.we_need_bit_more()}</EmptyCard>;
	} else {
		content = <OpportunitiesReport report={data.report} />;
	}

	return (
		<PageHeader title={m.opportunities()} subtitle={m.what_to_create_pitch()} infoContent={infoContent}>
			<div className="space-y-6">
				{data?.report && data.lastEvaluatedAt && <LastEvaluatedAt date={data.lastEvaluatedAt} />}
				{content}
			</div>
		</PageHeader>
	);
}

function LastEvaluatedAt({ date }: { date: string }) {
	return (
		<p className="flex items-center gap-1.5 text-sm text-muted-foreground">
			<IconClock className="size-4" aria-hidden />
			{m.last_evaluated()}{" "}
			<time dateTime={date}>
				{new Date(date).toLocaleDateString(getLocale(), { month: "long", day: "numeric", year: "numeric" })}
			</time>
		</p>
	);
}

function EmptyCard({ children }: { children: React.ReactNode }) {
	return (
		<div className="rounded-xl border border-border">
			<p className="px-6 py-10 text-center text-sm text-muted-foreground">{children}</p>
		</div>
	);
}

function LoadingState() {
	return (
		<div className="space-y-6">
			<div className="flex items-center gap-2 text-sm text-muted-foreground">
				<Spinner />
				{m.analyzing_your_citation_landscape()}
			</div>
			<div className="space-y-2">
				<Skeleton className="h-6 w-2/3" />
				<Skeleton className="h-4 w-full max-w-[70ch]" />
				<Skeleton className="h-4 w-1/2" />
			</div>
			<div className="space-y-3">
				{[0, 1, 2].map((i) => (
					<Skeleton key={i} className="h-28 w-full rounded-xl" />
				))}
			</div>
		</div>
	);
}
