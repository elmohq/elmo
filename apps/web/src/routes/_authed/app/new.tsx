import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { useState } from "react";
import FullPageCard from "@/components/full-page-card";
import { WriteErrorMessage } from "@/components/write-error-message";
import { useOrganizationsChanged } from "@/hooks/use-organizations";
import { pageHead } from "@/lib/route-head";
import { useWriteErrorMessage } from "@/lib/write-errors";
import { m } from "@/paraglide/messages";
import { createOrganizationFn } from "@/server/organizations";

export const Route = createFileRoute("/_authed/app/new")({
	staticData: { crumb: m.new_organization },
	beforeLoad: ({ context }) => {
		if (!context.clientConfig?.features.canCreateOrganizations) {
			throw redirect({ to: "/app" });
		}
	},
	head: pageHead({
		title: m.new_organization,
		description: m.create_organization_to_hold,
	}),
	component: NewOrganizationPage,
});

function NewOrganizationPage() {
	const organizationsChanged = useOrganizationsChanged();
	const navigate = useNavigate();
	const writeError = useWriteErrorMessage();
	const [name, setName] = useState("");
	const [isLoading, setIsLoading] = useState(false);
	const [error, setError] = useState("");

	const trimmed = name.trim();

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault();
		if (trimmed.length === 0) return;
		setError("");
		setIsLoading(true);
		try {
			const { slug } = await createOrganizationFn({ data: { name: trimmed } });
			await organizationsChanged(() => navigate({ to: "/app/org/$org/settings", params: { org: slug } }));
		} catch (err) {
			setError(writeError(err, m.could_not_create_organization()));
			setIsLoading(false);
		}
	}

	return (
		<FullPageCard title={m.create_an_organization()} subtitle={m.an_organization_holds_its()} showBackButton>
			<form onSubmit={handleSubmit} className="space-y-4">
				<div className="space-y-2">
					<Label htmlFor="organization-name">{m.organization_name()}</Label>
					<Input
						id="organization-name"
						value={name}
						onChange={(e) => setName(e.target.value)}
						placeholder={m.acme()}
						required
						disabled={isLoading}
					/>
				</div>

				{error && (
					<p className="text-sm text-destructive">
						<WriteErrorMessage message={error} />
					</p>
				)}

				<Button type="submit" className="w-full" disabled={isLoading || trimmed.length === 0}>
					{isLoading ? m.creating() : m.create_organization()}
				</Button>
			</form>
		</FullPageCard>
	);
}
