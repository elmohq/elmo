import { IconArrowUpRight, IconChevronDown, IconExternalLink } from "@tabler/icons-react";
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import type { Entitlements } from "@workspace/config/entitlements";
import { getModelMeta } from "@workspace/config/models";
import {
	isPlanKey,
	PLAN_KEYS,
	PLANS,
	type PlanDefinition,
	type PlanKey,
	PREMIUM_ADDON_MONTHLY_USD,
	planDisplayName,
	summarizeSubscriptionCost,
} from "@workspace/config/plans";
import { isOrgAdminRole } from "@workspace/config/roles";
import { authClient } from "@workspace/lib/auth/client";
import { Alert, AlertDescription, AlertTitle } from "@workspace/ui/components/alert";
import { Badge } from "@workspace/ui/components/badge";
import { Button, buttonVariants } from "@workspace/ui/components/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@workspace/ui/components/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@workspace/ui/components/collapsible";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@workspace/ui/components/dialog";
import { Input } from "@workspace/ui/components/input";
import { Progress } from "@workspace/ui/components/progress";
import { Spinner } from "@workspace/ui/components/spinner";
import { cn } from "@workspace/ui/lib/utils";
import { useState } from "react";
import { PlanFeatureTable } from "@/components/plan-comparison";
import { pageHead } from "@/lib/route-head";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";
import { type BillingState, changePlanFn, getBillingStateFn, setPremiumAddonQuantityFn } from "@/server/billing";

export const Route = createFileRoute("/_authed/app/org/$org/settings/billing")({
	staticData: { crumb: m.billing },
	loader: async ({ params, context }): Promise<BillingState> => {
		if (!context.clientConfig?.features.billing) {
			throw redirect({ to: "/app/org/$org", params: { org: params.org } });
		}
		return getBillingStateFn({ data: { organizationId: context.organization.id } });
	},
	head: pageHead({ description: m.manage_your_plan_usage }),
	component: BillingSettingsPage,
});

function formatDate(iso: string | null): string {
	if (!iso) return "—";
	return new Date(iso).toLocaleDateString(getLocale(), { year: "numeric", month: "long", day: "numeric" });
}

function BillingSettingsPage() {
	const state = Route.useLoaderData();
	const router = useRouter();
	const isAdmin = isOrgAdminRole(state.organization.role);
	const { entitlements } = state;
	const [busy, setBusy] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const writeError = useWriteErrorMessage();

	const openPortal = async () => {
		setBusy("portal");
		setError(null);
		const { error: portalError } = await authClient.subscription.billingPortal({
			referenceId: state.organization.id,
			customerType: "organization",
			returnUrl: window.location.href,
		});
		if (portalError) {
			setError(portalError.message ?? m.could_not_open_billing());
			setBusy(null);
		}
	};

	const [pendingPlan, setPendingPlan] = useState<PlanKey | null>(null);
	const [planError, setPlanError] = useState<string | null>(null);

	const reviewPlanChange = (plan: PlanKey) => {
		setPlanError(null);
		setPendingPlan(plan);
	};

	const changePlan = async (plan: PlanKey) => {
		if (!state.subscription) return;
		setBusy(`plan-${plan}`);
		setPlanError(null);
		try {
			await changePlanFn({
				data: { organizationId: state.organization.id, plan, reviewedPlan: state.subscription.plan },
			});
			setPendingPlan(null);
			router.invalidate();
		} catch (err) {
			setPlanError(writeError(err, m.could_not_change_plan()));
		} finally {
			setBusy(null);
		}
	};

	// A past-due subscription has to be paid before its plan can change.
	const showPlans = isAdmin && (state.subscription?.status === "active" || state.subscription?.status === "trialing");
	const meters = showMeters(entitlements);

	return (
		<div className="max-w-6xl space-y-8">
			<div>
				<h1 className="text-3xl font-bold">{m.billing()}</h1>
				<p className="text-muted-foreground">{m.your_plan_what_it()}</p>
			</div>

			<StandingAlerts state={state} error={error} />

			<Card className="gap-0 py-0">
				<div className={cn("grid", meters && "md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]")}>
					<SubscriptionSummary
						state={state}
						isAdmin={isAdmin}
						busy={busy}
						onOpenPortal={openPortal}
						onChoosePlan={() => router.navigate({ to: "/choose-plan", search: { org: state.organization.id } })}
					/>
					{meters && <UsagePanel state={state} />}
				</div>
				{state.premiumAddonAvailable && (
					<PremiumAddonSection
						organizationId={state.organization.id}
						quantity={state.premiumAddonQuantity}
						isAdmin={isAdmin}
						hasSubscription={state.subscription !== null}
					/>
				)}
			</Card>

			{showPlans && (
				<PlanPicker
					annual={state.subscription?.billingInterval === "year"}
					activePlan={state.subscription?.plan ?? null}
					busy={busy}
					onSwitch={reviewPlanChange}
				/>
			)}

			<PlanChangeDialog
				state={state}
				plan={pendingPlan}
				switching={busy !== null}
				error={planError}
				onConfirm={changePlan}
				onClose={() => setPendingPlan(null)}
			/>

			{entitlements.planKey !== "custom" && <CustomPlanCallout />}
		</div>
	);
}

function StandingAlerts({ state, error }: { state: BillingState; error: string | null }) {
	const { entitlements, subscription } = state;
	const cancelling = subscription?.cancelsAt && entitlements.standing === "active";
	if (entitlements.standing === "active" && !cancelling && !error) return null;

	return (
		<div className="space-y-3">
			{entitlements.standing === "grace" && (
				<Alert variant="destructive">
					<AlertTitle>{m.payment_failed()}</AlertTitle>
					<AlertDescription>{m.we_couldnt_renew_your()}</AlertDescription>
				</Alert>
			)}
			{entitlements.standing === "paused" && (
				<Alert variant="destructive">
					<AlertTitle>{m.tracking_paused()}</AlertTitle>
					<AlertDescription>{m.payment_is_more_than()}</AlertDescription>
				</Alert>
			)}
			{entitlements.standing === "none" && (
				<Alert variant="destructive">
					<AlertTitle>{m.no_active_subscription()}</AlertTitle>
					<AlertDescription>{m.tracking_is_stopped_until()}</AlertDescription>
				</Alert>
			)}
			{cancelling && (
				<Alert>
					<AlertDescription>
						{m.your_subscription_is_set({ periodEnd: formatDate(subscription.cancelsAt) })}
					</AlertDescription>
				</Alert>
			)}
			{error && (
				<Alert variant="destructive">
					<AlertDescription>{error}</AlertDescription>
				</Alert>
			)}
		</div>
	);
}

/** Only a self-serve plan has a published price; custom agreements are billed
 *  outside Stripe, so there is no total to compute. */
function resolveSubscriptionCost(state: BillingState, annual: boolean) {
	const { entitlements, subscription } = state;
	if (!subscription || entitlements.planKey === null || entitlements.planKey === "custom") return null;

	return summarizeSubscriptionCost({
		plan: entitlements.planKey,
		interval: annual ? "annual" : "monthly",
		addonQuantity: state.premiumAddonQuantity,
	});
}

function billingCadenceLine(state: BillingState, annual: boolean): string {
	const { entitlements, subscription } = state;
	if (subscription)
		return m.billing_renews({
			interval: annual ? "Annual" : "Monthly",
			periodEnd: formatDate(subscription.periodEnd),
		});
	if (entitlements.planKey === "custom") return m.custom_agreement_billed_outside();
	return m.no_subscription_on_file();
}

function BillingAction({
	hasSubscription,
	hasBillingAccount,
	isCustomPlan,
	busy,
	onOpenPortal,
	onChoosePlan,
}: {
	hasSubscription: boolean;
	hasBillingAccount: boolean;
	isCustomPlan: boolean;
	busy: string | null;
	onOpenPortal: () => void;
	onChoosePlan: () => void;
}) {
	// A custom agreement is billed outside self-serve, so there is nothing to buy.
	const canChoosePlan = !hasSubscription && !isCustomPlan;
	if (!hasBillingAccount && !canChoosePlan) return null;
	return (
		<div className="flex flex-wrap gap-2">
			{canChoosePlan && (
				<Button size="sm" onClick={onChoosePlan}>
					{m.choose_plan()}
				</Button>
			)}
			{hasBillingAccount && (
				<Button variant="outline" size="sm" onClick={onOpenPortal} disabled={busy !== null}>
					{busy === "portal" ? <Spinner /> : <IconExternalLink className="h-4 w-4" />}
					{m.manage_billing()}
				</Button>
			)}
		</div>
	);
}

/** Which plan, whether it is healthy, what it bills, and the way in to Stripe. */
function SubscriptionSummary({
	state,
	isAdmin,
	busy,
	onOpenPortal,
	onChoosePlan,
}: {
	state: BillingState;
	isAdmin: boolean;
	busy: string | null;
	onOpenPortal: () => void;
	onChoosePlan: () => void;
}) {
	const { entitlements, subscription } = state;
	const annual = subscription?.billingInterval === "year";
	const cost = resolveSubscriptionCost(state, annual);

	return (
		<div className="flex flex-col justify-between gap-5 p-6">
			<div className="space-y-1">
				<div className="flex flex-wrap items-center gap-2">
					<h2 className="font-semibold">
						{entitlements.planKey === null
							? m.no_plan()
							: m.plan_name({ planKey: planDisplayName(entitlements.planKey) })}
					</h2>
					{subscription && (
						<Badge variant={entitlements.standing === "active" ? "secondary" : "destructive"}>
							{humanizeStatus(subscription.status)}
						</Badge>
					)}
				</div>
				<p className="text-sm text-muted-foreground">{billingCadenceLine(state, annual)}</p>
			</div>

			{cost && (
				<div>
					<span className="text-3xl font-bold tabular-nums">${cost.totalUsd.toLocaleString(getLocale())}</span>
					<span className="text-muted-foreground"> {annual ? m.year() : m.month()}</span>
					{/* The plan price is on its card; the breakdown only earns a line
					    once an add-on makes the total differ from it. */}
					{cost.lines.length > 1 && (
						<p className="text-sm text-muted-foreground">
							{cost.lines.map((line) => `${line.label} $${line.amountUsd.toLocaleString(getLocale())}`).join(" + ")}
						</p>
					)}
				</div>
			)}

			{isAdmin ? (
				<div>
					<BillingAction
						hasSubscription={Boolean(subscription)}
						hasBillingAccount={state.hasBillingAccount}
						isCustomPlan={entitlements.planKey === "custom"}
						busy={busy}
						onOpenPortal={onOpenPortal}
						onChoosePlan={onChoosePlan}
					/>
				</div>
			) : (
				<p className="text-sm text-muted-foreground">{m.only_admins_can_change_plan()}</p>
			)}
		</div>
	);
}

function showMeters(entitlements: Entitlements): boolean {
	return !entitlements.unlimited && entitlements.planKey !== null;
}

function UsagePanel({ state }: { state: BillingState }) {
	const { entitlements } = state;
	return (
		<div className="flex flex-col gap-5 border-t p-6 md:border-t-0 md:border-l">
			<h2 className="font-semibold">{m.usage()}</h2>
			<UsageMeter label={m.brands()} used={state.usage.brands} limit={entitlements.maxBrands} />
			<UsageMeter label={m.tracked_prompts()} used={state.usage.enabledPrompts} limit={entitlements.maxPrompts} />
			{entitlements.premiumPool > 0 && (
				<UsageMeter
					label={
						state.premiumAddonQuantity > 0
							? m.premium_pairings_purchased({ premiumAddonQuantity: state.premiumAddonQuantity })
							: m.premium_pairings()
					}
					used={state.usage.premiumAssigned}
					limit={entitlements.premiumPool}
				/>
			)}
		</div>
	);
}

/** Stripe's status ids are snake_case and lowercase; a badge shouldn't be. */
function humanizeStatus(status: string): string {
	const words = status.replaceAll("_", " ");
	return words.charAt(0).toUpperCase() + words.slice(1);
}

function UsageMeter({ label, used, limit }: { label: string; used: number; limit: number | null }) {
	const percent = limit && limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
	const over = used > (limit ?? Number.POSITIVE_INFINITY);
	return (
		<div className="space-y-2">
			<div className="flex items-baseline justify-between gap-3 text-sm">
				<span className="text-muted-foreground">{label}</span>
				<span className={cn("font-medium tabular-nums", over && "text-destructive")}>
					{used} / {limit ?? "∞"}
				</span>
			</div>
			<Progress value={percent} />
		</div>
	);
}

function PremiumAddonSection({
	organizationId,
	quantity,
	isAdmin,
	hasSubscription,
}: {
	organizationId: string;
	quantity: number;
	isAdmin: boolean;
	hasSubscription: boolean;
}) {
	const router = useRouter();
	const [value, setValue] = useState(String(quantity));
	const writeError = useWriteErrorMessage();
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const parsed = Number.parseInt(value, 10);
	const valid = Number.isInteger(parsed) && parsed >= 0 && parsed <= 1000;
	const changed = valid && parsed !== quantity;

	const save = async () => {
		setSaving(true);
		setError(null);
		try {
			await setPremiumAddonQuantityFn({ data: { organizationId, quantity: parsed } });
			router.invalidate();
		} catch (err) {
			setError(writeError(err, m.could_not_update_add()));
		} finally {
			setSaving(false);
		}
	};

	return (
		<div className="space-y-4 border-t p-6">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div>
					<h2 className="font-semibold">{m.extra_premium_pairings()}</h2>
					<p className="text-sm text-muted-foreground">
						{hasSubscription
							? m.premium_addon_monthly_usd_per({ price: PREMIUM_ADDON_MONTHLY_USD })
							: m.an_active_subscription_is()}
					</p>
				</div>
				<div className="flex items-center gap-2">
					<Input
						aria-label={m.purchased_pairings()}
						type="number"
						min={0}
						max={1000}
						className="w-20 tabular-nums"
						value={value}
						disabled={!isAdmin || !hasSubscription || saving}
						onChange={(event) => setValue(event.target.value)}
					/>
					<Button variant="outline" onClick={save} disabled={!isAdmin || !hasSubscription || !changed || saving}>
						{saving ? <Spinner /> : m.update()}
					</Button>
				</div>
			</div>
			{error && (
				<Alert variant="destructive">
					<AlertDescription>{error}</AlertDescription>
				</Alert>
			)}
		</div>
	);
}

/**
 * The plans a switch could reach, each with its headline limits. The full
 * comparison is folded away: the card above already answers what the org is
 * on, so the table is only for someone weighing a change.
 */
function PlanPicker({
	annual,
	activePlan,
	busy,
	onSwitch,
}: {
	annual: boolean;
	activePlan: string | null;
	busy: string | null;
	onSwitch: (plan: PlanKey) => void;
}) {
	return (
		<section className="space-y-4">
			<div>
				<h2 className="text-lg font-semibold">{m.plans()}</h2>
				<p className="text-sm text-muted-foreground">{m.switching_takes_effect_immediately()}</p>
			</div>
			<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
				{PLAN_KEYS.map((key) => (
					<PlanCard
						key={key}
						plan={PLANS[key]}
						annual={annual}
						active={activePlan === key}
						busy={busy}
						onSwitch={onSwitch}
					/>
				))}
			</div>
			<Collapsible>
				<CollapsibleTrigger
					className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "group -ml-2 text-muted-foreground")}
				>
					{m.compare_all_features()}
					<IconChevronDown className="h-4 w-4 transition-transform group-data-[panel-open]:rotate-180" />
				</CollapsibleTrigger>
				<CollapsibleContent className="pt-2">
					<PlanFeatureTable />
				</CollapsibleContent>
			</Collapsible>
		</section>
	);
}

function PlanCard({
	plan,
	annual,
	active,
	busy,
	onSwitch,
}: {
	plan: PlanDefinition;
	annual: boolean;
	active: boolean;
	busy: string | null;
	onSwitch: (plan: PlanKey) => void;
}) {
	return (
		<Card className={cn("gap-3 py-4", active && "border-primary ring-1 ring-primary")}>
			<CardHeader className="px-4">
				<CardTitle className="flex items-center gap-1.5 text-base">
					{plan.name}
					{active && <Badge>{m.current()}</Badge>}
				</CardTitle>
			</CardHeader>
			<CardContent className="space-y-3 px-4">
				<div className="flex items-baseline gap-1">
					<span className="text-2xl font-bold tabular-nums">
						${(annual ? plan.annualPriceUsd : plan.monthlyPriceUsd).toLocaleString(getLocale())}
					</span>
					<span className="text-sm text-muted-foreground">{annual ? m.yr() : m.mo()}</span>
				</div>
				<p className="text-sm text-muted-foreground">
					{plan.premiumIncluded > 0
						? m.plan_limits_with_premium({
								maxBrands: plan.maxBrands,
								maxPrompts: plan.maxPrompts,
								premiumIncluded: plan.premiumIncluded,
							})
						: m.plan_limits({ maxBrands: plan.maxBrands, maxPrompts: plan.maxPrompts })}
				</p>
			</CardContent>
			<CardFooter className="px-4">
				{active ? (
					<Button className="w-full" size="sm" variant="outline" disabled>
						{m.your_plan()}
					</Button>
				) : (
					<Button
						className="w-full"
						size="sm"
						variant="secondary"
						// The card title carries the plan name; on its own the button
						// would just be one of three reading "Switch".
						aria-label={m.switch_to_name({ name: plan.name })}
						disabled={busy !== null}
						onClick={() => onSwitch(plan.key)}
					>
						{busy === `plan-${plan.key}` ? <Spinner /> : m.switch_action()}
					</Button>
				)}
			</CardFooter>
		</Card>
	);
}

function planChangeBillingNote(state: BillingState, plan: PlanDefinition, annual: boolean): string {
	const { subscription } = state;
	const periodEnd = subscription?.cancelsAt ? formatDate(subscription.cancelsAt) : null;
	if (subscription?.status === "trialing") {
		return periodEnd ? m.subscription_still_set_to_cancel({ periodEnd }) : m.trial_continues_until_new_price();
	}
	const current = subscription && isPlanKey(subscription.plan) ? PLANS[subscription.plan] : null;
	if (!current) return m.difference_is_prorated();
	const price = (definition: PlanDefinition) => (annual ? definition.annualPriceUsd : definition.monthlyPriceUsd);
	if (price(plan) > price(current)) {
		return periodEnd
			? `${m.difference_is_charged_now()} ${m.subscription_still_set_to_cancel({ periodEnd })}`
			: m.difference_is_charged_now();
	}
	return periodEnd ? m.still_set_to_cancel_without_refund({ periodEnd }) : m.unused_time_is_credited();
}

/** A limit that differs from the current plan's was agreed for this org, and outlives a switch. */
function limitAfterSwitch<T>(now: T, onCurrentPlan: T | undefined, onNewPlan: T): T {
	return onCurrentPlan !== undefined && now !== onCurrentPlan ? now : onNewPlan;
}

function premiumLosses(state: BillingState, current: PlanDefinition | null, plan: PlanDefinition): string[] {
	const { entitlements, premiumAddonQuantity } = state;
	const losses: string[] = [];
	const addonKept = plan.premiumAddonAvailable ? premiumAddonQuantity : 0;
	if (premiumAddonQuantity > addonKept) {
		losses.push(m.extra_pairings_are_removed({ count: premiumAddonQuantity, name: plan.name }));
	}

	const includedNow = Math.max(0, entitlements.premiumPool - premiumAddonQuantity);
	const pool = limitAfterSwitch(includedNow, current?.premiumIncluded, plan.premiumIncluded) + addonKept;
	const assigned = state.usage.premiumAssigned;
	if (assigned > pool) {
		losses.push(
			pool === 0
				? m.plan_has_no_premium_pairings({ name: plan.name, assigned })
				: m.plan_covers_fewer_pairings({ name: plan.name, pool, excess: assigned - pool, assigned }),
		);
	}
	return losses;
}

/** What the switch takes away, so nobody finds out from tracking that stopped. */
function planChangeLosses(state: BillingState, plan: PlanDefinition): string[] {
	const { entitlements, subscription, usage } = state;
	const current = subscription && isPlanKey(subscription.plan) ? PLANS[subscription.plan] : null;
	const losses: string[] = [];

	const maxPrompts = limitAfterSwitch(entitlements.maxPrompts, current?.maxPrompts, plan.maxPrompts);
	if (maxPrompts !== null && usage.enabledPrompts > maxPrompts) {
		losses.push(
			m.plan_tracks_fewer_prompts({ name: plan.name, maxPrompts, excess: usage.enabledPrompts - maxPrompts }),
		);
	}
	const runsPerDay = limitAfterSwitch(
		entitlements.standardRunsPerDay,
		current?.standardRunsPerDay,
		plan.standardRunsPerDay,
	);
	const runsPerDayNow = entitlements.standardRunsPerDay;
	if (runsPerDay !== null && runsPerDayNow !== null && runsPerDay < runsPerDayNow) {
		losses.push(m.plan_runs_prompts_less_often({ name: plan.name, runsPerDay, currentRunsPerDay: runsPerDayNow }));
	}
	const hasExtraPlatforms = (entitlements.platformMenu?.length ?? 0) > (current?.platformMenu.length ?? 0);
	if (current && !hasExtraPlatforms && current.platformMenu.length > 1 && plan.platformMenu.length === 1) {
		losses.push(m.plan_tracks_one_platform({ name: plan.name, platform: getModelMeta(plan.platformMenu[0]).label }));
	}
	return [...losses, ...premiumLosses(state, current, plan)];
}

function PlanChangeDialog({
	state,
	plan: planKey,
	switching,
	error,
	onConfirm,
	onClose,
}: {
	state: BillingState;
	plan: PlanKey | null;
	switching: boolean;
	error: string | null;
	onConfirm: (plan: PlanKey) => void;
	onClose: () => void;
}) {
	const annual = state.subscription?.billingInterval === "year";
	const plan = planKey && PLANS[planKey];
	const losses = plan ? planChangeLosses(state, plan) : [];

	return (
		<Dialog
			open={planKey !== null}
			onOpenChange={(open) => {
				if (!open && !switching) onClose();
			}}
		>
			<DialogContent>
				{plan && (
					<>
						<DialogHeader>
							<DialogTitle>{m.switch_to_name_title({ name: plan.name })}</DialogTitle>
							<DialogDescription>
								{annual
									? m.plan_costs_per_year({ name: plan.name, price: plan.annualPriceUsd.toLocaleString(getLocale()) })
									: m.plan_costs_per_month({
											name: plan.name,
											price: plan.monthlyPriceUsd.toLocaleString(getLocale()),
										})}{" "}
								{planChangeBillingNote(state, plan, annual)}
							</DialogDescription>
						</DialogHeader>
						{losses.length > 0 && (
							<Alert>
								<AlertTitle>{m.what_you_lose()}</AlertTitle>
								<AlertDescription>
									<ul className="list-disc space-y-1 pl-4">
										{losses.map((loss) => (
											<li key={loss}>{loss}</li>
										))}
									</ul>
								</AlertDescription>
							</Alert>
						)}
						{error && (
							<Alert variant="destructive">
								<AlertDescription>{error}</AlertDescription>
							</Alert>
						)}
						<DialogFooter>
							<Button type="button" variant="outline" disabled={switching} onClick={onClose}>
								{m.cancel()}
							</Button>
							<Button type="button" disabled={switching} onClick={() => onConfirm(plan.key)}>
								{switching && <Spinner />}
								{switching ? m.switching() : m.switch_to_name({ name: plan.name })}
							</Button>
						</DialogFooter>
					</>
				)}
			</DialogContent>
		</Dialog>
	);
}

function CustomPlanCallout() {
	return (
		<div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-dashed p-4">
			<div>
				<p className="text-sm font-medium">{m.need_custom_plan()}</p>
				<p className="text-sm text-muted-foreground">{m.more_brands_any_other()}</p>
			</div>
			<a
				className={buttonVariants({ variant: "outline", size: "sm" })}
				href="mailto:hello@elmohq.com?subject=Elmo%20Cloud%20custom%20plan"
			>
				{m.talk_to_us()}
				<IconArrowUpRight className="h-4 w-4" />
			</a>
		</div>
	);
}
