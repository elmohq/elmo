import {
	type Icon,
	IconBriefcase,
	IconCalendar,
	IconCopy,
	IconCpu,
	IconFilter,
	IconFilterOff,
	IconKey,
	IconKeyboard,
	IconKeyboardOff,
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
import type { NavGroup } from "@/components/nav-main";
import { type BrandFilterSearch, coerceLookback, joinTags, splitTags } from "@/hooks/use-list-filters";
import { adminNavItems } from "@/lib/admin-nav";
import { brandSwitchLink } from "@/lib/command-palette/brand-switch";
import { type IndexedItem, indexItems, type Searchable, searchItems } from "@/lib/command-palette/search";
import { FILTER_SHORTCUT_KEYS, type FilterMenu } from "@/lib/command-palette/shortcuts";
import { DEFAULT_LOOKBACK, formatLookbackLabel, LOOKBACK_PERIODS } from "@/lib/lookback";
import type { OrganizationSummary } from "@/lib/organizations/types";
import { brandNavGroups, organizationNavGroups } from "@/lib/shell-nav";
import type { ShellScope } from "@/lib/shell-scope";

type CommandGroupName = "Pages" | "Brands" | "Prompts" | "Filters" | "Organizations" | "Actions";

type FilterKind = "time" | "model" | "tag" | "clear";

export type CommandAction = "copy-link" | "contact-support" | "log-out" | "toggle-filter-shortcuts";

export interface PaletteCommand extends Searchable {
	id: string;
	group: CommandGroupName;
	hint?: string;
	icon?: Icon;
	website?: string;
	link?: LinkProps;
	action?: CommandAction;
	filter?: Partial<BrandFilterSearch>;
	filterKind?: FilterKind;
	opens?: FilterMenu;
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
	filters?: PageFilters;
}

export interface PageFilters {
	search: BrandFilterSearch;
	models: string[];
	tags: string[];
	shortcutsEnabled: boolean;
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

function capitalize(text: string): string {
	return text.replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());
}

function filterCommands(filters: PageFilters | undefined): PaletteCommand[] {
	if (!filters) return [];
	const { search, models, tags, shortcutsEnabled } = filters;
	const keys = (shortcut: keyof typeof FILTER_SHORTCUT_KEYS) =>
		shortcutsEnabled ? FILTER_SHORTCUT_KEYS[shortcut] : undefined;
	const lookback = coerceLookback(search.lookback, DEFAULT_LOOKBACK);
	const defaultModel = models.includes(ALL_MODELS_VALUE) ? ALL_MODELS_VALUE : models[0];
	const model = search.model && models.includes(search.model) ? search.model : defaultModel;
	const activeTags = splitTags(search.tags);
	const choosesModel = models.length > 1;

	const menus: PaletteCommand[] = [
		{
			id: "filter:menu:all",
			group: "Filters",
			label: "Filter This Page",
			icon: IconFilter,
			opens: "all",
			shortcut: keys("all"),
			keywords: ["filters"],
			suggested: true,
		},
		{
			id: "filter:menu:time",
			group: "Filters",
			label: "Change Time Range",
			hint: formatLookbackLabel(lookback),
			icon: IconCalendar,
			opens: "time",
			shortcut: keys("time"),
			keywords: ["filter", "date", "lookback"],
			suggested: true,
		},
	];

	if (choosesModel) {
		menus.push({
			id: "filter:menu:model",
			group: "Filters",
			label: "Change Model",
			hint: labelForModelFilter(model),
			icon: IconCpu,
			opens: "model",
			shortcut: keys("model"),
			keywords: ["filter", "llm", "engine"],
			suggested: true,
		});
	}

	const times = LOOKBACK_PERIODS.map(
		(period): PaletteCommand => ({
			id: `filter:lookback:${period}`,
			group: "Filters",
			filterKind: "time",
			label: formatLookbackLabel(period),
			hint: "Time Range",
			icon: IconCalendar,
			filter: { lookback: period === DEFAULT_LOOKBACK ? undefined : period },
			keywords: ["filter", "time range", "date", "lookback", period],
			current: period === lookback,
		}),
	);

	const modelChoices = choosesModel
		? models.map(
				(value): PaletteCommand => ({
					id: `filter:model:${value}`,
					group: "Filters",
					filterKind: "model",
					label: labelForModelFilter(value),
					hint: "Model",
					icon: IconCpu,
					filter: { model: value === defaultModel ? undefined : value },
					keywords: ["filter", "model", "llm", "engine", value],
					current: value === model,
				}),
			)
		: [];

	const tagChoices = tags.map((tag): PaletteCommand => {
		const active = activeTags.includes(tag);
		return {
			id: `filter:tag:${tag}`,
			group: "Filters",
			filterKind: "tag",
			label: capitalize(tag),
			hint: active ? "Remove Tag Filter" : "Filter by Tag",
			icon: IconTag,
			filter: { tags: joinTags(active ? activeTags.filter((other) => other !== tag) : [...activeTags, tag]) },
			keywords: ["filter", "tag"],
			current: active,
		};
	});

	const filtered = Boolean(search.q) || activeTags.length > 0 || model !== defaultModel;
	const clear: PaletteCommand[] = filtered
		? [
				{
					id: "filter:clear",
					group: "Filters",
					filterKind: "clear",
					label: "Clear Filters",
					icon: IconFilterOff,
					filter: CLEARED_FILTERS,
					shortcut: keys("clear"),
					keywords: ["reset", "remove"],
					suggested: true,
				},
			]
		: [];

	const shortcutsToggle: PaletteCommand = {
		id: "filter:shortcuts",
		group: "Filters",
		label: shortcutsEnabled ? "Turn Off Filter Shortcuts" : "Turn On Filter Shortcuts",
		hint: FILTER_SHORTCUT_LETTERS,
		icon: shortcutsEnabled ? IconKeyboardOff : IconKeyboard,
		action: "toggle-filter-shortcuts",
		keywords: ["keyboard", "keys", "disable", "enable", "accessibility"],
	};

	return [...menus, ...times, ...modelChoices, ...tagChoices, ...clear, shortcutsToggle];
}

const FILTER_SHORTCUT_LETTERS = Object.values(FILTER_SHORTCUT_KEYS)
	.map((keys) => keys.join("+"))
	.join(", ");

/** The same set the filter bar's own reset clears: the time range is a view setting, not a narrowing filter. */
export const CLEARED_FILTERS: BrandFilterSearch = { q: undefined, tags: undefined, model: undefined };

const FILTER_SECTIONS: Array<{ kind: FilterKind; heading: string }> = [
	{ kind: "time", heading: "Time Range" },
	{ kind: "model", heading: "Model" },
	{ kind: "tag", heading: "Tags" },
	{ kind: "clear", heading: "Reset" },
];

export function filterMenuGroups(commands: readonly PaletteCommand[], menu: FilterMenu, query: string): ResultGroup[] {
	const choices = commands.filter(
		(command) =>
			command.filterKind && (menu === "all" || command.filterKind === menu || command.filterKind === "clear"),
	);
	const matching = query.trim()
		? searchItems(indexItems(choices), query, choices.length).map((hit) => hit.item)
		: choices;

	return FILTER_SECTIONS.map(({ kind, heading }) => ({
		heading,
		commands: matching.filter((command) => command.filterKind === kind),
	})).filter((section) => section.commands.length > 0);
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

export interface ResultGroup {
	heading: string;
	commands: PaletteCommand[];
}

const COMMAND_RESULTS = 12;
const PROMPT_RESULTS = 8;

// Brands lead because the rail already lists the pages; switching is what it takes a menu to reach.
const SUGGESTED_GROUPS: Array<{ group: CommandGroupName; heading: string }> = [
	{ group: "Brands", heading: "Switch Brand" },
	{ group: "Filters", heading: "Filters" },
	{ group: "Pages", heading: "Go To" },
	{ group: "Actions", heading: "Actions" },
];

function suggestedGroups(commands: readonly PaletteCommand[]): ResultGroup[] {
	const suggested = commands.filter((command) => command.suggested);
	return SUGGESTED_GROUPS.map(({ group, heading }) => ({
		heading,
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
	return [...byGroup].map(([heading, members]) => ({ heading, commands: members }));
}

/** A brand tracking one model has no model menu, so its key opens the whole filter menu instead. */
export function resolveFilterMenu(opened: FilterMenu | null, commands: readonly PaletteCommand[]): FilterMenu | null {
	if (!opened || !commands.some((command) => command.filterKind)) return null;
	if (opened === "model" && !commands.some((command) => command.filterKind === "model")) return "all";
	return opened;
}

const FILTER_QUERY = /^filters?$/i;

export function isFilterQuery(query: string): boolean {
	return FILTER_QUERY.test(query.trim());
}

export function resultGroups(input: {
	commands: readonly PaletteCommand[];
	commandIndex: readonly IndexedItem<PaletteCommand>[];
	promptIndex: readonly IndexedItem<PaletteCommand>[];
	menu: FilterMenu | null;
	query: string;
}): ResultGroup[] {
	const { commands, commandIndex, promptIndex, menu, query } = input;
	if (menu) return filterMenuGroups(commands, menu, query);
	if (!query.trim()) return suggestedGroups(commands);

	const found = searchGroups(commandIndex, promptIndex, query);
	if (!isFilterQuery(query)) return found;

	// The word alone asks for every filter; whatever else it matches still follows.
	const everyFilter = filterMenuGroups(commands, "all", "");
	return everyFilter.length > 0 ? [...everyFilter, ...found.filter((group) => group.heading !== "Filters")] : found;
}
