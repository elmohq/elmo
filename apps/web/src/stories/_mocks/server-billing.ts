/**
 * Mock for @/server/billing used in Storybook stories. The real module reaches
 * Stripe and the entitlements tables; stories drive the shapes its callers
 * render and its write paths (the extra premium pairings add-on and plan switches).
 */

let _addonError: string | null = null;
let _addonDelayMs = 0;
let _planChangeError: string | null = null;

/** Make the add-on save fail, so stories can show the card's error state. */
export function setMockAddonError(message: string | null) {
	_addonError = message;
}

/** Make the plan switch fail, as it does when the upgrade payment is declined. */
export function setMockPlanChangeError(message: string | null) {
	_planChangeError = message;
}

export const planChangeRequests: string[] = [];

export function setMockAddonDelay(ms: number) {
	_addonDelayMs = ms;
}

export const getBillingStateFn = async (_args?: { data: unknown }) => undefined;

export const getPaywallStateFn = async (_args?: { data?: { organizationId?: string } }) => ({ needsPlan: false });

export const setPremiumAddonQuantityFn = async (args: { data: { quantity: number } }) => {
	if (_addonDelayMs > 0) await new Promise((resolve) => setTimeout(resolve, _addonDelayMs));
	if (_addonError) throw new Error(_addonError);
	return { quantity: args.data.quantity };
};

export const changePlanFn = async (args: { data: { organizationId: string; plan: string } }) => {
	planChangeRequests.push(args.data.plan);
	if (_planChangeError) throw new Error(_planChangeError);
};
