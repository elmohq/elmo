import type { DeploymentMode } from "./types";

/**
 * Every env var the apps read. env-registry.test.ts keeps turbo.json `globalEnv`
 * and apps/web/src/env.d.ts in sync with it.
 */

/** Where an env var is consumed. Client vars are baked into the browser bundle by Vite. */
type EnvVarScope = "server" | "client";

export interface EnvVarSpec {
	/** `client` scope names must be VITE_-prefixed. */
	name: string;
	scope: EnvVarScope;
	/** "dynamic-scrape-targets": required only when SCRAPE_TARGETS references `provider`. */
	requiredBy: DeploymentMode[] | "dynamic-scrape-targets" | "optional";
	/** For requiredBy: "dynamic-scrape-targets". */
	provider?: string;
	/** Read only by apps/www: in turbo.json, but never in apps/web's env.d.ts or required by the product. */
	wwwOnly?: boolean;
	description: string;
}

const VALIDATED_MODES: DeploymentMode[] = ["local", "demo", "whitelabel", "cloud"];

export const ENV_REGISTRY: EnvVarSpec[] = [
	{
		name: "DATABASE_URL",
		scope: "server",
		requiredBy: VALIDATED_MODES,
		description: "PostgreSQL connection string.",
	},
	{
		name: "DATABASE_POOL_MAX",
		scope: "server",
		requiredBy: "optional",
		description:
			"Most PostgreSQL connections each web or worker process holds open. Defaults to 10, or 5 on Vercel, AWS Lambda, and Google Cloud Run, where every instance has its own pool.",
	},
	{
		name: "APP_URL",
		scope: "server",
		requiredBy: ["cloud"],
		description:
			"Public base URL of the web app. Required in cloud (used for auth, email links, and Stripe redirects); written by `elmo init` for local.",
	},
	{
		name: "BETTER_AUTH_SECRET",
		scope: "server",
		requiredBy: VALIDATED_MODES,
		description: "Session cookie encryption secret.",
	},
	{
		name: "AUTH0_DOMAIN",
		scope: "server",
		requiredBy: ["whitelabel"],
		description: "Auth0 tenant domain, used for whitelabel SSO and logout redirects.",
	},
	{
		name: "AUTH0_CLIENT_ID",
		scope: "server",
		requiredBy: ["whitelabel"],
		description: "Auth0 client ID.",
	},
	{
		name: "AUTH0_CLIENT_SECRET",
		scope: "server",
		requiredBy: ["whitelabel"],
		description: "Auth0 client secret.",
	},
	{
		name: "AUTH0_AUDIENCE",
		scope: "server",
		requiredBy: "optional",
		description: "Auth0 API audience.",
	},
	{
		name: "AUTH0_SCOPE",
		scope: "server",
		requiredBy: "optional",
		description: "Auth0 OAuth scopes.",
	},
	{
		name: "AUTH0_MGMT_API_DOMAIN",
		scope: "server",
		requiredBy: ["whitelabel"],
		description: "Auth0 Management API domain as a bare hostname (e.g. tenant.us.auth0.com).",
	},
	{
		name: "UPSTASH_REDIS_REST_URL",
		scope: "server",
		requiredBy: "optional",
		wwwOnly: true,
		description: "Upstash Redis REST URL (www caching: status, GitHub stars/releases).",
	},
	{
		name: "UPSTASH_REDIS_REST_TOKEN",
		scope: "server",
		requiredBy: "optional",
		wwwOnly: true,
		description: "Upstash Redis REST token.",
	},
	{
		name: "UPSTASH_REDIS_ENDPOINT",
		scope: "server",
		requiredBy: "optional",
		wwwOnly: true,
		description: "Upstash Redis endpoint.",
	},
	{
		name: "AI_VISIBILITY_CHECKER_MODEL",
		scope: "server",
		requiredBy: "optional",
		wwwOnly: true,
		description: "OpenAI model for the www AI visibility checker. Defaults to gpt-6-luna.",
	},
	{
		name: "AI_VISIBILITY_CHECKER_DAILY_LIMIT",
		scope: "server",
		requiredBy: "optional",
		wwwOnly: true,
		description: "Site-wide cap on fresh (uncached) AI visibility checks per day. Defaults to 300.",
	},
	{
		name: "AI_VISIBILITY_CHECKER_SAMPLE",
		scope: "server",
		requiredBy: "optional",
		wwwOnly: true,
		description:
			"Set to 1 to serve canned AI answers from the www checker (local development; the default there when OPENAI_API_KEY is unset).",
	},
	{
		name: "DATAFORSEO_LOGIN",
		scope: "server",
		requiredBy: "dynamic-scrape-targets",
		provider: "dataforseo",
		description: "DataForSEO account login.",
	},
	{
		name: "DATAFORSEO_PASSWORD",
		scope: "server",
		requiredBy: "dynamic-scrape-targets",
		provider: "dataforseo",
		description: "DataForSEO account password.",
	},
	{
		name: "OPENAI_API_KEY",
		scope: "server",
		requiredBy: "dynamic-scrape-targets",
		provider: "openai-api",
		description: "OpenAI API key.",
	},
	{
		name: "ANTHROPIC_API_KEY",
		scope: "server",
		requiredBy: "dynamic-scrape-targets",
		provider: "anthropic-api",
		description: "Anthropic API key.",
	},
	{
		name: "MISTRAL_API_KEY",
		scope: "server",
		requiredBy: "dynamic-scrape-targets",
		provider: "mistral-api",
		description: "Mistral API key.",
	},
	{
		name: "GEMINI_API_KEY",
		scope: "server",
		requiredBy: "dynamic-scrape-targets",
		provider: "gemini-api",
		description: "Google Gemini API key (from Google AI Studio).",
	},
	{
		name: "ZAI_API_KEY",
		scope: "server",
		requiredBy: "dynamic-scrape-targets",
		provider: "zai-api",
		description: "Z.ai (Zhipu GLM) API key.",
	},
	{
		name: "ZAI_BASE_URL",
		scope: "server",
		requiredBy: "optional",
		description:
			"Z.ai API base URL. Defaults to https://api.z.ai/api/paas/v4; set https://open.bigmodel.cn/api/paas/v4 for a mainland China account or https://api.z.ai/api/coding/paas/v4 for a GLM Coding Plan key.",
	},
	{
		name: "SCRAPE_TARGETS",
		scope: "server",
		requiredBy: VALIDATED_MODES,
		description:
			"Comma-separated model:provider[:version][:online] entries. Example: chatgpt:olostep:online,google-ai-mode:olostep:online,gemini:olostep:online",
	},
	{
		name: "SEARCHAPI_API_KEY",
		scope: "server",
		requiredBy: "dynamic-scrape-targets",
		provider: "searchapi",
		description: "SearchApi.io API key.",
	},
	{
		name: "OLOSTEP_API_KEY",
		scope: "server",
		requiredBy: "dynamic-scrape-targets",
		provider: "olostep",
		description: "Olostep API key.",
	},
	{
		name: "BRIGHTDATA_API_TOKEN",
		scope: "server",
		requiredBy: "dynamic-scrape-targets",
		provider: "brightdata",
		description: "BrightData API token.",
	},
	{
		name: "OXYLABS_USERNAME",
		scope: "server",
		requiredBy: "dynamic-scrape-targets",
		provider: "oxylabs",
		description: "Oxylabs Web Scraper API username.",
	},
	{
		name: "OXYLABS_PASSWORD",
		scope: "server",
		requiredBy: "dynamic-scrape-targets",
		provider: "oxylabs",
		description: "Oxylabs Web Scraper API password.",
	},
	{
		name: "CLORO_API_KEY",
		scope: "server",
		requiredBy: "dynamic-scrape-targets",
		provider: "cloro",
		description: "Cloro API key.",
	},
	{
		name: "OPENROUTER_API_KEY",
		scope: "server",
		requiredBy: "dynamic-scrape-targets",
		provider: "openrouter",
		description:
			"OpenRouter API key. Without TYPESAFE_API_KEY, the worker also calls Jev through OpenRouter with it to judge mentions and sentiment.",
	},
	{
		name: "ONBOARDING_LLM_TARGET",
		scope: "server",
		requiredBy: "optional",
		description:
			"model:provider override for the LLM behind brand onboarding and the Opportunities report (e.g., 'claude:anthropic-api'). Defaults to the first configured provider in RESEARCH_PROVIDER_PREFERENCE.",
	},
	{
		name: "TYPESAFE_API_KEY",
		scope: "server",
		// The worker refuses to start without it or OPENROUTER_API_KEY; the web app never uses it.
		requiredBy: "optional",
		description:
			"API key for Jev (typesafe.ai), which judges which answers mention a brand or competitor, and the sentiment toward each. The worker needs this or OPENROUTER_API_KEY, and calls TypeSafe directly when both are set.",
	},
	{
		name: "REPROCESS_DAYS",
		scope: "server",
		requiredBy: "optional",
		description:
			"How far back the worker reprocesses history (re-extracting and re-judging answers) after the extractor, the judge, or a brand's names or competitors change, in days (default 90), or 'all'. Only enabled prompts of enabled brands are reprocessed.",
	},
	{
		name: "JINA_API_KEY",
		scope: "server",
		requiredBy: "optional",
		description:
			"Optional Jina Reader API key for website-excerpt fetching. When set, requests are authenticated (tracked by key, not IP), which raises the rate limit and avoids the anonymous 'bad network reputation' 401 block.",
	},
	{
		name: "ELMO_ENCRYPTION_KEY",
		scope: "server",
		// Local only: the CLI generates it on init and backfills it on upgrade. The
		// hosted modes store no credentials of their own.
		requiredBy: ["local"],
		description:
			"Base64-encoded 32-byte key used to encrypt provider credentials stored in the database. Generate one with: openssl rand -base64 32",
	},
	{
		name: "ELMO_ENCRYPTION_KEY_OLD",
		scope: "server",
		requiredBy: "optional",
		description:
			"Previous ELMO_ENCRYPTION_KEY values, comma-separated, kept readable while rotating. Set only during a rotation.",
	},
	{
		name: "DEPLOYMENT_MODE",
		scope: "server",
		requiredBy: VALIDATED_MODES,
		description: "Deployment mode: local, demo, whitelabel, or cloud.",
	},
	{
		name: "ADMIN_AUTH0_SUB",
		scope: "server",
		requiredBy: "optional",
		description: "Auth0 subject claim granted admin access.",
	},
	{
		name: "ADMIN_API_KEYS",
		scope: "server",
		requiredBy: "optional",
		description: "Comma-separated bearer tokens accepted by the admin API.",
	},
	{
		name: "DEFAULT_BRAND_DOMAINS",
		scope: "server",
		requiredBy: "optional",
		description: "Comma-separated domains added as default brands.",
	},
	{
		name: "CLOUD_SIGNUP_ALLOWLIST",
		scope: "server",
		requiredBy: "optional",
		description:
			"Comma-separated allowlist gating cloud self-serve signup. Entries are exact emails or '@domain' suffixes; '*' opens it to everyone. Empty denies all signups (cloud fails closed).",
	},
	{
		name: "ENVIRONMENT",
		scope: "server",
		requiredBy: "optional",
		description:
			"Environment name reported to Sentry (e.g. production). Defaults to NODE_ENV. The web app also reads it at build time for the browser.",
	},
	{
		name: "VITE_APP_NAME",
		scope: "client",
		requiredBy: ["whitelabel"],
		description: "Application display name (e.g., 'Acme AI Search').",
	},
	{
		name: "VITE_APP_ICON",
		scope: "client",
		requiredBy: ["whitelabel"],
		description: "Application icon URL (must be an external URL, e.g., 'https://cdn.example.com/icon.png').",
	},
	{
		name: "VITE_APP_URL",
		scope: "client",
		requiredBy: ["whitelabel"],
		description: "Application URL (e.g., 'https://ai.example.com/').",
	},
	{
		name: "VITE_APP_PARENT_NAME",
		scope: "client",
		requiredBy: "optional",
		description:
			"Parent application name (e.g., 'Acme'). The nav links back to the parent app only when this and VITE_APP_PARENT_URL are both set.",
	},
	{
		name: "VITE_APP_PARENT_URL",
		scope: "client",
		requiredBy: "optional",
		description: "Parent application URL (e.g., 'https://app.example.com/').",
	},
	{
		name: "VITE_OPTIMIZATION_URL_TEMPLATE",
		scope: "client",
		requiredBy: ["whitelabel"],
		description:
			"URL template for optimization with placeholders {brandId}, {prompt}, {webQuery} (e.g., 'https://app.example.com/optimize?org_id={brandId}&prompt={prompt}&web_query={webQuery}').",
	},
	{
		name: "VITE_PLAUSIBLE_DOMAIN",
		scope: "client",
		requiredBy: "optional",
		description: "Plausible analytics domain.",
	},
	{
		name: "VITE_CLARITY_PROJECT_ID",
		scope: "client",
		requiredBy: "optional",
		description: "Microsoft Clarity project ID.",
	},
	{
		name: "VITE_ONBOARDING_REDIRECT_URL_TEMPLATE",
		scope: "client",
		requiredBy: "optional",
		description:
			"Redirect URL template (with {brandId} placeholder) for sending users back to the parent app after onboarding.",
	},
	{
		name: "VITE_AUTH0_DOMAIN",
		scope: "client",
		requiredBy: "optional",
		description: "Auth0 domain exposed to the client.",
	},
	{
		name: "VITE_AUTH0_CLIENT_ID",
		scope: "client",
		requiredBy: "optional",
		description: "Auth0 client ID exposed to the client.",
	},
	{
		name: "BLOB_READ_WRITE_TOKEN",
		scope: "server",
		requiredBy: "optional",
		wwwOnly: true,
		description: "Vercel Blob token (www competitor screenshots).",
	},
	{
		name: "SENTRY_DSN",
		scope: "server",
		requiredBy: "optional",
		description: "Sentry DSN for server-side error reporting.",
	},
	{
		name: "SENTRY_TRACES_SAMPLE_RATE",
		scope: "server",
		requiredBy: "optional",
		description:
			"Scales how much is traced in Sentry, from 0 to 1 (default 1). The web app traces this share of requests; the worker multiplies its per-queue rates by it. The web app also reads it at build time for the browser.",
	},
	{
		name: "SENTRY_ORG",
		scope: "server",
		requiredBy: "optional",
		description: "Sentry org slug for sourcemap upload at build time.",
	},
	{
		name: "SENTRY_PROJECT",
		scope: "server",
		requiredBy: "optional",
		description: "Sentry project slug for sourcemap upload at build time.",
	},
	{
		name: "SENTRY_AUTH_TOKEN",
		scope: "server",
		requiredBy: "optional",
		description: "Sentry auth token for sourcemap upload at build time.",
	},
	{
		name: "VITE_SENTRY_DSN",
		scope: "client",
		requiredBy: "optional",
		description: "Sentry DSN for browser error reporting.",
	},
	{
		name: "VITE_POSTHOG_KEY",
		scope: "client",
		requiredBy: "optional",
		description: "PostHog project API key override.",
	},
	{
		name: "VITE_CHART_COLORS",
		scope: "client",
		requiredBy: "optional",
		description: "Comma-separated chart color palette override.",
	},
	{
		name: "DISABLE_TELEMETRY",
		scope: "server",
		requiredBy: "optional",
		description: "Set to any value to disable telemetry.",
	},
	// Required so a cloud deployment fails startup validation without its Stripe
	// and Resend credentials.
	{
		name: "STRIPE_SECRET_KEY",
		scope: "server",
		requiredBy: ["cloud"],
		description: "Stripe secret API key (sk_...) for subscription billing.",
	},
	{
		name: "STRIPE_WEBHOOK_SECRET",
		scope: "server",
		requiredBy: ["cloud"],
		description: "Stripe webhook signing secret (whsec_...) for verifying billing webhooks.",
	},
	{
		name: "RESEND_API_KEY",
		scope: "server",
		requiredBy: ["cloud"],
		description: "Resend API key for transactional email.",
	},
	{
		name: "GOOGLE_CLIENT_ID",
		scope: "server",
		requiredBy: ["cloud"],
		description: "Google OAuth client ID for cloud social sign-in.",
	},
	{
		name: "GOOGLE_CLIENT_SECRET",
		scope: "server",
		requiredBy: ["cloud"],
		description: "Google OAuth client secret.",
	},
	{
		name: "RESEND_FROM_EMAIL",
		scope: "server",
		requiredBy: ["cloud"],
		description:
			"Sender address for transactional email, in the form: Elmo <notifications@updates.example.com>. The domain must be verified in Resend.",
	},
	{
		name: "TURNSTILE_SECRET_KEY",
		scope: "server",
		requiredBy: "optional",
		description:
			"Cloud only: Cloudflare Turnstile secret key. When set, email sign-up, sign-in, password reset, and verification resend require a Turnstile token. Also used by the www AI visibility checker, which refuses every check in production without it.",
	},
	{
		name: "VITE_TURNSTILE_SITE_KEY",
		scope: "client",
		requiredBy: "optional",
		description:
			"Cloud only: Cloudflare Turnstile site key for the widget on the email auth forms. Also used by the www AI visibility checker widget.",
	},
];

/**
 * OpenAI first, as the cheapest with the best recall in compare-onboarding runs,
 * then the same model via OpenRouter. Here so startup validation can require one.
 */
export const RESEARCH_PROVIDER_PREFERENCE = [
	"openai-api",
	"openrouter",
	"anthropic-api",
	"mistral-api",
	"zai-api",
	"gemini-api",
] as const;

export const CREDENTIAL_ENV_NAMES: ReadonlySet<string> = new Set(
	ENV_REGISTRY.filter((spec) => spec.requiredBy === "dynamic-scrape-targets" && spec.provider).map((spec) => spec.name),
);
