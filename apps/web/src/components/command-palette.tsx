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
	type PaletteCommand,
	resultGroups,
} from "@/lib/command-palette/commands";
import { indexItems } from "@/lib/command-palette/search";
import { anotherDialogIsOpen, ownsKeyboard, paletteShortcut } from "@/lib/command-palette/shortcuts";
import { openCrispChat } from "@/lib/crisp";
import { useFilterBarShown } from "@/lib/filter-bar-presence";
import type { ShellScope } from "@/lib/shell-scope";
import { signOut } from "@/lib/sign-out";

const PRELOAD_DELAY_MS = 120;
const COPY_NOTICE_MS = 900;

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
	const filtersPage = useFilterBarShown();
	const [open, setOpen] = useState(false);
	// A gate page has nowhere to send anyone, so it gets no palette either.
	const available = !!scope && scope.section !== "account";
	const apple = hydrated && isApplePlatform();

	useEffect(() => {
		if (!available) return;

		const toggle = () => {
			if (open) setOpen(false);
			else if (!anotherDialogIsOpen()) setOpen(true);
		};

		const onKeyDown = (event: KeyboardEvent) => {
			if (event.defaultPrevented || event.isComposing) return;
			const shortcut = paletteShortcut(event, {
				apple,
				filters: filtersPage,
				typing: ownsKeyboard(event.target),
			});
			if (!shortcut) return;
			event.preventDefault();
			if (shortcut === "clear-filters") setFilters(CLEARED_FILTERS);
			else toggle();
		};

		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [available, apple, filtersPage, open, setFilters]);

	if (!available) return null;

	return (
		<>
			<Button
				variant="outline"
				size="sm"
				onClick={() => setOpen(true)}
				aria-label="Search"
				aria-keyshortcuts={apple ? "Meta+K" : "Control+K"}
				className="cursor-pointer text-muted-foreground shadow-none hover:text-foreground sm:w-44 sm:justify-start"
			>
				<IconSearch />
				<span className="hidden sm:inline">Search</span>
				{hydrated && <Kbd className="ml-auto hidden sm:inline-flex">{apple ? "⌘K" : "Ctrl K"}</Kbd>}
			</Button>
			<Dialog open={open} onOpenChange={setOpen}>
				<DialogContent
					showCloseButton={false}
					className="top-[18%] translate-y-0 gap-0 overflow-hidden p-0 duration-100 sm:max-w-xl"
				>
					<DialogTitle className="sr-only">Search</DialogTitle>
					<DialogDescription className="sr-only">Jump to a page, brand, or prompt, or run an action.</DialogDescription>
					<PaletteBody scope={scope} filtersPage={filtersPage} onClose={() => setOpen(false)} />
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
	const filters = useMemo(() => (filtersPage ? validateBrandFilterSearch(search) : undefined), [filtersPage, search]);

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
		searchesPrompts,
		promptsLoading: searchesPrompts && promptNames.isLoading,
	};
}

function PaletteBody({
	scope,
	filtersPage,
	onClose,
}: {
	scope: ShellScope;
	filtersPage: boolean;
	onClose: () => void;
}) {
	const router = useRouter();
	const setFilters = useFilterNavigate();
	const [query, setQuery] = useState("");
	const [selected, setSelected] = useState("");
	const [notice, setNotice] = useState<{ id: string; label: string } | null>(null);
	const { commands, promptIndex, searchesPrompts, promptsLoading } = usePaletteCommands(scope, filtersPage);
	const commandIndex = useMemo(() => indexItems(commands), [commands]);

	const searching = query.trim().length > 0;

	const groups = useMemo(
		() => resultGroups({ commands, commandIndex, promptIndex, query }),
		[commands, commandIndex, promptIndex, query],
	);

	const byId = useMemo(
		() => new Map(groups.flatMap((group) => group.commands).map((command) => [command.id, command])),
		[groups],
	);

	const firstId = groups[0]?.commands[0]?.id ?? "";
	const [resultsFor, setResultsFor] = useState<string | null>(null);
	if (resultsFor !== query || !byId.has(selected)) {
		if (resultsFor !== query) setResultsFor(query);
		if (selected !== firstId) setSelected(firstId);
	}

	// Waits for the highlight to settle: arrowing down a list would otherwise run every row's loaders.
	const highlighted = byId.get(selected)?.link;
	useEffect(() => {
		if (!highlighted) return;
		const timer = setTimeout(() => router.preloadRoute(highlighted).catch(() => {}), PRELOAD_DELAY_MS);
		return () => clearTimeout(timer);
	}, [highlighted, router]);

	const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
	useEffect(() => () => clearTimeout(closeTimer.current), []);

	const copyLink = async (command: PaletteCommand) => {
		try {
			await navigator.clipboard.writeText(window.location.href);
			setNotice({ id: command.id, label: "Link Copied" });
			closeTimer.current = setTimeout(onClose, COPY_NOTICE_MS);
		} catch {
			setNotice({ id: command.id, label: "Couldn't Copy the Link" });
		}
	};

	const actions: Record<CommandAction, (command: PaletteCommand) => void> = {
		"copy-link": copyLink,
		"contact-support": () => {
			onClose();
			openCrispChat();
		},
		"log-out": signOut,
	};

	const run = (command: PaletteCommand) => {
		if (command.action) {
			actions[command.action](command);
		} else if (command.filter) {
			onClose();
			setFilters(command.filter);
		} else if (command.link) {
			onClose();
			router.navigate(command.link);
		}
	};

	const loadingPrompts = searching && promptsLoading;

	return (
		<Command shouldFilter={false} value={selected} onValueChange={setSelected} className="rounded-lg">
			<CommandInput
				value={query}
				onValueChange={setQuery}
				placeholder={SEARCH_PLACEHOLDERS[searchesPrompts ? "prompts" : "pages"]}
				className="h-12"
				autoFocus
			/>
			<CommandList className="max-h-[min(26rem,60vh)]">
				{groups.map((group) => (
					<CommandGroup key={group.heading} heading={group.heading}>
						{group.commands.map((command) => (
							<PaletteRow
								key={command.id}
								command={command}
								notice={notice?.id === command.id ? notice.label : undefined}
								showHint={searching || command.group !== "Pages"}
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

function PaletteRow({
	command,
	notice,
	showHint,
	onSelect,
}: {
	command: PaletteCommand;
	notice?: string;
	showHint: boolean;
	onSelect: () => void;
}) {
	return (
		<CommandItem value={command.id} onSelect={onSelect} className="cursor-pointer">
			<CommandIcon command={command} />
			<span className="truncate" aria-live="polite">
				{notice ?? command.label}
			</span>
			{command.current && (
				<>
					<IconCheck className="size-3.5" aria-hidden="true" />
					<span className="sr-only">Current</span>
				</>
			)}
			{command.hint && showHint && (
				<span className="ml-auto shrink-0 pl-4 text-xs text-muted-foreground">{command.hint}</span>
			)}
			{command.shortcut && (
				<span className="ml-auto flex shrink-0 items-center gap-1 pl-4">
					{command.shortcut.map((key) => (
						<Kbd key={key}>{key}</Kbd>
					))}
				</span>
			)}
		</CommandItem>
	);
}

function CommandIcon({ command }: { command: PaletteCommand }) {
	if (command.website) return <SiteIcon domain={command.website} size="xs" />;
	return command.icon ? <command.icon /> : null;
}
