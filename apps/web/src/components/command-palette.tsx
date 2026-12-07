import { IconFilterOff, IconMessage2, IconPlus, IconSearch, IconStatusChange } from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import { type LinkProps, useHydrated, useLocation, useRouter } from "@tanstack/react-router";
import { brandLinkParams, orgLinkParams } from "@workspace/lib/app-urls";
import { Button } from "@workspace/ui/components/button";
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "@workspace/ui/components/command";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@workspace/ui/components/dialog";
import { Kbd } from "@workspace/ui/components/kbd";
import { type ReactNode, useEffect, useState } from "react";
import { SiteIcon } from "@/components/site-icon";
import { useDeploymentFeatures, useDeploymentMode } from "@/hooks/use-deployment-features";
import { useFilterNavigate, validateBrandFilterSearch } from "@/hooks/use-list-filters";
import { useOrganizations } from "@/hooks/use-organizations";
import { promptNamesQuery } from "@/hooks/use-prompts-summary";
import { useViewer } from "@/hooks/use-route-context";
import { useShellScope } from "@/hooks/use-shell-scope";
import { adminNavItems } from "@/lib/admin-nav";
import { brandNavGroups, organizationNavGroups } from "@/lib/shell-nav";
import type { ShellScope } from "@/lib/shell-scope";
import { m } from "@/paraglide/messages.js";

const PROMPT_SEARCH_MIN_LENGTH = 2;

// cmdk's default fuzzy scoring matches scattered letters, which buries a page under hundreds of prompts.
function matchesEveryWord(value: string, search: string, keywords: string[] = []): number {
	const text = [value, ...keywords].join(" ").toLowerCase();
	return search
		.toLowerCase()
		.split(/\s+/)
		.every((word) => text.includes(word))
		? 1
		: 0;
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
			if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey)) return;
			event.preventDefault();
			setOpen((current) => !current);
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [available]);

	if (!available) return null;

	return (
		<>
			<Button
				variant="outline"
				size="sm"
				onClick={() => setOpen(true)}
				aria-label={m.command_palette_search()}
				className="cursor-pointer text-muted-foreground shadow-none hover:text-foreground sm:w-44 sm:justify-start"
			>
				<IconSearch />
				<span className="hidden sm:inline">{m.command_palette_search()}</span>
				{hydrated && (
					<Kbd className="ml-auto hidden sm:inline-flex">
						{/mac/i.test(navigator.platform) ? "⌘K" : m.command_palette_ctrl_k()}
					</Kbd>
				)}
			</Button>
			<Dialog open={open} onOpenChange={setOpen}>
				<DialogContent showCloseButton={false} className="top-[18%] translate-y-0 overflow-hidden p-0 sm:max-w-xl">
					<DialogTitle className="sr-only">{m.command_palette_search()}</DialogTitle>
					<DialogDescription className="sr-only">{m.command_palette_jump_to_a_page_brand_or()}</DialogDescription>
					<Command filter={matchesEveryWord}>
						<PaletteItems scope={scope} onClose={() => setOpen(false)} />
					</Command>
				</DialogContent>
			</Dialog>
		</>
	);
}

function PaletteItems({ scope, onClose }: { scope: ShellScope; onClose: () => void }) {
	const router = useRouter();
	const search = useLocation({ select: (location) => location.search as Record<string, unknown> });
	const setFilters = useFilterNavigate();
	const { data: organizations } = useOrganizations();
	const features = useDeploymentFeatures();
	const mode = useDeploymentMode();
	const { isAdmin, hasReportAccess } = useViewer();
	const [query, setQuery] = useState("");

	const { organization, brand } = scope;
	const { data: prompts = [] } = useQuery({
		...promptNamesQuery(brand?.id ?? ""),
		enabled: !!organization && !!brand?.onboarded,
	});

	const go = (link: LinkProps) => {
		onClose();
		router.navigate(link);
	};

	const otherBrands = organizations.flatMap((owner) =>
		owner.brands.filter((candidate) => candidate.id !== brand?.id).map((candidate) => ({ owner, candidate })),
	);
	const pageGroups = [
		...(organization && brand ? brandNavGroups(organization, brand) : []),
		...(organization ? organizationNavGroups(organization, features, mode) : []),
		{
			label: m.common_admin(),
			items: adminNavItems({ isAdmin, hasReportAccess, reportsEnabled: features?.reportGeneration ?? true }),
		},
	];
	const filters = validateBrandFilterSearch(search);
	const filtered = Boolean(filters.q || filters.tags || filters.model);
	const searchesPrompts = query.trim().length >= PROMPT_SEARCH_MIN_LENGTH;

	return (
		<>
			<CommandInput
				value={query}
				onValueChange={setQuery}
				placeholder={m.command_palette_search_pages_brands_and_prompts()}
			/>
			<CommandList className="max-h-[min(26rem,60vh)]">
				<CommandEmpty>{m.command_palette_no_results_found()}</CommandEmpty>
				{otherBrands.length > 0 && (
					<CommandGroup heading={m.command_palette_switch_brand()}>
						{otherBrands.map(({ owner, candidate }) => (
							<PaletteItem
								key={candidate.id}
								value={`${candidate.name} ${owner.name}`}
								keywords={[candidate.website]}
								icon={<SiteIcon domain={candidate.website} size="xs" />}
								hint={organizations.length > 1 ? owner.name : undefined}
								onSelect={() => go({ to: "/app/org/$org/brand/$brand", params: brandLinkParams(owner, candidate) })}
							>
								{candidate.name}
							</PaletteItem>
						))}
					</CommandGroup>
				)}
				<CommandGroup heading={m.command_palette_go_to_page()}>
					{pageGroups.flatMap((group) =>
						group.items.map((item) => (
							<PaletteItem
								key={`${group.label}:${item.title}`}
								value={`${item.title} ${group.label}`}
								icon={item.icon && <item.icon />}
								hint={group.label}
								onSelect={() => go(item.link)}
							>
								{item.title}
							</PaletteItem>
						)),
					)}
				</CommandGroup>
				{searchesPrompts && organization && brand && prompts.length > 0 && (
					<CommandGroup heading={m.command_palette_open_prompt()}>
						{prompts.map((prompt) => (
							<PaletteItem
								key={prompt.id}
								value={prompt.value}
								keywords={prompt.tags}
								icon={<IconMessage2 />}
								onSelect={() =>
									go({
										to: "/app/org/$org/brand/$brand/prompts/$promptId",
										params: { ...brandLinkParams(organization, brand), promptId: prompt.id },
									})
								}
							>
								{prompt.value}
							</PaletteItem>
						))}
					</CommandGroup>
				)}
				<CommandGroup heading={m.command_palette_actions()}>
					{filtered && (
						<PaletteItem
							value={m.command_palette_clear_filters()}
							keywords={[m.command_palette_clear_filters_keywords()]}
							icon={<IconFilterOff />}
							onSelect={() => {
								onClose();
								setFilters({ q: undefined, tags: undefined, model: undefined });
							}}
						>
							{m.command_palette_clear_filters()}
						</PaletteItem>
					)}
					{organization?.brandCreation.kind === "allowed" && (
						<PaletteItem
							value={m.organizations_tree_new_brand()}
							keywords={[m.command_palette_new_brand_keywords()]}
							icon={<IconPlus />}
							onSelect={() => go({ to: "/app/org/$org/new", params: orgLinkParams(organization) })}
						>
							{m.organizations_tree_new_brand()}
						</PaletteItem>
					)}
					<PaletteItem
						value={m.command_palette_view_all_brands()}
						icon={<IconStatusChange />}
						onSelect={() => go({ to: "/app" })}
					>
						{m.command_palette_view_all_brands()}
					</PaletteItem>
				</CommandGroup>
			</CommandList>
		</>
	);
}

function PaletteItem({
	value,
	keywords,
	icon,
	hint,
	onSelect,
	children,
}: {
	value: string;
	keywords?: string[];
	icon?: ReactNode;
	hint?: string;
	onSelect: () => void;
	children: ReactNode;
}) {
	return (
		<CommandItem value={value} keywords={keywords} onSelect={onSelect} className="cursor-pointer">
			{icon}
			<span className="truncate">{children}</span>
			{hint && <span className="ml-auto shrink-0 pl-4 text-xs text-muted-foreground">{hint}</span>}
		</CommandItem>
	);
}
