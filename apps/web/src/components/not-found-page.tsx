import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@workspace/ui/components/skeleton";
import FullPageCard from "@/components/full-page-card";
import { OrganizationDirectory } from "@/components/organization-directory";
import { organizationsQuery } from "@/lib/organizations/queries";
import { m } from "@/paraglide/messages.js";

export function NotFoundPage() {
	const title = m.common_404_not_found();
	const subtitle = m.not_found_page_that_page_doesnt_exist_or_moved();
	const { data, isLoading } = useQuery(organizationsQuery);

	if (isLoading) {
		return (
			<FullPageCard title={title} subtitle={subtitle}>
				<div className="flex min-w-[240px] flex-col space-y-3">
					<Skeleton className="h-10 w-full" />
					<Skeleton className="h-10 w-full" />
				</div>
			</FullPageCard>
		);
	}

	if (!data?.signedIn) {
		return <FullPageCard title={title} subtitle={subtitle} showBackButton={true} />;
	}

	return (
		<FullPageCard logoHref="/app" title={title} subtitle={subtitle} showBackButton={data.organizations.length === 0}>
			{data.organizations.length > 0 ? <OrganizationDirectory organizations={data.organizations} /> : undefined}
		</FullPageCard>
	);
}
