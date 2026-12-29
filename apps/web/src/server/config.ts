/**
 * Server functions for providing deployment configuration to the client.
 */
import { createServerFn } from "@tanstack/react-start";
import { CRISP_WEBSITE_ID } from "@workspace/config/constants";
import { getDeploymentModeFromEnv, getEnvValidationState } from "@workspace/config/env";
import { isElmoHosted } from "@workspace/config/legal";
import type { ClientConfig, PosthogConfig } from "@workspace/config/types";
import { getDeployment } from "@workspace/deployment";
import { getDefaultDelayHours } from "@workspace/lib/constants";
import { countUsers } from "@workspace/lib/db/provisioning";
import { storedCredentialsLoaded, withStoredCredentials } from "@workspace/lib/secrets";

export type PublicClientConfig = Omit<ClientConfig, "branding"> & {
	branding: Omit<ClientConfig["branding"], "onboardingRedirectUrl">;
};

/**
 * Get the client-safe deployment configuration.
 * This server function is called in the root route's loader
 * so the config is available to all routes via context.
 *
 * IMPORTANT: The return value must be fully serializable (no functions, classes, etc.).
 * BrandingConfig.onboardingRedirectUrl is a function, so we strip it and send the
 * raw template string instead. The client can reconstruct the function if needed.
 */
const POSTHOG_PUBLIC_KEY = "phc_Jhx9LnI9cTDFHpQmpOzJSDTW127qD9pFU65KRnYym6z";

export function resolvePosthogConfig(): PosthogConfig | undefined {
	if (process.env.DISABLE_TELEMETRY) return undefined;
	const key = process.env.VITE_POSTHOG_KEY ?? POSTHOG_PUBLIC_KEY;
	// Read from the env because READ_ONLY makes a self-hosted install resolve to mode "demo".
	const deploymentMode = getDeploymentModeFromEnv();
	if (isElmoHosted(deploymentMode)) return { key };
	const deploymentId = process.env.DEPLOYMENT_ID;
	return deploymentId ? { key, selfHosted: { deploymentId, deploymentMode } } : undefined;
}

export function resolveCrispWebsiteId(): string | undefined {
	const mode = getDeploymentModeFromEnv();
	if (mode !== "cloud" && mode !== "demo") return undefined;
	return CRISP_WEBSITE_ID;
}

export const getClientConfig = createServerFn({ method: "GET" }).handler(async (): Promise<PublicClientConfig> => {
	const deployment = getDeployment();

	const { onboardingRedirectUrl, ...serializableBranding } = deployment.branding;

	const userCount = await countUsers();
	const hasUsers = userCount > 0;
	// Cloud is public self-serve, so registration is always open. Otherwise it's
	// only reachable in local mode before the first user signs up — once the
	// instance is bootstrapped, both the UI and API reject signups.
	const canRegister = deployment.features.selfServeSignup || (deployment.mode === "local" && !hasUsers);

	return {
		mode: deployment.mode,
		features: deployment.features,
		branding: serializableBranding,
		analytics: {
			plausibleDomain: process.env.VITE_PLAUSIBLE_DOMAIN,
			clarityProjectId: process.env.VITE_CLARITY_PROJECT_ID,
			posthog: resolvePosthogConfig(),
			crispWebsiteId: resolveCrispWebsiteId(),
		},
		defaultDelayHours: getDefaultDelayHours(),
		canRegister,
		hasUsers,
		turnstileSiteKey: deployment.mode === "cloud" ? process.env.VITE_TURNSTILE_SITE_KEY || undefined : undefined,
	};
});

export const getEnvValidationStateFn = createServerFn({ method: "GET" }).handler(async () => {
	await storedCredentialsLoaded();
	const envState = getEnvValidationState(withStoredCredentials());
	return {
		mode: envState.mode,
		missing: envState.missing,
		isValid: envState.isValid,
	};
});
