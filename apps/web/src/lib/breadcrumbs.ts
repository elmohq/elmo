import { useMatches } from "@tanstack/react-router";
import { type MessageText, resolveText } from "@/lib/message-text";
import { BRAND_ROUTE_ID, ORG_ROUTE_ID, routeSubjects } from "@/lib/route-subject";

declare module "@tanstack/react-router" {
	interface StaticDataRouteOption {
		crumb?: MessageText;
	}
}

export interface Crumb {
	label: string;
	href: string;
	kind?: "Organization" | "Brand";
}

export function useBreadcrumbs(): Crumb[] {
	const matches = useMatches();
	const subjects = routeSubjects(matches);

	return matches.flatMap((match): Crumb[] => {
		if (match.routeId === ORG_ROUTE_ID) {
			const label = subjects.organization?.name;
			return label ? [{ label, href: match.pathname, kind: "Organization" }] : [];
		}
		if (match.routeId === BRAND_ROUTE_ID) {
			const label = subjects.brand?.name;
			return label ? [{ label, href: match.pathname, kind: "Brand" }] : [];
		}
		return match.staticData.crumb ? [{ label: resolveText(match.staticData.crumb), href: match.pathname }] : [];
	});
}
