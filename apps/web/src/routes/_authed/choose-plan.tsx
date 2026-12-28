/**
 * /choose-plan — checkout-first cloud onboarding.
 *
 * An authenticated org with no active subscription lands here (redirected from
 * the app routes) and can't reach anything else until Stripe Checkout
 * completes. The plan catalog renders straight from packages/config/plans —
 * pricing changes never touch this file. After Checkout returns
 * (?status=success) the page polls until the webhook lands, then enters the
 * app.
 */

import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { isPlanKey, PLANS, type PlanKey } from "@workspace/config/plans";
import { authClient } from "@workspace/lib/auth/client";
import { Alert, AlertDescription } from "@workspace/ui/components/alert";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Spinner } from "@workspace/ui/components/spinner";
import { Switch } from "@workspace/ui/components/switch";
import { trackAdConversion } from "@workspace/ui/lib/ad-tags";
import { useEffect, useState } from "react";
import { z } from "zod";
import { LegalConsentNotice } from "@/components/legal-consent-notice";
import { PlanComparison } from "@/components/plan-comparison";
import { forgetPaywall } from "@/lib/billing/queries";
import { trackEvent, trackEventOnce } from "@/lib/posthog";
import { pageHead } from "@/lib/route-head";
import { m } from "@/paraglide/messages";
import { getBillingStateFn, getPaywallStateFn, type PaywallRequired, type PaywallState } from "@/server/billing";

const searchSchema = z.object({
	status: z.enum(["success"]).optional(),
	org: z.string().optional(),
});

export const Route = createFileRoute("/_authed/choose-plan")({
	staticData: { crumb: m.choose_plan, shell: "account" },
	validateSearch: searchSchema,
	loaderDeps: ({ search }) => ({ status: search.status, org: search.org }),
	// The explicit return type breaks the type-inference cycle created by this
	// loader and the app loaders redirecting into each other's typed routes.
	loader: async ({ deps }): Promise<PaywallState> => {
		const paywall = await getPaywallStateFn({ data: { organizationId: deps.org } });
		// Already entitled (or not a cloud deployment): nothing to choose. Asking
		// about the same org the gate asked about is what keeps this from bouncing
		// the user back and forth with a gate that disagrees.
		if (!paywall.needsPlan && deps.status !== "success") {
			throw redirect({ to: "/app" });
		}
		return paywall;
	},
	head: pageHead({ description: m.pick_plan_to_start }),
	component: ChoosePlanPage,
});

function ChoosePlanPage() {
	const paywall = Route.useLoaderData();
	const { status, org } = Route.useSearch();

	// The loader redirects an entitled org away unless it is returning from
	// checkout, which the first branch handles.
	const body =
		status === "success" ? (
			<ActivatingOrganization organizationId={org} />
		) : paywall.needsPlan ? (
			<PlanPicker paywall={paywall} />
		) : null;

	return body;
}

/** Read back what the webhook recorded rather than trusting the success URL. */
async function reportPurchase(organizationId: string, email: string): Promise<void> {
	const { subscription } = await getBillingStateFn({ data: { organizationId } });
	if (!subscription?.stripeSubscriptionId || !isPlanKey(subscription.plan)) return;
	const plan = PLANS[subscription.plan];
	trackEventOnce("checkout_completed", subscription.stripeSubscriptionId, {
		plan: plan.key,
		annual: subscription.billingInterval === "year",
	});
	trackAdConversion("purchase", {
		id: subscription.stripeSubscriptionId,
		valueUsd: subscription.billingInterval === "year" ? plan.annualPriceUsd : plan.monthlyPriceUsd,
		email,
	});
}

/** Post-checkout: wait for the Stripe webhook to record the subscription. */
function ActivatingOrganization({ organizationId }: { organizationId?: string }) {
	const { session } = Route.useRouteContext();
	const email = session.user.email;
	const navigate = useNavigate();
	const queryClient = useQueryClient();

	useEffect(() => {
		let cancelled = false;
		const poll = async () => {
			for (let i = 0; i < 30 && !cancelled; i++) {
				const state = await getPaywallStateFn({ data: { organizationId } });
				if (!state.needsPlan) {
					if (organizationId) void reportPurchase(organizationId, email);
					forgetPaywall(queryClient);
					navigate({ to: "/app" });
					return;
				}
				await new Promise((resolve) => setTimeout(resolve, 2000));
			}
		};
		void poll();
		return () => {
			cancelled = true;
		};
	}, [navigate, organizationId, queryClient, email]);

	return (
		<div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 p-8 text-center">
			<Spinner className="size-8 text-muted-foreground" />
			<h1 className="text-2xl font-bold">{m.activating_your_organization()}</h1>
			<p className="text-muted-foreground">{m.payment_received_finishing_setup()}</p>
		</div>
	);
}

function PlanPicker({ paywall }: { paywall: PaywallRequired }) {
	const { session, impersonating } = Route.useRouteContext();
	const { id: userId, email } = session.user;
	const [annual, setAnnual] = useState(false);
	const [subscribing, setSubscribing] = useState<PlanKey | null>(null);
	const [error, setError] = useState<string | null>(null);
	const isAdmin = paywall.isOrgAdmin;

	// Every new cloud account lands here first, whether it signed up with a
	// password or with Google, so this is where a signup is complete.
	useEffect(() => {
		trackAdConversion("sign_up", { id: userId, email });
		if (!impersonating) trackEventOnce("signup_completed", userId);
	}, [userId, email, impersonating]);

	const subscribe = async (plan: PlanKey) => {
		setSubscribing(plan);
		setError(null);
		trackEvent("checkout_started", { plan, annual });
		const origin = window.location.origin;
		const { error: upgradeError } = await authClient.subscription.upgrade({
			plan,
			annual,
			referenceId: paywall.organizationId,
			customerType: "organization",
			successUrl: `${origin}/choose-plan?status=success&org=${encodeURIComponent(paywall.organizationId)}`,
			cancelUrl: `${origin}/choose-plan?org=${encodeURIComponent(paywall.organizationId)}`,
			disableRedirect: false,
		});
		if (upgradeError) {
			setError(upgradeError.message ?? m.could_not_start_checkout());
			setSubscribing(null);
		}
	};

	return (
		<div className="mx-auto max-w-6xl space-y-8 p-8">
			<div className="space-y-2 text-center">
				<h1 className="text-3xl font-bold">{m.choose_your_plan()}</h1>
				<p className="text-muted-foreground">{m.start_tracking_how_ai()}</p>
				<div className="flex items-center justify-center gap-3 pt-2">
					<span className={annual ? "text-muted-foreground" : "font-medium"}>{m.monthly()}</span>
					<Switch checked={annual} onCheckedChange={setAnnual} aria-label={m.annual_billing()} />
					<span className={annual ? "font-medium" : "text-muted-foreground"}>
						{m.annual()} <Badge variant="secondary">{m.two_months_free()}</Badge>
					</span>
				</div>
			</div>

			{!isAdmin && (
				<Alert>
					<AlertDescription>{m.only_organization_admin_can()}</AlertDescription>
				</Alert>
			)}
			{error && (
				<Alert variant="destructive">
					<AlertDescription>{error}</AlertDescription>
				</Alert>
			)}

			<PlanComparison
				annual={annual}
				highlightPlan="pro"
				renderAction={(plan) => (
					<Button
						className="w-full"
						size="sm"
						// The column header carries the plan name; a screen reader
						// reaching the button on its own would hear four of "Subscribe".
						aria-label={m.subscribe_to_name({ name: plan.name })}
						disabled={!isAdmin || subscribing !== null}
						onClick={() => subscribe(plan.key)}
					>
						{subscribing === plan.key ? <Spinner /> : m.subscribe()}
					</Button>
				)}
			/>

			<LegalConsentNotice action="subscribing" />

			<p className="text-center text-sm text-muted-foreground">
				{m.need_more_brands_any()}{" "}
				<a className="underline" href="mailto:hello@elmohq.com?subject=Elmo%20Cloud%20custom%20plan">
					{m.talk_to_us_about()}
				</a>
				.
			</p>
		</div>
	);
}
