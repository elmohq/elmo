import { IconLayoutDashboard, IconReport, IconTable, IconTool, IconUsers } from "@tabler/icons-react";
import type { NavItem } from "@/components/nav-main";

export function adminNavItems({
	isAdmin,
	hasReportAccess,
	reportsEnabled,
}: {
	isAdmin: boolean;
	hasReportAccess: boolean;
	reportsEnabled: boolean;
}): NavItem[] {
	const reports: NavItem = { title: "Reports", link: { to: "/reports" }, icon: IconReport };

	if (!isAdmin) return hasReportAccess && reportsEnabled ? [reports] : [];

	return [
		{ title: "Overview", link: { to: "/admin" }, icon: IconLayoutDashboard },
		{ title: "Brands", link: { to: "/admin/brands" }, icon: IconTable },
		...(reportsEnabled ? [reports] : []),
		{ title: "Users", link: { to: "/admin/users" }, icon: IconUsers },
		{ title: "Tools", link: { to: "/admin/tools" }, icon: IconTool },
	];
}
