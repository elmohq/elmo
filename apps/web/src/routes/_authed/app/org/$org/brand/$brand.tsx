import { createFileRoute, notFound, Outlet, redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { brandSegment, canonicalBrandHref, resolveSegment } from "@workspace/lib/app-urls";
import { type BrandTrackingState, brandTrackingState, needsPlan } from "@workspace/lib/brand-state";
import { db } from "@workspace/lib/db/db";
import type { Brand } from "@workspace/lib/db/schema";
import { brands } from "@workspace/lib/db/schema";
import { getOrgBillingState } from "@workspace/lib/entitlements";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { brandDetailQuery } from "@/hooks/use-brands";
import { validateBrandFilterSearch } from "@/hooks/use-list-filters";
import { requireAuthSession, requireOrgAccess } from "@/lib/auth/helpers";
import { getAppName } from "@/lib/route-head";
import { m } from "@/paraglide/messages.js";

interface BrandData {
	brand: Brand;
	trackingState: BrandTrackingState;
	organizationId: string;
}

const getBrandData = createServerFn({ method: "GET" })
	.validator(z.object({ organizationId: z.string(), brandId: z.string() }))
	.handler(async ({ data }): Promise<BrandData | null> => {
		const session = await requireAuthSession();
		const [, brand] = await Promise.all([
			requireOrgAccess(session.user.id, data.organizationId),
			db.query.brands.findFirst({ where: eq(brands.id, data.brandId) }),
		]);

		if (!brand || brand.organizationId !== data.organizationId) {
			return null;
		}

		const { entitlements } = await getOrgBillingState(brand.organizationId);

		return {
			brand,
			trackingState: brandTrackingState(brand, entitlements),
			organizationId: brand.organizationId,
		};
	});

function BrandLayoutSkeleton() {
	return (
		<>
			<div className="space-y-2">
				<Skeleton className="h-9 w-48" />
				<Skeleton className="h-5 w-80" />
			</div>
			<div className="space-y-4">
				<Skeleton className="h-10 w-full" />
				<Skeleton className="h-64 w-full rounded-lg" />
				<Skeleton className="h-64 w-full rounded-lg" />
			</div>
		</>
	);
}

export const Route = createFileRoute("/_authed/app/org/$org/brand/$brand")({
	staticData: { shell: "brand" },
	validateSearch: validateBrandFilterSearch,
	beforeLoad: ({ params, location, context }): { brandId: string } => {
		const { brands: owned } = context.organization;
		const brand = resolveSegment(owned, params.brand);
		if (!brand) throw notFound();

		const canonical = brandSegment(brand);
		if (canonical !== params.brand) {
			throw redirect({ href: canonicalBrandHref(location, canonical), replace: true });
		}

		return { brandId: brand.id };
	},
	loader: async ({ context }): Promise<BrandData> => {
		// The server waits for it so its render and the browser's first one agree.
		const brandDetail = context.queryClient.prefetchQuery(brandDetailQuery(context.brandId));
		const [result] = await Promise.all([
			getBrandData({ data: { organizationId: context.organization.id, brandId: context.brandId } }),
			typeof window === "undefined" ? brandDetail : undefined,
		]);
		if (!result) throw notFound();

		if (needsPlan(result.trackingState)) {
			throw redirect({ to: "/choose-plan", search: { org: result.organizationId } });
		}

		return result;
	},
	head: ({ match, loaderData }) => {
		const appName = getAppName(match);
		const brandName = (loaderData as BrandData | undefined)?.brand?.name;
		return {
			meta: [
				{ title: brandName ? `${brandName} · ${appName}` : appName },
				{
					name: "description",
					content: brandName
						? m.overview_ai_visibility_tracking_for({ brandName })
						: m.overview_ai_visibility_tracking_and_optimization(),
				},
			],
		};
	},
	staleTime: 5 * 60 * 1000,
	pendingComponent: BrandLayoutSkeleton,
	component: () => <Outlet />,
});
