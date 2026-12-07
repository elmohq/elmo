import { createFileRoute, notFound, useRouter } from "@tanstack/react-router";
import { Alert, AlertDescription } from "@workspace/ui/components/alert";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@workspace/ui/components/select";
import { useState } from "react";
import { WriteErrorMessage } from "@/components/write-error-message";
import { trackEvent } from "@/lib/posthog";
import { pageHead } from "@/lib/route-head";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages.js";
import { getLocale } from "@/paraglide/runtime.js";
import { cancelInvitationFn, inviteTeamMemberFn, listTeamFn, removeTeamMemberFn, type TeamData } from "@/server/team";

function roleLabel(role: string): string {
	if (role === "owner") return m.settings_members_owner();
	if (role === "admin") return m.common_admin();
	if (role === "member") return m.settings_members_member();
	return role;
}

export const Route = createFileRoute("/_authed/app/org/$org/settings/members")({
	staticData: { crumb: m.common_team },
	beforeLoad: ({ context }) => {
		if (context.clientConfig && !context.clientConfig.features.teamInvites) {
			throw notFound();
		}
	},
	loader: ({ context }): Promise<TeamData> => listTeamFn({ data: { organizationId: context.organization.id } }),
	head: pageHead({ description: m.settings_members_invite_teammates_and_manage_team_members }),
	component: TeamSettingsPage,
});

function TeamSettingsPage() {
	const { members, invitations, currentUserId, organization } = Route.useLoaderData();
	const organizationId = organization.id;
	const writeError = useWriteErrorMessage();
	const router = useRouter();
	const [inviteEmail, setInviteEmail] = useState("");
	const [inviteRole, setInviteRole] = useState<"member" | "admin">("member");
	const [inviting, setInviting] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function handleInvite(e: React.FormEvent) {
		e.preventDefault();
		setError(null);
		setInviting(true);
		try {
			await inviteTeamMemberFn({ data: { organizationId, email: inviteEmail, role: inviteRole } });
			trackEvent("team_member_invited", { role: inviteRole });
			setInviteEmail("");
			setInviteRole("member");
			await router.invalidate();
		} catch (err) {
			setError(writeError(err, m.settings_members_failed_to_send_invitation()));
		} finally {
			setInviting(false);
		}
	}

	async function handleRemove(memberId: string) {
		setError(null);
		try {
			await removeTeamMemberFn({ data: { organizationId, memberId } });
			await router.invalidate();
		} catch (err) {
			setError(writeError(err, m.settings_members_failed_to_remove_member()));
		}
	}

	async function handleCancel(invitationId: string) {
		setError(null);
		try {
			await cancelInvitationFn({ data: { organizationId, invitationId } });
			await router.invalidate();
		} catch (err) {
			setError(writeError(err, m.settings_members_failed_to_cancel_invitation()));
		}
	}

	return (
		<div className="space-y-6">
			<h1 className="text-3xl font-bold">{m.common_team()}</h1>

			{error && (
				<Alert variant="destructive">
					<AlertDescription>
						<WriteErrorMessage message={error} />
					</AlertDescription>
				</Alert>
			)}

			<form onSubmit={handleInvite} className="flex flex-wrap items-end gap-3">
				<div className="flex flex-col gap-2">
					<Label htmlFor="invite-email">{m.common_email()}</Label>
					<Input
						id="invite-email"
						type="email"
						placeholder="teammate@example.com"
						value={inviteEmail}
						onChange={(e) => setInviteEmail(e.target.value)}
						required
						autoComplete="off"
						data-lpignore="true"
						data-1p-ignore
						data-bwignore
						className="w-64"
					/>
				</div>
				<div className="flex flex-col gap-2">
					<Label htmlFor="invite-role">{m.settings_members_role()}</Label>
					<Select
						items={{ member: m.settings_members_member(), admin: m.common_admin() }}
						value={inviteRole}
						onValueChange={(value) => setInviteRole(value as "member" | "admin")}
					>
						<SelectTrigger id="invite-role" className="w-32">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="member">{m.settings_members_member()}</SelectItem>
							<SelectItem value="admin">{m.common_admin()}</SelectItem>
						</SelectContent>
					</Select>
				</div>
				<Button type="submit" disabled={inviting}>
					{inviting ? m.settings_members_inviting() : m.settings_members_invite()}
				</Button>
			</form>

			<div className="space-y-3">
				<h2 className="text-lg font-semibold">{m.settings_members_members()}</h2>
				<div className="divide-y rounded-md border">
					{members.map((member) => (
						<div key={member.id} className="flex items-center justify-between gap-3 p-3">
							<div className="min-w-0">
								<p className="truncate font-medium">{member.name}</p>
								<p className="truncate text-sm text-muted-foreground">{member.email}</p>
							</div>
							<div className="flex shrink-0 items-center gap-3">
								<Badge variant="secondary">{roleLabel(member.role)}</Badge>
								{member.userId !== currentUserId && (
									<Button type="button" variant="outline" size="sm" onClick={() => handleRemove(member.id)}>
										{m.settings_members_remove()}
									</Button>
								)}
							</div>
						</div>
					))}
				</div>
			</div>

			{invitations.length > 0 && (
				<div className="space-y-3">
					<h2 className="text-lg font-semibold">{m.settings_members_pending_invitations()}</h2>
					<div className="divide-y rounded-md border">
						{invitations.map((inv) => (
							<div key={inv.id} className="flex items-center justify-between gap-3 p-3">
								<div className="min-w-0">
									<p className="truncate font-medium">{inv.email}</p>
									<p className="text-sm text-muted-foreground">
										{m.settings_members_expires({ date: new Date(inv.expiresAt).toLocaleDateString(getLocale()) })}
									</p>
								</div>
								<div className="flex shrink-0 items-center gap-3">
									<Badge variant="secondary">{roleLabel(inv.role ?? "member")}</Badge>
									<Button type="button" variant="outline" size="sm" onClick={() => handleCancel(inv.id)}>
										{m.common_cancel()}
									</Button>
								</div>
							</div>
						))}
					</div>
				</div>
			)}
		</div>
	);
}
