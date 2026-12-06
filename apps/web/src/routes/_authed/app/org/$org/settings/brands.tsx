import { createFileRoute, Link } from "@tanstack/react-router";
import { buttonVariants } from "@workspace/ui/components/button";
import { OrganizationRowIcon } from "@/components/organization-row-icon";
import { useOrganization } from "@/hooks/use-organizations";
import { organizationTree } from "@/lib/organizations/tree";
import { pageHead } from "@/lib/route-head";
import { m } from "@/paraglide/messages.js";

export const Route = createFileRoute("/_authed/app/org/$org/settings/brands")({
	staticData: { crumb: m.common_brands },
	head: pageHead({ description: m.settings_brands_the_brands_this_organization_tracks }),
	component: OrganizationBrandsPage,
});

function OrganizationBrandsPage() {
	const organization = useOrganization();
	const { children } = organizationTree(organization);

	return (
		<div className="max-w-2xl space-y-6">
			<h1 className="text-3xl font-bold">{m.common_brands()}</h1>

			<div className="flex flex-col gap-2">
				{organization.brands.length === 0 && (
					<p className="text-sm text-muted-foreground">{m.settings_brands_no_brands_yet()}</p>
				)}

				{children.map((row) => (
					<Link
						key={row.key}
						{...row.link}
						className={buttonVariants({
							variant: row.kind === "brand" ? "secondary" : "outline",
							className: "justify-start",
						})}
					>
						<OrganizationRowIcon row={row} size="md" />
						{row.label}
					</Link>
				))}

				{organization.brandCreation.kind === "denied" && (
					<p className="text-sm text-muted-foreground">{organization.brandCreation.message}</p>
				)}
			</div>
		</div>
	);
}
