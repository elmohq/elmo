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
import { Link } from "@tanstack/react-router";
import type { DeploymentMode, FeaturesConfig } from "@workspace/config/types";
import { brandLinkParams, orgLinkParams } from "@workspace/lib/app-urls";
import type { Brand } from "@workspace/lib/db/schema";

import {
	Sidebar,
	SidebarContent,
	SidebarFooter,
	SidebarHeader,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
	useSidebar,
} from "@workspace/ui/components/sidebar";
import { DemoModePill } from "@/components/demo-mode-pill";
import { Logo } from "@/components/logo";
import { NavAppInfo } from "@/components/nav-app-info";
import { type NavGroup, type NavItem, NavMain } from "@/components/nav-main";
import { NavUser } from "@/components/nav-user";
import { useDeploymentFeatures } from "@/hooks/use-deployment-features";
import { useLooseRouteContext, useViewer } from "@/hooks/use-route-context";
import { adminNavItems } from "@/lib/admin-nav";
import type { OrganizationSummary } from "@/lib/organizations/types";
import type { ShellScope } from "@/lib/shell-scope";
import { m } from "@/paraglide/messages.js";

export type AppSidebarProps = ShellScope;

function organizationGroups(
	organization: OrganizationSummary,
	features?: FeaturesConfig,
	mode?: DeploymentMode,
): NavGroup[] {
	const params = orgLinkParams(organization);
	const items: NavItem[] = [
		{
			title: m.common_organization(),
			link: { to: "/app/org/$org/settings", params },
			icon: IconBriefcase,
			exact: true,
		},
		{ title: m.common_brands(), link: { to: "/app/org/$org/settings/brands", params }, icon: IconBuildings },
	];

	if (features?.teamInvites) {
		items.push({ title: m.common_team(), link: { to: "/app/org/$org/settings/members", params }, icon: IconUsers });
	}

	if (features?.billing) {
		items.push({
			title: m.common_billing(),
			link: { to: "/app/org/$org/settings/billing", params },
			icon: IconCreditCard,
		});
	}

	items.push({ title: m.common_api_keys(), link: { to: "/app/org/$org/settings/api-keys", params }, icon: IconKey });

	const docs: NavItem[] = [
		{ title: "API", link: { to: "/app/org/$org/settings/api", params }, icon: IconCode },
		{ title: "MCP", link: { to: "/app/org/$org/settings/mcp", params }, icon: IconPlugConnected },
	];

	// The skill is Elmo's, and whitelabel deployments never point users at Elmo.
	if (mode !== "whitelabel") {
		docs.push({ title: m.common_skill(), link: { to: "/app/org/$org/settings/skill", params }, icon: IconSchool });
	}

	return [
		{ label: m.common_organization_settings(), items },
		{ label: m.common_docs(), items: docs },
	];
}

function brandGroups(organization: OrganizationSummary, brand: Brand): NavGroup[] {
	const params = brandLinkParams(organization, brand);
	const dashboard: NavItem[] = [
		{
			title: m.common_overview(),
			link: { to: "/app/org/$org/brand/$brand", params },
			icon: IconDashboard,
			exact: true,
		},
	];

	if (brand.onboarded) {
		dashboard.push(
			{
				title: m.common_visibility(),
				link: { to: "/app/org/$org/brand/$brand/visibility", params },
				icon: IconChartBar,
			},
			{
				title: m.common_share_of_voice(),
				link: { to: "/app/org/$org/brand/$brand/share-of-voice", params },
				icon: IconSpeakerphone,
			},
			{
				title: m.common_sentiment(),
				link: { to: "/app/org/$org/brand/$brand/sentiment", params },
				icon: IconMoodSmile,
			},
			{ title: m.common_responses(), link: { to: "/app/org/$org/brand/$brand/responses", params }, icon: IconMessages },
			{
				title: m.common_query_fan_out(),
				link: { to: "/app/org/$org/brand/$brand/query-fan-out", params },
				icon: IconSitemap,
			},
			{ title: m.common_citations(), link: { to: "/app/org/$org/brand/$brand/citations", params }, icon: IconLink },
			{
				title: m.common_opportunities(),
				link: { to: "/app/org/$org/brand/$brand/opportunities", params },
				icon: IconTarget,
			},
		);
	}

	const groups: NavGroup[] = [{ label: m.app_sidebar_dashboard(), items: dashboard }];

	if (brand.onboarded) {
		groups.push({
			label: m.app_sidebar_settings(),
			items: [
				{
					title: m.common_brand(),
					link: { to: "/app/org/$org/brand/$brand/settings/brand", params },
					icon: IconBuilding,
				},
				{
					title: m.common_competitors_2(),
					link: { to: "/app/org/$org/brand/$brand/settings/competitors", params },
					icon: IconBuildings,
				},
				{
					title: m.common_prompts_2(),
					link: { to: "/app/org/$org/brand/$brand/settings/prompts", params },
					icon: IconListDetails,
				},
				{ title: m.common_llms(), link: { to: "/app/org/$org/brand/$brand/settings/llms", params }, icon: IconCpu },
			],
		});
	}

	return groups;
}

export function AppSidebar({ section, organization, brand }: AppSidebarProps) {
	const { setOpenMobile } = useSidebar();
	const { isAdmin, hasReportAccess } = useViewer();
	const features = useDeploymentFeatures();
	const mode = useLooseRouteContext().clientConfig?.mode;
	// Reports are disabled entirely in cloud; hide the nav entry there.
	const reportsEnabled = features?.reportGeneration ?? true;

	// A gate page offers no destinations: every link would either 404 or bounce
	// the user straight back to the gate.
	const adminItems = section === "account" ? [] : adminNavItems({ isAdmin, hasReportAccess, reportsEnabled });

	const groups: NavGroup[] = [
		...(section === "brand" && organization && brand ? brandGroups(organization, brand) : []),
		...(section === "organization" && organization ? organizationGroups(organization, features, mode) : []),
		...(section === "admin" && adminItems.length > 0 ? [{ label: m.common_admin(), items: adminItems }] : []),
	];
	const brandmark = (
		<>
			<Logo iconClassName="!size-5" />
			<div className="ml-auto group-data-[collapsible=icon]:hidden">
				<DemoModePill />
			</div>
		</>
	);

	return (
		<Sidebar variant="inset">
			<SidebarHeader>
				<SidebarMenu>
					<SidebarMenuItem>
						{/* On a gate page the mark still says whose product this is, but it
						    leads nowhere — /app would redirect right back here. */}
						{section === "account" ? (
							<div className="flex items-center gap-2 p-2">{brandmark}</div>
						) : (
							<SidebarMenuButton size="lg" render={<Link to="/app" onClick={() => setOpenMobile(false)} />}>
								{brandmark}
							</SidebarMenuButton>
						)}
					</SidebarMenuItem>
				</SidebarMenu>
			</SidebarHeader>
			<SidebarContent>
				<NavMain groups={groups} />
			</SidebarContent>
			<SidebarFooter>
				<NavUser showOrganizations={section !== "account"} adminItems={section === "admin" ? [] : adminItems} />
				<NavAppInfo />
			</SidebarFooter>
		</Sidebar>
	);
}
