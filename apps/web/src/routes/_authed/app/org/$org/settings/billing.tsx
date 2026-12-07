import { IconArrowUpRight, IconChevronDown, IconExternalLink } from "@tabler/icons-react";
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import type { Entitlements } from "@workspace/config/entitlements";
import {
	PLAN_KEYS,
	PLANS,
	type PlanDefinition,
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
import { Input } from "@workspace/ui/components/input";
import { Progress } from "@workspace/ui/components/progress";
import { Spinner } from "@workspace/ui/components/spinner";
import { cn } from "@workspace/ui/lib/utils";
import { useState } from "react";
import { PlanFeatureTable } from "@/components/plan-comparison";
import { pageHead } from "@/lib/route-head";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages.js";
import { getLocale } from "@/paraglide/runtime.js";
import { type BillingState, getBillingStateFn, setPremiumAddonQuantityFn } from "@/server/billing";

export const Route = createFileRoute("/_authed/app/org/$org/settings/billing")({
	staticData: { crumb: m.common_billing },
	loader: async ({ params, context }): Promise<BillingState> => {
		if (!context.clientConfig?.features.billing) {
			throw redirect({ to: "/app/org/$org", params: { org: params.org } });
		}
		return getBillingStateFn({ data: { organizationId: context.organization.id } });
	},
	head: pageHead({ description: m.settings_billing_manage_your_plan_usage_and_billing }),
	component: BillingSettingsPage,
});

function formatDate(iso: string | null): string {
	if (!iso) return "—";
	return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
}

function BillingSettingsPage() {
	const state = Route.useLoaderData();
	const router = useRouter();
	const isAdmin = isOrgAdminRole(state.organization.role);
	const { entitlements } = state;
	const [busy, setBusy] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);

	const openPortal = async () => {
		setBusy("portal");
		setError(null);
		const { error: portalError } = await authClient.subscription.billingPortal({
			referenceId: state.organization.id,
			customerType: "organization",
			returnUrl: window.location.href,
		});
		if (portalError) {
			setError(portalError.message ?? m.settings_billing_could_not_open_the_billing_portal());
			setBusy(null);
		}
	};

	const changePlan = async (plan: string) => {
		setBusy(`plan-${plan}`);
		setError(null);
		const { error: upgradeError } = await authClient.subscription.upgrade({
			plan,
			annual: state.subscription?.billingInterval === "year",
			referenceId: state.organization.id,
			customerType: "organization",
			...(state.subscription?.stripeSubscriptionId && { subscriptionId: state.subscription.stripeSubscriptionId }),
			successUrl: window.location.href,
			cancelUrl: window.location.href,
			returnUrl: window.location.href,
			disableRedirect: false,
		});
		if (upgradeError) {
			setError(upgradeError.message ?? m.settings_billing_could_not_change_the_plan());
		}
		setBusy(null);
		router.invalidate();
	};

	// A past-due subscription can't be switched in place; the plugin would open a second checkout beside it.
	const showPlans = isAdmin && (state.subscription?.status === "active" || state.subscription?.status === "trialing");
	const meters = showMeters(entitlements);

	return (
		<div className="max-w-6xl space-y-8">
			<div>
				<h1 className="text-3xl font-bold">{m.common_billing()}</h1>
				<p className="text-muted-foreground">{m.settings_billing_your_plan_what_it_costs_and()}</p>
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
					activePlan={entitlements.planKey}
					busy={busy}
					onSwitch={changePlan}
				/>
			)}

			{entitlements.planKey !== "custom" && <CustomPlanCallout />}
		</div>
	);
}

function StandingAlerts({ state, error }: { state: BillingState; error: string | null }) {
	const { entitlements, subscription } = state;
	const cancelling = subscription?.cancelAtPeriodEnd && entitlements.standing === "active";
	if (entitlements.standing === "active" && !cancelling && !error) return null;

	return (
		<div className="space-y-3">
			{entitlements.standing === "grace" && (
				<Alert variant="destructive">
					<AlertTitle>{m.settings_billing_payment_failed()}</AlertTitle>
					<AlertDescription>{m.settings_billing_we_couldnt_renew_your_subscription_tracking()}</AlertDescription>
				</Alert>
			)}
			{entitlements.standing === "paused" && (
				<Alert variant="destructive">
					<AlertTitle>{m.settings_billing_tracking_paused()}</AlertTitle>
					<AlertDescription>{m.settings_billing_payment_is_more_than_a_week()}</AlertDescription>
				</Alert>
			)}
			{entitlements.standing === "none" && (
				<Alert variant="destructive">
					<AlertTitle>{m.settings_billing_no_active_subscription()}</AlertTitle>
					<AlertDescription>{m.settings_billing_tracking_is_stopped_until_a_plan()}</AlertDescription>
				</Alert>
			)}
			{cancelling && (
				<Alert>
					<AlertDescription>
						{m.settings_billing_your_subscription_is_set_to_cancel({ periodEnd: formatDate(subscription.periodEnd) })}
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
		return m.settings_billing_billing_renews({
			interval: annual ? "Annual" : "Monthly",
			periodEnd: formatDate(subscription.periodEnd),
		});
	if (entitlements.planKey === "custom") return m.settings_billing_custom_agreement_billed_outside_self_serve();
	return m.settings_billing_no_subscription_on_file();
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
					{m.settings_billing_choose_a_plan()}
				</Button>
			)}
			{hasBillingAccount && (
				<Button variant="outline" size="sm" onClick={onOpenPortal} disabled={busy !== null}>
					{busy === "portal" ? <Spinner /> : <IconExternalLink className="h-4 w-4" />}
					{m.settings_billing_manage_billing()}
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
							? m.settings_billing_no_plan()
							: m.settings_billing_plan({ planKey: planDisplayName(entitlements.planKey) })}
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
					<span className="text-muted-foreground"> {annual ? m.common_per_year() : m.common_per_month()}</span>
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
				<p className="text-sm text-muted-foreground">{m.settings_billing_only_organization_admins_can_change_the()}</p>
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
			<h2 className="font-semibold">{m.settings_billing_usage()}</h2>
			<UsageMeter label={m.common_brands()} used={state.usage.brands} limit={entitlements.maxBrands} />
			<UsageMeter
				label={m.common_tracked_prompts()}
				used={state.usage.enabledPrompts}
				limit={entitlements.maxPrompts}
			/>
			{entitlements.premiumPool > 0 && (
				<UsageMeter
					label={
						state.premiumAddonQuantity > 0
							? m.settings_billing_premium_pairings_purchased({ premiumAddonQuantity: state.premiumAddonQuantity })
							: m.settings_billing_premium_pairings()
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
			setError(writeError(err, m.settings_billing_could_not_update_the_add_on()));
		} finally {
			setSaving(false);
		}
	};

	return (
		<div className="space-y-4 border-t p-6">
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div>
					<h2 className="font-semibold">{m.settings_billing_extra_premium_pairings()}</h2>
					<p className="text-sm text-muted-foreground">
						{hasSubscription
							? m.settings_billing_per_pairing_per_month_beyond_what({ PREMIUM_ADDON_MONTHLY_USD })
							: m.settings_billing_an_active_subscription_is_required_to()}
					</p>
				</div>
				<div className="flex items-center gap-2">
					<Input
						aria-label={m.settings_billing_purchased_pairings()}
						type="number"
						min={0}
						max={1000}
						className="w-20 tabular-nums"
						value={value}
						disabled={!isAdmin || !hasSubscription || saving}
						onChange={(event) => setValue(event.target.value)}
					/>
					<Button variant="outline" onClick={save} disabled={!isAdmin || !hasSubscription || !changed || saving}>
						{saving ? <Spinner /> : m.settings_billing_update()}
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
	activePlan: Entitlements["planKey"];
	busy: string | null;
	onSwitch: (plan: string) => void;
}) {
	return (
		<section className="space-y-4">
			<div>
				<h2 className="text-lg font-semibold">{m.settings_billing_plans()}</h2>
				<p className="text-sm text-muted-foreground">
					{m.settings_billing_switching_takes_effect_immediately_stripe_prorates()}
				</p>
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
					{m.settings_billing_compare_all_features()}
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
	onSwitch: (plan: string) => void;
}) {
	return (
		<Card className={cn("gap-3 py-4", active && "border-primary ring-1 ring-primary")}>
			<CardHeader className="px-4">
				<CardTitle className="flex items-center gap-1.5 text-base">
					{plan.name}
					{active && <Badge>{m.common_current()}</Badge>}
				</CardTitle>
			</CardHeader>
			<CardContent className="space-y-3 px-4">
				<div className="flex items-baseline gap-1">
					<span className="text-2xl font-bold tabular-nums">
						${(annual ? plan.annualPriceUsd : plan.monthlyPriceUsd).toLocaleString(getLocale())}
					</span>
					<span className="text-sm text-muted-foreground">{annual ? m.common_per_yr() : m.common_per_mo()}</span>
				</div>
				<p className="text-sm text-muted-foreground">
					{plan.premiumIncluded > 0
						? m.settings_billing_plan_limits_with_premium({
								maxBrands: plan.maxBrands,
								maxPrompts: plan.maxPrompts,
								premiumIncluded: plan.premiumIncluded,
							})
						: m.settings_billing_plan_limits({ maxBrands: plan.maxBrands, maxPrompts: plan.maxPrompts })}
				</p>
			</CardContent>
			<CardFooter className="px-4">
				{active ? (
					<Button className="w-full" size="sm" variant="outline" disabled>
						{m.settings_billing_your_plan()}
					</Button>
				) : (
					<Button
						className="w-full"
						size="sm"
						variant="secondary"
						// The card title carries the plan name; on its own the button
						// would just be one of three reading "Switch".
						aria-label={m.settings_billing_switch_to({ name: plan.name })}
						disabled={busy !== null}
						onClick={() => onSwitch(plan.key)}
					>
						{busy === `plan-${plan.key}` ? <Spinner /> : m.settings_billing_switch()}
					</Button>
				)}
			</CardFooter>
		</Card>
	);
}

function CustomPlanCallout() {
	return (
		<div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-dashed p-4">
			<div>
				<p className="text-sm font-medium">{m.settings_billing_need_a_custom_plan()}</p>
				<p className="text-sm text-muted-foreground">{m.settings_billing_more_brands_any_other_models_higher()}</p>
			</div>
			<a
				className={buttonVariants({ variant: "outline", size: "sm" })}
				href="mailto:hello@elmohq.com?subject=Elmo%20Cloud%20custom%20plan"
			>
				{m.settings_billing_talk_to_us()}
				<IconArrowUpRight className="h-4 w-4" />
			</a>
		</div>
	);
}
