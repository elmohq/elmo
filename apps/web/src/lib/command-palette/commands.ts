import {
	type Icon,
	IconBriefcase,
	IconCopy,
	IconFilterOff,
	IconKey,
	IconLogout,
	IconMessageCircle,
	IconPlus,
	IconStatusChange,
} from "@tabler/icons-react";
import type { LinkProps } from "@tanstack/react-router";
import type { DeploymentMode, FeaturesConfig } from "@workspace/config/types";
import { orgLinkParams } from "@workspace/lib/app-urls";
import type { NavGroup } from "@/components/nav-main";
import type { BrandFilterSearch } from "@/hooks/use-list-filters";
import { adminNavItems } from "@/lib/admin-nav";
import { brandSwitchLink } from "@/lib/command-palette/brand-switch";
import { type IndexedItem, type Searchable, searchItems } from "@/lib/command-palette/search";
import type { OrganizationSummary } from "@/lib/organizations/types";
import { brandNavGroups, organizationNavGroups } from "@/lib/shell-nav";
import type { ShellScope } from "@/lib/shell-scope";

type CommandGroupName = "Pages" | "Brands" | "Prompts" | "Organizations" | "Actions";

export type CommandAction = "copy-link" | "contact-support" | "log-out";

export interface PaletteCommand extends Searchable {
	id: string;
	group: CommandGroupName;
	hint?: string;
	icon?: Icon;
	website?: string;
	link?: LinkProps;
	action?: CommandAction;
	filter?: Partial<BrandFilterSearch>;
	shortcut?: string[];
	suggested?: boolean;
	current?: boolean;
}

export interface CommandContext {
	scope: ShellScope;
	organizations: OrganizationSummary[];
	pathname: string;
	features?: FeaturesConfig;
	mode?: DeploymentMode;
	isAdmin: boolean;
	hasReportAccess: boolean;
	supportChat: boolean;
	/** The page's current filters, when the page on screen shows the filter bar. */
	filters?: BrandFilterSearch;
}

const SUGGESTED_BRANDS = 5;

function hostname(website: string): string {
	try {
		return new URL(website.includes("://") ? website : `https://${website}`).hostname.replace(/^www\./, "");
	} catch {
		return website;
	}
}

function pages(
	prefix: string,
	groups: NavGroup[],
	options: { suggested: boolean; hint: (group: NavGroup) => string; keywords: string[] },
): PaletteCommand[] {
	return groups.flatMap((group) =>
		group.items.map((item) => ({
			id: `${prefix}:${group.label}:${item.title}`.toLowerCase(),
			group: "Pages" as const,
			label: item.title,
			hint: options.hint(group),
			icon: item.icon,
			link: item.link,
			keywords: [group.label, ...options.keywords],
			suggested: options.suggested,
		})),
	);
}

function pageCommands(context: CommandContext): PaletteCommand[] {
	const { scope, features, mode, isAdmin, hasReportAccess } = context;
	const { section, organization, brand } = scope;
	const adminItems = adminNavItems({ isAdmin, hasReportAccess, reportsEnabled: features?.reportGeneration ?? true });

	return [
		...(organization && brand
			? pages("brand", brandNavGroups(organization, brand), {
					suggested: section === "brand",
					hint: (group) => (group.label === "Settings" ? "Brand Settings" : brand.name),
					keywords: [brand.name],
				})
			: []),
		...(organization
			? pages("organization", organizationNavGroups(organization, features, mode), {
					suggested: section === "organization",
					hint: (group) => group.label,
					keywords: [organization.name, "settings"],
				})
			: []),
		...pages("admin", [{ label: "Admin", items: adminItems }], {
			suggested: section === "admin",
			hint: () => "Admin",
			keywords: [],
		}),
	];
}

function brandCommands({ scope, organizations, pathname }: CommandContext): PaletteCommand[] {
	const severalOrganizations = organizations.length > 1;
	let suggestedBrands = 0;

	return organizations.flatMap((owner) =>
		owner.brands.map((candidate): PaletteCommand => {
			const current = candidate.id === scope.brand?.id;
			return {
				id: `brand:${candidate.id}`,
				group: "Brands",
				label: candidate.name,
				hint: severalOrganizations ? owner.name : hostname(candidate.website),
				website: candidate.website,
				link: brandSwitchLink(pathname, owner, candidate),
				keywords: [candidate.website, owner.name, candidate.slug ?? ""],
				suggested: !current && suggestedBrands++ < SUGGESTED_BRANDS,
				current,
			};
		}),
	);
}

/** The same set the filter bar's own reset clears: the time range is a view setting, not a narrowing filter. */
export const CLEARED_FILTERS: BrandFilterSearch = { q: undefined, tags: undefined, model: undefined };

function clearFiltersCommand(filters: BrandFilterSearch | undefined): PaletteCommand[] {
	if (!filters || !(filters.q || filters.tags || filters.model)) return [];
	return [
		{
			id: "filter:clear",
			group: "Actions",
			label: "Clear Filters",
			icon: IconFilterOff,
			filter: CLEARED_FILTERS,
			shortcut: ["Shift", "F"],
			keywords: ["reset", "remove"],
			suggested: true,
		},
	];
}

function organizationCommands({ scope, organizations }: CommandContext): PaletteCommand[] {
	return organizations
		.filter((other) => other.id !== scope.organization?.id)
		.map((other) => ({
			id: `organization:${other.id}`,
			group: "Organizations",
			label: other.name,
			hint: "Organization Settings",
			icon: IconBriefcase,
			link: { to: "/app/org/$org/settings", params: orgLinkParams(other) },
			keywords: ["organization", "settings", other.slug],
		}));
}

function creationCommands({ scope, organizations, features }: CommandContext): PaletteCommand[] {
	const hosts = scope.organization ? [scope.organization] : organizations;
	const commands = hosts
		.filter((host) => host.brandCreation.kind === "allowed")
		.map(
			(host): PaletteCommand => ({
				id: `new-brand:${host.id}`,
				group: "Actions",
				label: "New Brand",
				hint: hosts.length > 1 ? host.name : undefined,
				icon: IconPlus,
				link: { to: "/app/org/$org/new", params: orgLinkParams(host) },
				keywords: ["create", "add", host.name],
				suggested: true,
			}),
		);

	if (features?.canCreateOrganizations) {
		commands.push({
			id: "new-organization",
			group: "Actions",
			label: "New Organization",
			icon: IconPlus,
			link: { to: "/app/new" },
			keywords: ["create", "add"],
		});
	}

	return commands;
}

function accountCommands({ mode, supportChat }: CommandContext): PaletteCommand[] {
	const commands: PaletteCommand[] = [
		{
			id: "all-brands",
			group: "Actions",
			label: "View All Brands",
			icon: IconStatusChange,
			link: { to: "/app" },
			keywords: ["switch", "organizations", "directory"],
			suggested: true,
		},
		{
			id: "copy-link",
			group: "Actions",
			label: "Copy Link to This Page",
			icon: IconCopy,
			action: "copy-link",
			keywords: ["url", "share"],
			suggested: true,
		},
	];

	if (supportChat) {
		commands.push({
			id: "contact-support",
			group: "Actions",
			label: "Contact Support",
			icon: IconMessageCircle,
			action: "contact-support",
			keywords: ["help", "chat"],
			suggested: true,
		});
	}

	if (mode === "local" || mode === "cloud") {
		commands.push({
			id: "change-password",
			group: "Actions",
			label: "Change Password",
			icon: IconKey,
			link: { to: "/change-password" },
			keywords: ["account", "security"],
		});
	}

	if (mode !== "demo") {
		commands.push({
			id: "log-out",
			group: "Actions",
			label: "Log Out",
			icon: IconLogout,
			action: "log-out",
			keywords: ["sign out", "logout", "account"],
		});
	}

	return commands;
}

/** Listed likeliest first: search breaks ties by this order. */
export function buildCommands(context: CommandContext): PaletteCommand[] {
	return [
		...pageCommands(context),
		...brandCommands(context),
		...organizationCommands(context),
		...clearFiltersCommand(context.filters),
		...creationCommands(context),
		...accountCommands(context),
	];
}

export interface ResultGroup {
	heading: string;
	commands: PaletteCommand[];
}

const COMMAND_RESULTS = 12;
const PROMPT_RESULTS = 8;

// Brands lead because the rail already lists the pages; switching is what it takes a menu to reach.
const SUGGESTED_GROUPS: CommandGroupName[] = ["Brands", "Pages", "Actions"];

const GROUP_HEADINGS: Record<CommandGroupName, string> = {
	Brands: "Switch Brand",
	Pages: "Go to Page",
	Prompts: "Open Prompt",
	Organizations: "Go to Organization",
	Actions: "Actions",
};

function suggestedGroups(commands: readonly PaletteCommand[]): ResultGroup[] {
	const suggested = commands.filter((command) => command.suggested);
	return SUGGESTED_GROUPS.map((group) => ({
		heading: GROUP_HEADINGS[group],
		commands: suggested.filter((command) => command.group === group),
	})).filter((group) => group.commands.length > 0);
}

/** The best match decides which group leads, so Enter always takes the top hit. */
function searchGroups(
	commandIndex: readonly IndexedItem<PaletteCommand>[],
	promptIndex: readonly IndexedItem<PaletteCommand>[],
	query: string,
): ResultGroup[] {
	const hits = [
		...searchItems(commandIndex, query, COMMAND_RESULTS),
		...searchItems(promptIndex, query, PROMPT_RESULTS),
	].sort((a, b) => b.score - a.score);

	const byGroup = new Map<CommandGroupName, PaletteCommand[]>();
	for (const { item } of hits) {
		const members = byGroup.get(item.group);
		if (members) members.push(item);
		else byGroup.set(item.group, [item]);
	}
	return [...byGroup].map(([group, members]) => ({ heading: GROUP_HEADINGS[group], commands: members }));
}

export function resultGroups(input: {
	commands: readonly PaletteCommand[];
	commandIndex: readonly IndexedItem<PaletteCommand>[];
	promptIndex: readonly IndexedItem<PaletteCommand>[];
	query: string;
}): ResultGroup[] {
	const { commands, commandIndex, promptIndex, query } = input;
	return query.trim() ? searchGroups(commandIndex, promptIndex, query) : suggestedGroups(commands);
}
