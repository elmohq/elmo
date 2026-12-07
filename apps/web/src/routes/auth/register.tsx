/**
 * /auth/register - Account registration page
 *
 * Available in local mode for the single bootstrap signup and in cloud mode
 * for public self-serve signup. Cloud requires email verification before
 * sign-in and also offers Google OAuth.
 */

import { IconBrandGoogle } from "@tabler/icons-react";
import { createFileRoute, Link, useNavigate, useRouteContext } from "@tanstack/react-router";
import { CLOUD_ENTRY_PRICE_USD } from "@workspace/config/plans";
import type { ClientConfig } from "@workspace/config/types";
import { authClient } from "@workspace/lib/auth/client";
import { Alert, AlertDescription } from "@workspace/ui/components/alert";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { Separator } from "@workspace/ui/components/separator";
import { useState } from "react";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";
import { SalesFooterLinks, SalesPanel } from "@/components/auth/sales-panel";
import FullPageCard from "@/components/full-page-card";
import { LegalConsentNotice } from "@/components/legal-consent-notice";
import { RichMessage } from "@/components/rich-message";
import { CaptchaError, captchaFailedMessage, isCaptchaRejection, useTurnstile } from "@/hooks/use-turnstile";
import { type AttributionParams, attributionParams } from "@/lib/attribution";
import { safeReturnTo } from "@/lib/return-to";
import { buildTitle, getAppName } from "@/lib/route-head";
import { m } from "@/paraglide/messages.js";

export const Route = createFileRoute("/auth/register")({
	validateSearch: (search: Record<string, unknown>): { returnTo?: string } & AttributionParams => ({
		...(typeof search.returnTo === "string" ? { returnTo: search.returnTo } : {}),
		...attributionParams(search),
	}),
	head: ({ match }) => {
		const appName = getAppName(match);
		return {
			meta: [
				{ title: buildTitle(m.auth_register_sign_up(), { appName }) },
				{ name: "description", content: m.auth_register_create_an_account() },
			],
		};
	},
	component: RegisterPage,
});

function RegisterPage() {
	const search = Route.useSearch();
	const { returnTo } = search;
	const context = useRouteContext({ strict: false }) as { clientConfig?: ClientConfig };
	const canRegister = context.clientConfig?.canRegister ?? false;

	if (!canRegister) {
		window.location.href = "/auth/login";
		return null;
	}

	return (
		<RegisterForm
			returnTo={returnTo}
			attribution={attributionParams(search)}
			isCloud={context.clientConfig?.mode === "cloud"}
			hasUsers={context.clientConfig?.hasUsers ?? false}
		/>
	);
}

export function RegisterForm({
	returnTo,
	attribution,
	isCloud,
	hasUsers,
}: {
	returnTo?: string;
	attribution?: AttributionParams;
	isCloud?: boolean;
	/** A local instance before its bootstrap signup has nowhere to send an existing account. */
	hasUsers?: boolean;
}) {
	const navigate = useNavigate();
	const [name, setName] = useState("");
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [loading, setLoading] = useState(false);
	const [pendingVerification, setPendingVerification] = useState(false);
	const turnstile = useTurnstile();
	const source = isCloud ? "cloud-signup" : "self-hosted-signup";

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault();
		setError(null);
		setLoading(true);

		try {
			const result = await authClient.signUp.email({
				email,
				password,
				name,
				...(isCloud && { callbackURL: safeReturnTo(returnTo) }),
				fetchOptions: { headers: await turnstile.getCaptchaHeaders() },
			});

			if (result.error) {
				setError(
					isCaptchaRejection(result.error)
						? captchaFailedMessage()
						: (result.error.message ?? m.auth_register_registration_failed()),
				);
				setLoading(false);
				return;
			}

			if (isCloud) {
				setPendingVerification(true);
				setLoading(false);
				return;
			}

			navigate({ to: returnTo ?? "/app" });
		} catch (err) {
			setError(err instanceof CaptchaError ? err.message : m.auth_login_something_went_wrong_please_try_again());
			setLoading(false);
		}
	}

	if (pendingVerification) {
		return <CheckYourEmail email={email} returnTo={returnTo} />;
	}

	return (
		<AuthSplitLayout
			title={
				isCloud ? m.auth_register_start_tracking_your_ai_visibility() : m.auth_register_create_your_admin_account()
			}
			subtitle={
				isCloud
					? m.auth_register_plans_start_at_mo_cancel_any({ CLOUD_ENTRY_PRICE_USD })
					: m.auth_register_this_is_the_owner_account_for()
			}
			pitch={<SalesPanel variant={isCloud ? "cloud" : "self-hosted"} source={source} />}
			footer={<SalesFooterLinks source={source} />}
		>
			{isCloud && (
				<div className="space-y-4 w-full pb-4">
					<Button
						type="button"
						variant="outline"
						className="w-full"
						onClick={() => authClient.signIn.social({ provider: "google", callbackURL: safeReturnTo(returnTo) })}
					>
						<IconBrandGoogle className="size-4" />
						{m.common_continue_with_google()}
					</Button>
					<LegalConsentNotice action="continuing with Google" />
					<div className="flex items-center gap-3">
						<Separator className="flex-1" />
						<span className="text-xs text-muted-foreground">{m.common_or()}</span>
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
					<Label htmlFor="name">{m.common_name()}</Label>
					<Input
						id="name"
						type="text"
						placeholder={m.auth_register_your_name()}
						value={name}
						onChange={(e) => setName(e.target.value)}
						required
						autoComplete="name"
						autoFocus
					/>
				</div>
				<div className="space-y-2">
					<Label htmlFor="email">{m.common_email()}</Label>
					<Input
						id="email"
						type="email"
						placeholder="you@example.com"
						value={email}
						onChange={(e) => setEmail(e.target.value)}
						required
						autoComplete="email"
					/>
				</div>
				<div className="space-y-2">
					<Label htmlFor="password">{m.common_password()}</Label>
					<Input
						id="password"
						type="password"
						placeholder={m.auth_register_create_a_password()}
						value={password}
						onChange={(e) => setPassword(e.target.value)}
						required
						autoComplete="new-password"
						minLength={isCloud ? 8 : 6}
					/>
				</div>
				{turnstile.widget}
				<Button type="submit" className="w-full" disabled={loading}>
					{loading ? m.auth_register_creating_account() : m.auth_register_create_account()}
				</Button>
				<LegalConsentNotice action="creating an account" />
			</form>
			{hasUsers && (
				<p className="text-sm text-muted-foreground pt-4">
					<RichMessage
						message={m.auth_register_have_account_sign_in}
						tags={{
							login: (children) => (
								<Link
									to="/auth/login"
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

function CheckYourEmail({ email, returnTo }: { email: string; returnTo?: string }) {
	const [resending, setResending] = useState(false);
	const [resendError, setResendError] = useState<string | null>(null);
	const turnstile = useTurnstile();

	async function handleResend() {
		setResending(true);
		setResendError(null);
		try {
			const result = await authClient.sendVerificationEmail({
				email,
				callbackURL: safeReturnTo(returnTo),
				fetchOptions: { headers: await turnstile.getCaptchaHeaders() },
			});
			if (isCaptchaRejection(result.error)) setResendError(captchaFailedMessage());
			else if (result.error) setResendError(result.error.message ?? "Couldn't resend the email. Please try again.");
		} catch (err) {
			setResendError(err instanceof CaptchaError ? err.message : "Something went wrong. Please try again.");
		} finally {
			setResending(false);
		}
	}

	return (
		<FullPageCard
			title={m.common_check_your_email()}
			subtitle={m.auth_register_we_sent_a_verification_link_to({ email })}
		>
			<div className="space-y-4 w-full">
				<p className="text-sm text-muted-foreground text-center">{m.auth_register_click_the_link_in_the_email()}</p>
				{resendError && (
					<Alert variant="destructive">
						<AlertDescription>{resendError}</AlertDescription>
					</Alert>
				)}
				{turnstile.widget}
				<Button type="button" variant="outline" className="w-full" onClick={handleResend} disabled={resending}>
					{resending ? m.common_sending() : m.auth_register_resend_verification_email()}
				</Button>
			</div>
		</FullPageCard>
	);
}
