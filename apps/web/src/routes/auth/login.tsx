/**
 * /auth/login - Login page
 *
 * Local/cloud modes: email/password form beside the sales panel.
 * Demo mode: signs in to the shared account automatically — a demo visitor
 * is already looking, and has nothing to buy.
 * Whitelabel mode: auto-redirects to Auth0 SSO (no form shown).
 */

import { IconBrandGoogle } from "@tabler/icons-react";
import { createFileRoute, Link, redirect, useNavigate, useRouteContext, useRouter } from "@tanstack/react-router";
import { MCP_AUTHORIZE_ENDPOINT } from "@workspace/config/constants";
import type { ClientConfig } from "@workspace/config/types";
import { authClient } from "@workspace/lib/auth/client";
import { Alert, AlertDescription } from "@workspace/ui/components/alert";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { Separator } from "@workspace/ui/components/separator";
import { useEffect, useState } from "react";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";
import { SalesFooterLinks, SalesPanel } from "@/components/auth/sales-panel";
import FullPageCard from "@/components/full-page-card";
import { LegalConsentNotice } from "@/components/legal-consent-notice";
import { RichMessage } from "@/components/rich-message";
import { CaptchaError, captchaFailedMessage, isCaptchaRejection, useTurnstile } from "@/hooks/use-turnstile";
import { type AttributionParams, attributionParams } from "@/lib/attribution";
import { safeReturnTo } from "@/lib/return-to";
import { buildTitle, getAppName } from "@/lib/route-head";
import { viewerQuery } from "@/lib/viewer/queries";
import { m } from "@/paraglide/messages";

/**
 * When the OAuth plugin sent the browser here mid-flow, handing the signed query
 * back to the authorization endpoint resumes it — including for the paths that
 * leave for an identity provider, where the request is gone on return.
 */
function postSignInDestination(search: LoginSearch): string {
	if (!search.sig) return safeReturnTo(search.returnTo);
	const query = new URLSearchParams(
		Object.entries(search).flatMap(([key, value]) =>
			value === undefined ? [] : [[key, String(value)] as [string, string]],
		),
	);
	return `${MCP_AUTHORIZE_ENDPOINT}?${query}`;
}

/** A passthrough: the plugin signs the whole query, so a dropped parameter is a
 * signature that no longer verifies. */
interface LoginSearch extends AttributionParams {
	returnTo?: string;
	sig?: string;
}

export const Route = createFileRoute("/auth/login")({
	validateSearch: (search: Record<string, unknown>): LoginSearch => search,
	beforeLoad: async ({ context, search }) => {
		// The authorization endpoint can send a signed-in browser back here to
		// sign in again, so forwarding to it could go round forever.
		if (search.sig) return;
		const viewer = await context.queryClient.fetchQuery({ ...viewerQuery, staleTime: 0 }).catch(() => null);
		if (viewer) throw redirect({ href: safeReturnTo(search.returnTo), reloadDocument: true });
	},
	head: ({ match }) => {
		const appName = getAppName(match);
		return {
			meta: [
				{ title: buildTitle(m.sign_in(), { appName }) },
				{ name: "description", content: m.sign_in_to_your_account() },
			],
		};
	},
	component: LoginPage,
});

function LoginPage() {
	const search = Route.useSearch();
	const { returnTo } = search;
	const destination = postSignInDestination(search);
	const context = useRouteContext({ strict: false }) as { clientConfig?: ClientConfig };
	const mode = context.clientConfig?.mode;
	const canRegister = context.clientConfig?.canRegister ?? false;
	const hasUsers = context.clientConfig?.hasUsers ?? false;
	const router = useRouter();

	useEffect(() => {
		const recheck = () => void router.invalidate();
		window.addEventListener("focus", recheck);
		return () => window.removeEventListener("focus", recheck);
	}, [router]);

	if (mode === "whitelabel") {
		return <SSOLogin destination={destination} />;
	}

	if (mode === "demo") {
		return <DemoLogin destination={destination} />;
	}

	if (mode === "local" && !hasUsers) {
		window.location.href = "/auth/register";
		return null;
	}

	return (
		<EmailPasswordLogin
			destination={destination}
			returnTo={returnTo}
			attribution={attributionParams(search)}
			isCloud={mode === "cloud"}
			canRegister={canRegister}
		/>
	);
}

export function SSOLogin({ destination = "/app" }: { destination?: string }) {
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		let cancelled = false;

		authClient.signIn
			.sso({ providerId: "auth0-whitelabel", callbackURL: destination })
			.then((result) => {
				if (cancelled) return;
				if (result.error) {
					setError(result.error.message ?? m.failed_to_start_sign());
				}
			})
			.catch(() => {
				if (!cancelled) {
					setError(m.something_went_wrong_please());
				}
			});

		return () => {
			cancelled = true;
		};
	}, [destination]);

	if (error) return <SignInFailed error={error} />;

	return <FullPageCard title={m.signing_in()} subtitle={m.redirecting_to_your_identity()} />;
}

export function DemoLogin({ destination = "/app" }: { destination?: string }) {
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		let cancelled = false;

		authClient.signIn
			.email({ email: "demo@elmohq.com", password: "demo" })
			.then((result) => {
				if (cancelled) return;
				if (result.error) {
					setError(result.error.message ?? m.invalid_email_or_password());
					return;
				}
				window.location.href = destination;
			})
			.catch(() => {
				if (!cancelled) setError(m.something_went_wrong_please());
			});

		return () => {
			cancelled = true;
		};
	}, [destination]);

	if (error) return <SignInFailed error={error} />;

	return <FullPageCard title={m.signing_in()} subtitle={m.opening_demo_account()} />;
}

function SignInFailed({ error }: { error: string }) {
	return (
		<FullPageCard title={m.sign_in()}>
			<div className="w-full space-y-4">
				<Alert variant="destructive">
					<AlertDescription>{error}</AlertDescription>
				</Alert>
				<Button className="w-full" onClick={() => window.location.reload()}>
					{m.try_again()}
				</Button>
			</div>
		</FullPageCard>
	);
}

function signInErrorMessage(error: { code?: string; message?: string }, isCloud?: boolean) {
	if (isCloud && error.code === "EMAIL_NOT_VERIFIED") {
		return m.please_verify_your_email();
	}
	if (isCaptchaRejection(error)) return captchaFailedMessage();
	return error.message ?? m.invalid_email_or_password();
}

function LastUsedBadge() {
	// The leading space keeps the button's accessible name "Sign In Last Used" rather than "Sign InLast Used".
	return (
		<>
			{" "}
			<Badge variant="secondary" className="pointer-events-none absolute -top-3 right-3">
				{m.last_used()}
			</Badge>
		</>
	);
}

export function EmailPasswordLogin({
	destination = "/app",
	returnTo,
	attribution,
	isCloud,
	canRegister,
}: {
	destination?: string;
	returnTo?: string;
	attribution?: AttributionParams;
	isCloud?: boolean;
	canRegister?: boolean;
}) {
	const navigate = useNavigate();
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [loading, setLoading] = useState(false);
	const [lastLoginMethod, setLastLoginMethod] = useState<string | null>(null);
	const source = isCloud ? "cloud-signin" : "self-hosted-signin";
	const turnstile = useTurnstile();

	useEffect(() => {
		setLastLoginMethod(isCloud ? authClient.getLastUsedLoginMethod() : null);
	}, [isCloud]);

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault();
		setError(null);
		setLoading(true);

		try {
			const result = await authClient.signIn.email({
				email,
				password,
				fetchOptions: { headers: await turnstile.getCaptchaHeaders() },
			});

			if (result.error) {
				// An expired authorization request; dropping it makes the next attempt
				// an ordinary sign-in.
				if ((result.error as { error?: string }).error === "invalid_signature") {
					// Through the router, so `destination` is recomputed.
					navigate({ to: "/auth/login", search: {}, replace: true });
					setError(m.that_connection_request_expired());
					setLoading(false);
					return;
				}
				setError(signInErrorMessage(result.error, isCloud));
				setLoading(false);
				return;
			}

			window.location.href = destination;
		} catch (err) {
			setError(err instanceof CaptchaError ? err.message : m.something_went_wrong_please());
			setLoading(false);
		}
	}

	return (
		<AuthSplitLayout
			title={m.welcome_back()}
			subtitle={isCloud ? m.check_in_on_your() : m.sign_in_to_your_elmo()}
			pitch={<SalesPanel variant={isCloud ? "cloud" : "self-hosted"} source={source} />}
			footer={<SalesFooterLinks source={source} />}
		>
			{isCloud && (
				<div className="space-y-4 w-full pb-4">
					<Button
						type="button"
						variant="outline"
						className="relative w-full"
						onClick={() => authClient.signIn.social({ provider: "google", callbackURL: destination })}
					>
						<IconBrandGoogle className="size-4" />
						{m.continue_with_google()}
						{lastLoginMethod === "google" && <LastUsedBadge />}
					</Button>
					<LegalConsentNotice action="continuing with Google" />
					<div className="flex items-center gap-3">
						<Separator className="flex-1" />
						<span className="text-xs text-muted-foreground">{m.or_divider()}</span>
						<Separator className="flex-1" />
					</div>
				</div>
			)}
			<form onSubmit={handleSubmit} className="space-y-4 w-full">
				{error && (
					<Alert variant="destructive">
						<AlertDescription>{error}</AlertDescription>
					</Alert>
				)}
				<div className="space-y-2">
					<Label htmlFor="email">{m.email()}</Label>
					<Input
						id="email"
						type="email"
						placeholder="you@example.com"
						value={email}
						onChange={(e) => setEmail(e.target.value)}
						required
						autoComplete="email"
						autoFocus
					/>
				</div>
				<div className="space-y-2">
					<div className="flex items-center justify-between">
						<Label htmlFor="password">{m.password()}</Label>
						{isCloud && (
							<Link to="/auth/forgot-password" className="text-xs text-primary hover:underline">
								{m.forgot_password()}
							</Link>
						)}
					</div>
					<Input
						id="password"
						type="password"
						placeholder={m.password()}
						value={password}
						onChange={(e) => setPassword(e.target.value)}
						required
						autoComplete="current-password"
					/>
				</div>
				{turnstile.widget}
				<Button type="submit" className="relative w-full" disabled={loading}>
					{loading ? m.signing_in() : m.sign_in()}
					{lastLoginMethod === "email" && <LastUsedBadge />}
				</Button>
			</form>
			{canRegister && (
				<p className="text-sm text-muted-foreground pt-4">
					<RichMessage
						message={m.dont_have_account_create}
						tags={{
							register: (children) => (
								<Link
									to="/auth/register"
									search={{ ...(returnTo ? { returnTo } : {}), ...attribution }}
									className="text-primary hover:underline font-medium"
								>
									{children}
								</Link>
							),
						}}
					/>
				</p>
			)}
		</AuthSplitLayout>
	);
}
