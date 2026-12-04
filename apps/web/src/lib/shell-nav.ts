import {
	IconBriefcase,
	IconBuilding,
	IconBuildings,
	IconChartBar,
	IconCode,
	IconCpu,
	IconCreditCard,
	IconDashboard,
	IconKey,
	IconLink,
	IconListDetails,
	IconMessages,
	IconMoodSmile,
	IconPlugConnected,
	IconSchool,
	IconSitemap,
	IconSpeakerphone,
	IconTarget,
	IconUsers,
} from "@tabler/icons-react";
import type { DeploymentMode, FeaturesConfig } from "@workspace/config/types";
import { brandLinkParams, orgLinkParams } from "@workspace/lib/app-urls";
import type { Brand } from "@workspace/lib/db/schema";
import type { NavGroup, NavItem } from "@/components/nav-main";
import type { OrganizationSummary } from "@/lib/organizations/types";

export function organizationNavGroups(
	organization: OrganizationSummary,
	features?: FeaturesConfig,
	mode?: DeploymentMode,
): NavGroup[] {
	const params = orgLinkParams(organization);
	const items: NavItem[] = [
		{ title: "Organization", link: { to: "/app/org/$org/settings", params }, icon: IconBriefcase, exact: true },
		{ title: "Brands", link: { to: "/app/org/$org/settings/brands", params }, icon: IconBuildings },
	];

	if (features?.teamInvites) {
		items.push({ title: "Team", link: { to: "/app/org/$org/settings/members", params }, icon: IconUsers });
	}

	if (features?.billing) {
		items.push({ title: "Billing", link: { to: "/app/org/$org/settings/billing", params }, icon: IconCreditCard });
	}

	items.push({ title: "API Keys", link: { to: "/app/org/$org/settings/api-keys", params }, icon: IconKey });

	const docs: NavItem[] = [
		{ title: "API", link: { to: "/app/org/$org/settings/api", params }, icon: IconCode },
		{ title: "MCP", link: { to: "/app/org/$org/settings/mcp", params }, icon: IconPlugConnected },
	];

	// The skill is Elmo's, and whitelabel deployments never point users at Elmo.
	if (mode !== "whitelabel") {
		docs.push({ title: "Skill", link: { to: "/app/org/$org/settings/skill", params }, icon: IconSchool });
	}

	return [
		{ label: "Organization Settings", items },
		{ label: "Docs", items: docs },
	];
}

export function brandNavGroups(organization: OrganizationSummary, brand: Brand): NavGroup[] {
	const params = brandLinkParams(organization, brand);
	const dashboard: NavItem[] = [
		{
			title: "Overview",
			link: { to: "/app/org/$org/brand/$brand", params },
			icon: IconDashboard,
			exact: true,
			shortcut: "o",
		},
	];

	if (brand.onboarded) {
		dashboard.push(
			{
				title: "Visibility",
				link: { to: "/app/org/$org/brand/$brand/visibility", params },
				icon: IconChartBar,
				shortcut: "v",
			},
			{
				title: "Share of Voice",
				link: { to: "/app/org/$org/brand/$brand/share-of-voice", params },
				icon: IconSpeakerphone,
				shortcut: "s",
			},
			{
				title: "Sentiment",
				link: { to: "/app/org/$org/brand/$brand/sentiment", params },
				icon: IconMoodSmile,
				shortcut: "e",
			},
			{
				title: "Responses",
				link: { to: "/app/org/$org/brand/$brand/responses", params },
				icon: IconMessages,
				shortcut: "r",
			},
			{
				title: "Query Fan-Out",
				link: { to: "/app/org/$org/brand/$brand/query-fan-out", params },
				icon: IconSitemap,
				shortcut: "f",
			},
			{
				title: "Citations",
				link: { to: "/app/org/$org/brand/$brand/citations", params },
				icon: IconLink,
				shortcut: "c",
			},
			{
				title: "Opportunities",
				link: { to: "/app/org/$org/brand/$brand/opportunities", params },
				icon: IconTarget,
				shortcut: "u",
			},
		);
	}

	const groups: NavGroup[] = [{ label: "Dashboard", items: dashboard }];

	if (brand.onboarded) {
		groups.push({
			label: "Settings",
			items: [
				{ title: "Brand", link: { to: "/app/org/$org/brand/$brand/settings/brand", params }, icon: IconBuilding },
				{
					title: "Competitors",
					link: { to: "/app/org/$org/brand/$brand/settings/competitors", params },
					icon: IconBuildings,
				},
				{
					title: "Prompts",
					link: { to: "/app/org/$org/brand/$brand/settings/prompts", params },
					icon: IconListDetails,
					shortcut: "p",
				},
				{ title: "LLMs", link: { to: "/app/org/$org/brand/$brand/settings/llms", params }, icon: IconCpu },
			],
		});
	}

	return groups;
}
