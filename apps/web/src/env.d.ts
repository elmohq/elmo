/// <reference types="vite/client" />

// Every var here must have an entry in packages/config/src/env-registry.ts
// (enforced by env-registry.test.ts).

interface ImportMetaEnv {
	// Branding (whitelabel only - local/demo use server-side defaults)
	readonly VITE_APP_NAME?: string;
	readonly VITE_APP_ICON?: string;
	readonly VITE_APP_URL?: string;
	readonly VITE_APP_PARENT_NAME?: string;
	readonly VITE_APP_PARENT_URL?: string;
	readonly VITE_OPTIMIZATION_URL_TEMPLATE?: string;
	readonly VITE_ONBOARDING_REDIRECT_URL_TEMPLATE?: string;
	readonly VITE_CHART_COLORS?: string;

	// Auth0 (whitelabel)
	readonly VITE_AUTH0_DOMAIN?: string;
	readonly VITE_AUTH0_CLIENT_ID?: string;

	readonly VITE_PLAUSIBLE_DOMAIN?: string;
	readonly VITE_CLARITY_PROJECT_ID?: string;
	readonly VITE_POSTHOG_KEY?: string;
	readonly VITE_TURNSTILE_SITE_KEY?: string;
	readonly VITE_SENTRY_DSN?: string;
	// Set by Vite `define` from the server's ENVIRONMENT and SENTRY_TRACES_SAMPLE_RATE.
	readonly VITE_SENTRY_ENVIRONMENT?: string;
	readonly VITE_SENTRY_TRACES_SAMPLE_RATE?: number;
}

interface ImportMeta {
	readonly env: ImportMetaEnv;
}

declare global {
	// Injected by Vite `define`.
	const __APP_VERSION__: string;
	namespace NodeJS {
		interface ProcessEnv {
			readonly DEPLOYMENT_MODE: string;
			readonly DATABASE_URL: string;
			readonly DATABASE_POOL_MAX?: string;
			readonly APP_URL?: string;
			readonly SCRAPE_TARGETS?: string;
			readonly OPENAI_API_KEY: string;
			readonly OPENAI_BASE_URL?: string;
			readonly ANTHROPIC_API_KEY: string;
			readonly MISTRAL_API_KEY?: string;
			readonly GEMINI_API_KEY?: string;
			readonly ZAI_API_KEY?: string;
			readonly ZAI_BASE_URL?: string;
			readonly GREENPT_API_KEY?: string;
			readonly GREENPT_BASE_URL?: string;
			readonly OPENROUTER_API_KEY?: string;
			readonly SEARCHAPI_API_KEY?: string;
			readonly OLOSTEP_API_KEY?: string;
			readonly BRIGHTDATA_API_TOKEN?: string;
			readonly OXYLABS_USERNAME?: string;
			readonly OXYLABS_PASSWORD?: string;
			readonly CLORO_API_KEY?: string;
			readonly TYPESAFE_API_KEY?: string;
			readonly REPROCESS_DAYS?: string;
			readonly JINA_API_KEY?: string;
			readonly ONBOARDING_LLM_TARGET?: string;
			readonly ELMO_ENCRYPTION_KEY?: string;
			readonly ELMO_ENCRYPTION_KEY_OLD?: string;
			readonly DATAFORSEO_LOGIN: string;
			readonly DATAFORSEO_PASSWORD: string;
			readonly BETTER_AUTH_SECRET?: string;
			readonly AUTH0_DOMAIN?: string;
			readonly AUTH0_AUDIENCE?: string;
			readonly AUTH0_SCOPE?: string;
			readonly AUTH0_MGMT_API_DOMAIN?: string;
			readonly AUTH0_CLIENT_ID?: string;
			readonly AUTH0_CLIENT_SECRET?: string;
			readonly ADMIN_AUTH0_SUB?: string;
			readonly ADMIN_API_KEYS?: string;
			readonly DEFAULT_BRAND_DOMAINS?: string;
			readonly CLOUD_SIGNUP_ALLOWLIST?: string;
			readonly ENVIRONMENT?: string;
			readonly SENTRY_DSN?: string;
			readonly SENTRY_ORG?: string;
			readonly SENTRY_PROJECT?: string;
			readonly SENTRY_AUTH_TOKEN?: string;
			readonly SENTRY_TRACES_SAMPLE_RATE?: string;
			readonly DISABLE_TELEMETRY?: string;
			readonly STRIPE_SECRET_KEY?: string;
			readonly STRIPE_WEBHOOK_SECRET?: string;
			readonly RESEND_API_KEY?: string;
			readonly GOOGLE_CLIENT_ID?: string;
			readonly GOOGLE_CLIENT_SECRET?: string;
			readonly RESEND_FROM_EMAIL?: string;
			readonly TURNSTILE_SECRET_KEY?: string;
		}
	}
}

export {};
