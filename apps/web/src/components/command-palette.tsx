import { IconCheck, IconMessage2, IconSearch } from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import { useHydrated, useLocation, useRouter } from "@tanstack/react-router";
import { brandLinkParams } from "@workspace/lib/app-urls";
import { Button } from "@workspace/ui/components/button";
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from "@workspace/ui/components/command";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@workspace/ui/components/dialog";
import { Kbd } from "@workspace/ui/components/kbd";
import { useEffect, useMemo, useRef, useState } from "react";
import { SiteIcon } from "@/components/site-icon";
import { brandDetailQuery } from "@/hooks/use-brands";
import { useCrispChat } from "@/hooks/use-crisp-chat";
import { useDeploymentFeatures, useDeploymentMode } from "@/hooks/use-deployment-features";
import { validateBrandFilterSearch } from "@/hooks/use-list-filters";
import { useOrganizations } from "@/hooks/use-organizations";
import { promptNamesQuery } from "@/hooks/use-prompts-summary";
import { useViewer } from "@/hooks/use-route-context";
import { useShellScope } from "@/hooks/use-shell-scope";
import {
	buildCommands,
	type CommandAction,
	type CommandGroupName,
	type PageFilters,
	type PaletteCommand,
} from "@/lib/command-palette/commands";
import { advanceChord, GO_TO_LEADER, IDLE_CHORD, ownsKeyboard } from "@/lib/command-palette/go-to";
import { indexItems, searchItems } from "@/lib/command-palette/search";
import { openCrispChat } from "@/lib/crisp";
import { getAvailableModels } from "@/lib/model-filter";
import { brandNavGroups } from "@/lib/shell-nav";
import type { ShellScope } from "@/lib/shell-scope";
import { signOut } from "@/lib/sign-out";

const COMMAND_RESULTS = 12;
const PROMPT_RESULTS = 8;

// Brands lead because the rail already lists the pages; switching is what it takes a menu to reach.
const SUGGESTED_HEADINGS: Record<CommandGroupName, string> = {
	Brands: "Switch Brand",
	Filters: "Filters",
	Pages: "Go To",
	Prompts: "Prompts",
	Organizations: "Organizations",
	Actions: "Actions",
};

interface ResultGroup {
	heading: string;
	commands: PaletteCommand[];
}

/** The dashboard pages that carry the filter bar. */
const FILTERED_PAGE =
	/^\/app\/org\/[^/]+\/brand\/[^/]+(\/(visibility|share-of-voice|sentiment|responses|query-fan-out|citations))?\/?$/;

function isApplePlatform(): boolean {
	return /mac|iphone|ipad/i.test(navigator.platform);
}

export function CommandPalette() {
	const scope = useShellScope();
	const hydrated = useHydrated();
	const [open, setOpen] = useState(false);
	// A gate page has nowhere to send anyone, so it gets no palette either.
	const available = !!scope && scope.section !== "account";

	useEffect(() => {
		if (!available) return;

		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey) {
				return;
			}
			event.preventDefault();
			setOpen((current) => !current);
		};

		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [available]);

	useGoToShortcuts(scope, !open);

	if (!available) return null;

	return (
		<>
			<Button
				variant="outline"
				size="sm"
				onClick={() => setOpen(true)}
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
					<DialogDescription className="sr-only">Jump to a page, brand, or prompt, or run an action.</DialogDescription>
					<PaletteBody scope={scope} onClose={() => setOpen(false)} />
				</DialogContent>
			</Dialog>
		</>
	);
}

function useGoToShortcuts(scope: ShellScope | null, enabled: boolean) {
	const router = useRouter();
	const chord = useRef(IDLE_CHORD);
	const organization = scope?.organization;
	const brand = scope?.brand;

	const destinations = useMemo(() => {
		if (!organization || !brand) return null;
		const items = brandNavGroups(organization, brand).flatMap((group) => group.items);
		return new Map(items.flatMap((item) => (item.shortcut ? [[item.shortcut, item.link] as const] : [])));
	}, [organization, brand]);

	useEffect(() => {
		if (!enabled || !destinations) return;

		const onKeyDown = (event: KeyboardEvent) => {
			if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented || ownsKeyboard(event.target)) {
				chord.current = IDLE_CHORD;
				return;
			}

			const next = advanceChord(chord.current, event.key, Date.now());
			chord.current = next.state;
			const link = next.letter ? destinations.get(next.letter) : undefined;
			if (!link) return;
			event.preventDefault();
			router.navigate(link);
		};

		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [enabled, destinations, router]);
}

function PaletteBody({ scope, onClose }: { scope: ShellScope; onClose: () => void }) {
	const router = useRouter();
	const pathname = useLocation({ select: (location) => location.pathname });
	const search = useLocation({ select: (location) => location.search as Record<string, unknown> });
	const { data: organizations } = useOrganizations();
	const features = useDeploymentFeatures();
	const mode = useDeploymentMode();
	const { isAdmin, hasReportAccess } = useViewer();
	const supportChat = useCrispChat().launcher === "header";
	const [query, setQuery] = useState("");
	const [selected, setSelected] = useState("");

	const { organization, brand } = scope;
	const searchesPrompts = !!organization && !!brand?.onboarded;
	const promptNames = useQuery({ ...promptNamesQuery(brand?.id ?? ""), enabled: searchesPrompts });

	const filtersPage = searchesPrompts && FILTERED_PAGE.test(pathname);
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
	const commandIndex = useMemo(() => indexItems(commands), [commands]);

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

	const searching = query.trim().length > 0;

	const groups = useMemo((): ResultGroup[] => {
		if (!searching) {
			const suggested = commands.filter((command) => command.suggested);
			return (Object.keys(SUGGESTED_HEADINGS) as CommandGroupName[])
				.map((group) => ({
					heading: SUGGESTED_HEADINGS[group],
					commands: suggested.filter((command) => command.group === group),
				}))
				.filter((group) => group.commands.length > 0);
		}

		const hits = [
			...searchItems(commandIndex, query, COMMAND_RESULTS),
			...searchItems(promptIndex, query, PROMPT_RESULTS),
		].sort((a, b) => b.score - a.score);

		// The best match decides which group leads, so Enter always takes the top hit.
		const byGroup = new Map<CommandGroupName, PaletteCommand[]>();
		for (const { item } of hits) {
			const members = byGroup.get(item.group);
			if (members) members.push(item);
			else byGroup.set(item.group, [item]);
		}
		return [...byGroup].map(([heading, members]) => ({ heading, commands: members }));
	}, [searching, commands, commandIndex, promptIndex, query]);

	const byId = useMemo(
		() => new Map(groups.flatMap((group) => group.commands).map((command) => [command.id, command])),
		[groups],
	);

	const firstId = groups[0]?.commands[0]?.id ?? "";
	const [resultsFor, setResultsFor] = useState(firstId);
	if (resultsFor !== firstId) {
		setResultsFor(firstId);
		setSelected(firstId);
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
		onClose();
		if (command.action) actions[command.action]();
		else if (command.filter) {
			const updates = command.filter;
			router.navigate({
				to: ".",
				search: (previous: Record<string, unknown>) => ({ ...previous, ...updates }),
				replace: true,
				resetScroll: false,
			});
		} else if (command.link) router.navigate(command.link);
	};

	const loadingPrompts = searching && searchesPrompts && promptNames.isLoading;

	return (
		<Command shouldFilter={false} value={selected} onValueChange={setSelected} className="rounded-lg">
			<CommandInput
				value={query}
				onValueChange={setQuery}
				placeholder={searchesPrompts ? "Search pages, brands, and prompts…" : "Search pages and brands…"}
				className="h-12"
				autoFocus
			/>
			<CommandList className="max-h-[min(26rem,60vh)]">
				{groups.map((group) => (
					<CommandGroup key={group.heading} heading={group.heading}>
						{group.commands.map((command) => (
							<CommandItem key={command.id} value={command.id} onSelect={() => run(command)} className="cursor-pointer">
								<CommandIcon command={command} />
								<span className="truncate">{command.label}</span>
								{command.current && <IconCheck className="size-3.5" aria-label="Current" />}
								<span className="ml-auto flex shrink-0 items-center gap-3 pl-4">
									{command.hint && (searching || command.group !== "Pages") && (
										<span className="text-xs text-muted-foreground">{command.hint}</span>
									)}
									{command.shortcut && (
										<span className="flex items-center gap-1">
											<Kbd>{GO_TO_LEADER.toUpperCase()}</Kbd>
											<Kbd>{command.shortcut.toUpperCase()}</Kbd>
										</span>
									)}
								</span>
							</CommandItem>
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
					Open
				</span>
				<span className="ml-auto flex items-center gap-1">
					<Kbd>Esc</Kbd>
					Close
				</span>
			</div>
		</Command>
	);
}

function CommandIcon({ command }: { command: PaletteCommand }) {
	if (command.website) return <SiteIcon domain={command.website} size="xs" />;
	return command.icon ? <command.icon /> : null;
}
