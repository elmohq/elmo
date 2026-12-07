import { createFileRoute, Link } from "@tanstack/react-router";
import { buttonVariants } from "@workspace/ui/components/button";
import { useBrandParams } from "@/hooks/use-route-params";
import { m } from "@/paraglide/messages.js";

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand/$")({
	staticData: { crumb: m.common_not_found },
	component: BrandSubpathNotFound,
});

function BrandSubpathNotFound() {
	const params = useBrandParams();

	return (
		<div className="space-y-0">
			<div className="mb-4">
				<h1 className="text-3xl font-bold tracking-tight">{m.common_404_not_found()}</h1>
				<p className="text-muted-foreground mt-1">{m.not_found_the_page_youre_looking_for_doesnt_exist()}</p>
			</div>

			<div className="pt-2">
				<Link to="/app/org/$org/brand/$brand" params={params} className={buttonVariants({ variant: "outline" })}>
					{m.common_go_back()}
				</Link>
			</div>
		</div>
	);
}
