import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useRouteContext } from "@tanstack/react-router";
import type { ClientConfig } from "@workspace/config/types";
import { authClient } from "@workspace/lib/auth/client";
import { Alert, AlertDescription } from "@workspace/ui/components/alert";
import { Button, buttonVariants } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { useState } from "react";
import FullPageCard from "@/components/full-page-card";
import { buildTitle, getAppName } from "@/lib/route-head";
import { m } from "@/paraglide/messages";

export const Route = createFileRoute("/_authed/change-password")({
	head: ({ match }) => {
		const appName = getAppName(match);
		return {
			meta: [
				{ title: buildTitle(m.change_password(), { appName }) },
				{ name: "description", content: m.change_password_for_your() },
			],
		};
	},
	component: ChangePasswordPage,
});

function ChangePasswordPage() {
	const { clientConfig } = useRouteContext({ strict: false }) as { clientConfig?: ClientConfig };

	if (clientConfig?.mode === "demo" || clientConfig?.mode === "whitelabel") {
		return (
			<FullPageCard
				title={m.change_password()}
				subtitle={clientConfig.mode === "demo" ? m.password_changes_are_disabled() : m.change_your_password_with()}
				showBackButton
			/>
		);
	}

	return <PasswordAccountGate />;
}

function PasswordAccountGate() {
	const accounts = useQuery({
		queryKey: ["auth", "accounts"],
		queryFn: async () => {
			const result = await authClient.listAccounts();
			if (result.error) throw new Error(result.error.message);
			return result.data;
		},
	});

	if (accounts.isPending) return null;

	if (accounts.data && !accounts.data.some((account) => account.providerId === "credential")) {
		return (
			<FullPageCard title={m.change_password()} subtitle={m.you_dont_have_password()} showBackButton>
				<Link to="/auth/forgot-password" className={buttonVariants({ className: "w-full" })}>
					{m.set_password()}
				</Link>
			</FullPageCard>
		);
	}

	return <ChangePasswordForm />;
}

function ChangePasswordForm() {
	const [currentPassword, setCurrentPassword] = useState("");
	const [newPassword, setNewPassword] = useState("");
	const [confirmPassword, setConfirmPassword] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [loading, setLoading] = useState(false);
	const [updated, setUpdated] = useState(false);

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault();
		setError(null);
		if (newPassword !== confirmPassword) {
			setError(m.passwords_do_not_match());
			return;
		}
		setLoading(true);

		try {
			const result = await authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: true });
			if (result.error) {
				setError(result.error.message ?? m.failed_to_change_password());
				setLoading(false);
				return;
			}
			setUpdated(true);
		} catch {
			setError(m.something_went_wrong_please());
			setLoading(false);
		}
	}

	if (updated) {
		return (
			<FullPageCard title={m.password_updated()} subtitle={m.your_password_has_been()}>
				<Link to="/app" className={buttonVariants({ className: "w-full" })}>
					{m.continue_action()}
				</Link>
			</FullPageCard>
		);
	}

	return (
		<FullPageCard title={m.change_password()} subtitle={m.enter_your_current_password()}>
			<form onSubmit={handleSubmit} className="space-y-4 w-full">
				{error && (
					<Alert variant="destructive">
						<AlertDescription>{error}</AlertDescription>
					</Alert>
				)}
				<div className="space-y-2">
					<Label htmlFor="current-password">{m.current_password()}</Label>
					<Input
						id="current-password"
						type="password"
						placeholder={m.current_password_placeholder()}
						value={currentPassword}
						onChange={(e) => setCurrentPassword(e.target.value)}
						required
						autoComplete="current-password"
						autoFocus
					/>
				</div>
				<div className="space-y-2">
					<Label htmlFor="new-password">{m.new_password()}</Label>
					<Input
						id="new-password"
						type="password"
						placeholder={m.new_password()}
						value={newPassword}
						onChange={(e) => setNewPassword(e.target.value)}
						required
						autoComplete="new-password"
						minLength={8}
					/>
				</div>
				<div className="space-y-2">
					<Label htmlFor="confirm-password">{m.confirm_new_password()}</Label>
					<Input
						id="confirm-password"
						type="password"
						placeholder={m.confirm_new_password_placeholder()}
						value={confirmPassword}
						onChange={(e) => setConfirmPassword(e.target.value)}
						required
						autoComplete="new-password"
						minLength={8}
					/>
				</div>
				<Button type="submit" className="w-full" disabled={loading}>
					{loading ? m.changing() : m.change_password()}
				</Button>
			</form>
		</FullPageCard>
	);
}
