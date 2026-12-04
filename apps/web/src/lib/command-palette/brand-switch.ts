import type { LinkProps } from "@tanstack/react-router";
import { brandLinkParams, type SluggableBrand, type SluggableOrg } from "@workspace/lib/app-urls";

const OVERVIEW = "/app/org/$org/brand/$brand" satisfies LinkProps["to"];

/** The pages every onboarded brand has, so being on one says where to land in another. */
const SHARED_BRAND_PAGES = {
	visibility: "/app/org/$org/brand/$brand/visibility",
	"share-of-voice": "/app/org/$org/brand/$brand/share-of-voice",
	sentiment: "/app/org/$org/brand/$brand/sentiment",
	responses: "/app/org/$org/brand/$brand/responses",
	"query-fan-out": "/app/org/$org/brand/$brand/query-fan-out",
	citations: "/app/org/$org/brand/$brand/citations",
	opportunities: "/app/org/$org/brand/$brand/opportunities",
	"settings/brand": "/app/org/$org/brand/$brand/settings/brand",
	"settings/competitors": "/app/org/$org/brand/$brand/settings/competitors",
	"settings/prompts": "/app/org/$org/brand/$brand/settings/prompts",
	"settings/llms": "/app/org/$org/brand/$brand/settings/llms",
} as const satisfies Record<string, LinkProps["to"]>;

const BRAND_PAGE = /^\/app\/org\/[^/]+\/brand\/[^/]+\/(.+?)\/?$/;

/**
 * Switching brands keeps the viewer on the page they were reading when the
 * target has that page. Anything keyed to the old brand, like one prompt's
 * history, has no counterpart and lands on the overview.
 */
export function brandSwitchLink(
	pathname: string,
	organization: SluggableOrg,
	brand: SluggableBrand & { onboarded: boolean },
): LinkProps {
	const params = brandLinkParams(organization, brand);
	const page = pathname.match(BRAND_PAGE)?.[1];
	const to =
		brand.onboarded && page && Object.hasOwn(SHARED_BRAND_PAGES, page)
			? SHARED_BRAND_PAGES[page as keyof typeof SHARED_BRAND_PAGES]
			: OVERVIEW;
	return { to, params };
}
