import { IconCheck, IconMessage2, IconSearch, IconX } from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import { useHydrated, useLocation, useRouter } from "@tanstack/react-router";
import { brandLinkParams } from "@workspace/lib/app-urls";
import { Button } from "@workspace/ui/components/button";
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from "@workspace/ui/components/command";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@workspace/ui/components/dialog";
import { Kbd } from "@workspace/ui/components/kbd";
import { useEffect, useMemo, useState } from "react";
import { SiteIcon } from "@/components/site-icon";
import { brandDetailQuery } from "@/hooks/use-brands";
import { useCrispChat } from "@/hooks/use-crisp-chat";
import { useDeploymentFeatures, useDeploymentMode } from "@/hooks/use-deployment-features";
import { useFilterNavigate, validateBrandFilterSearch } from "@/hooks/use-list-filters";
import { useOrganizations } from "@/hooks/use-organizations";
import { promptNamesQuery } from "@/hooks/use-prompts-summary";
import { useViewer } from "@/hooks/use-route-context";
import { useShellScope } from "@/hooks/use-shell-scope";
import {
	buildCommands,
	CLEARED_FILTERS,
	type CommandAction,
	type FilterMenu,
	filterMenuGroups,
	type PageFilters,
	type PaletteCommand,
	resolveFilterMenu,
	searchGroups,
	suggestedGroups,
} from "@/lib/command-palette/commands";
import { indexItems } from "@/lib/command-palette/search";
import { ownsKeyboard, paletteShortcut } from "@/lib/command-palette/shortcuts";
import { openCrispChat } from "@/lib/crisp";
import { getAvailableModels } from "@/lib/model-filter";
import type { ShellScope } from "@/lib/shell-scope";
import { signOut } from "@/lib/sign-out";

/** The dashboard pages that carry the filter bar. */
const FILTERED_PAGE =
	/^\/app\/org\/[^/]+\/brand\/[^/]+(\/(visibility|share-of-voice|sentiment|responses|query-fan-out|citations))?\/?$/;

const FILTER_MENU_LABELS: Record<FilterMenu, string> = {
	all: "Filters",
	time: "Time Range",
	model: "Model",
};

const FILTER_MENU_PLACEHOLDERS: Record<FilterMenu, string> = {
	all: "Filter by time range, model, or tag…",
	time: "Choose a time range…",
	model: "Choose a model…",
};

const SEARCH_PLACEHOLDERS = {
	prompts: "Search pages, brands, and prompts…",
	pages: "Search pages and brands…",
};

function isApplePlatform(): boolean {
	return /mac|iphone|ipad/i.test(navigator.platform);
}

export function CommandPalette() {
	const scope = useShellScope();
	const hydrated = useHydrated();
	const setFilters = useFilterNavigate();
	const pathname = useLocation({ select: (location) => location.pathname });
	const [open, setOpen] = useState(false);
	const [menu, setMenu] = useState<FilterMenu | null>(null);
	// A gate page has nowhere to send anyone, so it gets no palette either.
	const available = !!scope && scope.section !== "account";
	const filtersPage = !!scope?.brand?.onboarded && FILTERED_PAGE.test(pathname);

	useEffect(() => {
		if (!available) return;

		const onKeyDown = (event: KeyboardEvent) => {
			if (event.defaultPrevented) return;
			const shortcut = paletteShortcut(event, { hasFilters: filtersPage, typing: ownsKeyboard(event.target) });
			if (!shortcut) return;
			event.preventDefault();

			if (shortcut === "clear") {
				setFilters(CLEARED_FILTERS);
			} else if (shortcut === "toggle") {
				setMenu(null);
				setOpen((current) => !current);
			} else {
				setMenu(shortcut);
				setOpen(true);
			}
		};

		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [available, filtersPage, setFilters]);

	if (!available) return null;

	return (
		<>
			<Button
				variant="outline"
				size="sm"
				onClick={() => {
					setMenu(null);
					setOpen(true);
				}}
				aria-label="Search"
				aria-keyshortcuts="Meta+K Control+K"
				className="cursor-pointer text-muted-foreground shadow-none hover:text-foreground sm:w-44 sm:justify-start"
			>
				<IconSearch />
				<span className="hidden sm:inline">Search</span>
				{hydrated && <Kbd className="ml-auto hidden sm:inline-flex">{isApplePlatform() ? "⌘K" : "Ctrl K"}</Kbd>}
			</Button>
			<Dialog open={open} onOpenChange={setOpen}>
				<DialogContent
					showCloseButton={false}
					className="top-[18%] translate-y-0 gap-0 overflow-hidden p-0 duration-100 sm:max-w-xl"
				>
					<DialogTitle className="sr-only">Search</DialogTitle>
					<DialogDescription className="sr-only">
						Jump to a page, brand, or prompt, change this page's filters, or run an action.
					</DialogDescription>
					<PaletteBody
						scope={scope}
						filtersPage={filtersPage}
						menu={menu}
						onMenuChange={setMenu}
						onClose={() => setOpen(false)}
					/>
				</DialogContent>
			</Dialog>
		</>
	);
}

function usePaletteCommands(scope: ShellScope, filtersPage: boolean) {
	const pathname = useLocation({ select: (location) => location.pathname });
	const search = useLocation({ select: (location) => location.search as Record<string, unknown> });
	const { data: organizations } = useOrganizations();
	const features = useDeploymentFeatures();
	const mode = useDeploymentMode();
	const { isAdmin, hasReportAccess } = useViewer();
	const supportChat = useCrispChat().launcher === "header";

	const { organization, brand } = scope;
	const searchesPrompts = !!organization && !!brand?.onboarded;
	const promptNames = useQuery({ ...promptNamesQuery(brand?.id ?? ""), enabled: searchesPrompts });
	const trackedTargets = useQuery({ ...brandDetailQuery(brand?.id ?? ""), enabled: filtersPage }).data?.trackedTargets;

	const filters = useMemo((): PageFilters | undefined => {
		if (!filtersPage) return undefined;
		return {
			search: validateBrandFilterSearch(search),
			models: getAvailableModels(trackedTargets ?? []),
			tags: [...new Set((promptNames.data ?? []).flatMap((prompt) => prompt.tags))].sort(),
		};
	}, [filtersPage, search, trackedTargets, promptNames.data]);

	const commands = useMemo(
		() =>
			buildCommands({
				scope,
				organizations,
				pathname,
				features,
				mode,
				isAdmin,
				hasReportAccess,
				supportChat,
				filters,
			}),
		[scope, organizations, pathname, features, mode, isAdmin, hasReportAccess, supportChat, filters],
	);

	const promptIndex = useMemo(() => {
		if (!organization || !brand || !promptNames.data) return [];
		const params = brandLinkParams(organization, brand);
		return indexItems(
			promptNames.data.map(
				(prompt): PaletteCommand => ({
					id: `prompt:${prompt.id}`,
					group: "Prompts",
					label: prompt.value,
					icon: IconMessage2,
					keywords: prompt.tags,
					link: { to: "/app/org/$org/brand/$brand/prompts/$promptId", params: { ...params, promptId: prompt.id } },
				}),
			),
		);
	}, [organization, brand, promptNames.data]);

	return {
		commands,
		promptIndex,
		hasFilters: !!filters,
		searchesPrompts,
		promptsLoading: searchesPrompts && promptNames.isLoading,
	};
}

function PaletteBody({
	scope,
	filtersPage,
	menu: openedMenu,
	onMenuChange,
	onClose,
}: {
	scope: ShellScope;
	filtersPage: boolean;
	menu: FilterMenu | null;
	onMenuChange: (menu: FilterMenu | null) => void;
	onClose: () => void;
}) {
	const router = useRouter();
	const setFilters = useFilterNavigate();
	const [query, setQuery] = useState("");
	const [selected, setSelected] = useState("");
	const { commands, promptIndex, hasFilters, searchesPrompts, promptsLoading } = usePaletteCommands(scope, filtersPage);
	const commandIndex = useMemo(() => indexItems(commands), [commands]);

	const { menu, menuQuery } = resolveFilterMenu(openedMenu, hasFilters, query);
	const searching = query.trim().length > 0;

	const groups = useMemo(() => {
		if (menu) return filterMenuGroups(commands, menu, menuQuery);
		return searching ? searchGroups(commandIndex, promptIndex, query) : suggestedGroups(commands);
	}, [menu, menuQuery, searching, commands, commandIndex, promptIndex, query]);

	const byId = useMemo(
		() => new Map(groups.flatMap((group) => group.commands).map((command) => [command.id, command])),
		[groups],
	);

	// Tied to what was asked rather than to the results, so applying a filter
	// that reshuffles the list leaves the highlight where the viewer put it.
	const firstId = groups[0]?.commands[0]?.id ?? "";
	const asked = `${menu}:${query}`;
	const [resultsFor, setResultsFor] = useState("");
	if (resultsFor !== asked || !byId.has(selected)) {
		if (resultsFor !== asked) setResultsFor(asked);
		if (selected !== firstId) setSelected(firstId);
	}

	const highlighted = byId.get(selected)?.link;
	useEffect(() => {
		if (highlighted) router.preloadRoute(highlighted).catch(() => {});
	}, [highlighted, router]);

	const actions: Record<CommandAction, () => void> = {
		"copy-link": () => {
			navigator.clipboard?.writeText(window.location.href);
		},
		"contact-support": openCrispChat,
		"log-out": signOut,
	};

	const run = (command: PaletteCommand) => {
		if (command.opens) {
			onMenuChange(command.opens);
			setQuery("");
			return;
		}
		// Tags add up, so the menu stays for the next one.
		if (!(menu && command.filterKind === "tag")) onClose();
		if (command.action) actions[command.action]();
		else if (command.filter) setFilters(command.filter);
		else if (command.link) router.navigate(command.link);
	};

	const loadingPrompts = !menu && searching && promptsLoading;
	const placeholder = menu
		? FILTER_MENU_PLACEHOLDERS[menu]
		: SEARCH_PLACEHOLDERS[searchesPrompts ? "prompts" : "pages"];

	return (
		<Command shouldFilter={false} value={selected} onValueChange={setSelected} className="rounded-lg">
			<PaletteInput
				query={query}
				onQueryChange={setQuery}
				placeholder={placeholder}
				menu={openedMenu}
				onLeaveMenu={() => onMenuChange(null)}
			/>
			<CommandList className="max-h-[min(26rem,60vh)]">
				{groups.map((group) => (
					<CommandGroup key={group.heading} heading={group.heading}>
						{group.commands.map((command) => (
							<PaletteRow
								key={command.id}
								command={command}
								showHint={!menu && (searching || command.group !== "Pages")}
								onSelect={() => run(command)}
							/>
						))}
					</CommandGroup>
				))}
				{groups.length === 0 && !loadingPrompts && (
					<p className="px-4 py-8 text-center text-sm text-muted-foreground">No results for “{query.trim()}”.</p>
				)}
				{loadingPrompts && <p className="px-4 py-3 text-xs text-muted-foreground">Searching prompts…</p>}
			</CommandList>
			<div className="hidden items-center gap-4 border-t px-3 py-2 text-xs text-muted-foreground sm:flex">
				<span className="flex items-center gap-1">
					<Kbd>↑</Kbd>
					<Kbd>↓</Kbd>
					Navigate
				</span>
				<span className="flex items-center gap-1">
					<Kbd>Enter</Kbd>
					{menu ? "Apply" : "Open"}
				</span>
				<span className="ml-auto flex items-center gap-1">
					<Kbd>Esc</Kbd>
					Close
				</span>
			</div>
		</Command>
	);
}

function PaletteInput({
	query,
	onQueryChange,
	placeholder,
	menu,
	onLeaveMenu,
}: {
	query: string;
	onQueryChange: (query: string) => void;
	placeholder: string;
	menu: FilterMenu | null;
	onLeaveMenu: () => void;
}) {
	return (
		<div className="relative">
			<CommandInput
				value={query}
				onValueChange={onQueryChange}
				onKeyDown={(event) => {
					if (event.key === "Backspace" && query === "" && menu) onLeaveMenu();
				}}
				placeholder={placeholder}
				className={menu ? "h-12 pr-32" : "h-12"}
				autoFocus
			/>
			{menu && (
				<button
					type="button"
					onClick={onLeaveMenu}
					aria-label={`Leave ${FILTER_MENU_LABELS[menu]}`}
					className="absolute top-1/2 right-3 flex -translate-y-1/2 cursor-pointer items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs font-medium text-muted-foreground hover:text-foreground"
				>
					{FILTER_MENU_LABELS[menu]}
					<IconX className="size-3" />
				</button>
			)}
		</div>
	);
}

function PaletteRow({
	command,
	showHint,
	onSelect,
}: {
	command: PaletteCommand;
	showHint: boolean;
	onSelect: () => void;
}) {
	return (
		<CommandItem value={command.id} onSelect={onSelect} className="cursor-pointer">
			<CommandIcon command={command} />
			<span className="truncate">{command.label}</span>
			{command.current && <IconCheck className="size-3.5" aria-label="Current" />}
			<span className="ml-auto flex shrink-0 items-center gap-3 pl-4">
				{command.hint && showHint && <span className="text-xs text-muted-foreground">{command.hint}</span>}
				{command.shortcut && (
					<span className="flex items-center gap-1">
						{command.shortcut.map((key) => (
							<Kbd key={key}>{key}</Kbd>
						))}
					</span>
				)}
			</span>
		</CommandItem>
	);
}

function CommandIcon({ command }: { command: PaletteCommand }) {
	if (command.website) return <SiteIcon domain={command.website} size="xs" />;
	return command.icon ? <command.icon /> : null;
}
