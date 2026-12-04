import {
	type Icon,
	IconBriefcase,
	IconCalendar,
	IconCopy,
	IconCpu,
	IconFilterOff,
	IconKey,
	IconLogout,
	IconMessageCircle,
	IconPlus,
	IconStatusChange,
	IconTag,
} from "@tabler/icons-react";
import type { LinkProps } from "@tanstack/react-router";
import { ALL_MODELS_VALUE, labelForModelFilter } from "@workspace/config/model-filter";
import type { DeploymentMode, FeaturesConfig } from "@workspace/config/types";
import { orgLinkParams } from "@workspace/lib/app-urls";
import { formatLookbackLabel } from "@/components/lookback-picker";
import type { NavGroup } from "@/components/nav-main";
import { type BrandFilterSearch, joinTags, splitTags } from "@/hooks/use-list-filters";
import { adminNavItems } from "@/lib/admin-nav";
import { brandSwitchLink } from "@/lib/command-palette/brand-switch";
import type { Searchable } from "@/lib/command-palette/search";
import { DEFAULT_LOOKBACK, LOOKBACK_PERIODS } from "@/lib/lookback";
import type { OrganizationSummary } from "@/lib/organizations/types";
import { brandNavGroups, organizationNavGroups } from "@/lib/shell-nav";
import type { ShellScope } from "@/lib/shell-scope";

export type CommandGroupName = "Pages" | "Brands" | "Prompts" | "Filters" | "Organizations" | "Actions";

export type CommandAction = "copy-link" | "contact-support" | "log-out";

export interface PaletteCommand extends Searchable {
	id: string;
	group: CommandGroupName;
	hint?: string;
	icon?: Icon;
	/** Set on brands, which show their site icon instead of a glyph. */
	website?: string;
	link?: LinkProps;
	action?: CommandAction;
	/** Applied to the open page's filters instead of leaving it. */
	filter?: Partial<BrandFilterSearch>;
	/** The key that follows G to run this without opening the palette. */
	shortcut?: string;
	/** Offered before anything is typed. */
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
	/** Present only on pages that have the filter bar. */
	filters?: PageFilters;
}

export interface PageFilters {
	search: BrandFilterSearch;
	/** What the model dropdown offers, "all" included when there is more than one. */
	models: string[];
	tags: string[];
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
			shortcut: item.shortcut,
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

function capitalize(text: string): string {
	return text.replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());
}

function filterCommands(filters: PageFilters | undefined): PaletteCommand[] {
	if (!filters) return [];
	const { search, models, tags } = filters;
	const lookback = search.lookback ?? DEFAULT_LOOKBACK;
	const defaultModel = models.includes(ALL_MODELS_VALUE) ? ALL_MODELS_VALUE : models[0];
	const model = search.model && models.includes(search.model) ? search.model : defaultModel;
	const activeTags = splitTags(search.tags);

	const commands: PaletteCommand[] = LOOKBACK_PERIODS.map((period) => ({
		id: `filter:lookback:${period}`,
		group: "Filters",
		label: formatLookbackLabel(period),
		hint: "Time Range",
		icon: IconCalendar,
		filter: { lookback: period === DEFAULT_LOOKBACK ? undefined : period },
		keywords: ["filter", "time range", "date", "lookback", period],
		current: period === lookback,
	}));

	if (models.length > 1) {
		commands.push(
			...models.map(
				(value): PaletteCommand => ({
					id: `filter:model:${value}`,
					group: "Filters",
					label: labelForModelFilter(value),
					hint: "Model",
					icon: IconCpu,
					filter: { model: value === defaultModel ? undefined : value },
					keywords: ["filter", "model", "llm", "engine", value],
					current: value === model,
				}),
			),
		);
	}

	commands.push(
		...tags.map((tag): PaletteCommand => {
			const active = activeTags.includes(tag);
			return {
				id: `filter:tag:${tag}`,
				group: "Filters",
				label: capitalize(tag),
				hint: active ? "Remove Tag Filter" : "Filter by Tag",
				icon: IconTag,
				filter: { tags: joinTags(active ? activeTags.filter((other) => other !== tag) : [...activeTags, tag]) },
				keywords: ["filter", "tag"],
				current: active,
			};
		}),
	);

	if (search.q || activeTags.length > 0 || model !== defaultModel || lookback !== DEFAULT_LOOKBACK) {
		commands.push({
			id: "filter:clear",
			group: "Filters",
			label: "Clear Filters",
			icon: IconFilterOff,
			filter: { q: undefined, tags: undefined, model: undefined, lookback: undefined },
			keywords: ["reset", "remove"],
			suggested: true,
		});
	}

	return commands;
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
		...filterCommands(context.filters),
		...organizationCommands(context),
		...creationCommands(context),
		...accountCommands(context),
	];
}
