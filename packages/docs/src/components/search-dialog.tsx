"use client";

import { useHotkey } from "@tanstack/react-hotkeys";
import { useNavigate } from "@tanstack/react-router";
import { Dialog, DialogContent, DialogTitle } from "@workspace/ui/components/dialog";
import { Kbd, KbdGroup } from "@workspace/ui/components/kbd";
import { Spinner } from "@workspace/ui/components/spinner";
import { cn } from "@workspace/ui/lib/utils";
import type { SortedResult } from "fumadocs-core/search";
import { useFetchSearch } from "fumadocs-core/search/client";
import { FileText, Hash, Search, Text } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

function ResultIcon({ type }: { type: SortedResult["type"] }) {
	switch (type) {
		case "page":
			return <FileText className="size-4 shrink-0 text-muted-foreground" />;
		case "heading":
			return <Hash className="size-4 shrink-0 text-muted-foreground" />;
		case "text":
			return <Text className="size-4 shrink-0 text-muted-foreground" />;
	}
}

function splitMatches(text: string, query: string) {
	const words = query.trim().split(/\s+/).filter(Boolean);
	if (words.length === 0) return [{ id: "0", segment: text, match: false }];
	const pattern = words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
	// The capture group puts matches at the odd indexes.
	return text
		.split(new RegExp(`(${pattern})`, "gi"))
		.map((segment, index) => ({ id: `${index}:${segment}`, segment, match: index % 2 === 1 }))
		.filter(({ segment }) => segment);
}

function Highlighted({ text, query }: { text: string; query: string }) {
	return (
		<>
			{splitMatches(text, query).map(({ id, segment, match }) =>
				match ? (
					<mark key={id} className="rounded-sm bg-primary/20 px-0.5 text-foreground">
						{segment}
					</mark>
				) : (
					<span key={id}>{segment}</span>
				),
			)}
		</>
	);
}

export function SearchDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
	const navigate = useNavigate();
	const { search, onSearchChange: setSearch, isLoading, data } = useFetchSearch();
	const [activeIndex, setActiveIndex] = useState(0);
	const inputRef = useRef<HTMLInputElement>(null);
	const listRef = useRef<HTMLDivElement>(null);

	const results = data?.items.flatMap((item) => (item.type === "table" ? item.rows : [item])) ?? [];

	// A new query means new results, so the highlight goes back to the top.
	// Adjusted during render rather than in an effect: an effect would paint
	// the old highlight against the new list first.
	const [highlightedFor, setHighlightedFor] = useState(search);
	if (highlightedFor !== search) {
		setHighlightedFor(search);
		setActiveIndex(0);
	}

	useEffect(() => {
		if (open) {
			setTimeout(() => inputRef.current?.focus(), 0);
		} else {
			setSearch("");
			setActiveIndex(0);
		}
	}, [open, setSearch]);

	const handleSelect = useCallback(
		(url: string) => {
			onOpenChange(false);
			navigate({ to: url });
		},
		[navigate, onOpenChange],
	);

	const handleKeyDown = useCallback(
		(e: React.KeyboardEvent) => {
			if (e.key === "ArrowDown") {
				e.preventDefault();
				setActiveIndex((i) => Math.min(i + 1, results.length - 1));
			} else if (e.key === "ArrowUp") {
				e.preventDefault();
				setActiveIndex((i) => Math.max(i - 1, 0));
			} else if (e.key === "Enter" && results[activeIndex]) {
				e.preventDefault();
				handleSelect(results[activeIndex].url);
			}
		},
		[results, activeIndex, handleSelect],
	);

	useEffect(() => {
		const active = listRef.current?.querySelector(`[data-index="${activeIndex}"]`);
		active?.scrollIntoView({ block: "nearest" });
	}, [activeIndex]);

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent
				showCloseButton={false}
				className="gap-0 overflow-hidden p-0 sm:max-w-lg"
				aria-describedby={undefined}
			>
				<DialogTitle className="sr-only">Search documentation</DialogTitle>
				<div className="flex items-center gap-2 border-b px-3">
					<Search className="size-4 shrink-0 text-muted-foreground" />
					<input
						ref={inputRef}
						value={search}
						onChange={(e) => setSearch(e.target.value)}
						onKeyDown={handleKeyDown}
						placeholder="Search docs..."
						className="flex-1 bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground"
					/>
					<Kbd className="hidden border px-1.5 text-[10px] sm:inline-flex">ESC</Kbd>
				</div>
				<div ref={listRef} className="max-h-80 overflow-y-auto">
					{isLoading && search.length > 0 && (
						<div className="flex items-center justify-center gap-2 px-4 py-8 text-sm text-muted-foreground">
							<Spinner /> Searching...
						</div>
					)}
					{!isLoading && search.length > 0 && results.length === 0 && (
						<div className="px-4 py-8 text-center text-sm text-muted-foreground">
							No results found for &ldquo;{search}&rdquo;
						</div>
					)}
					{results.length > 0 && (
						<ul className="p-1">
							{results.map((result, index) => (
								<li key={result.id}>
									<button
										type="button"
										data-index={index}
										onClick={() => handleSelect(result.url)}
										className={cn(
											"flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm transition-colors",
											index === activeIndex ? "bg-accent text-accent-foreground" : "hover:bg-accent/50",
										)}
									>
										<ResultIcon type={result.type} />
										<div className="min-w-0 flex-1">
											<span className="block truncate font-medium">
												<Highlighted text={String(result.content)} query={data?.query ?? ""} />
											</span>
											{result.breadcrumbs && result.breadcrumbs.length > 0 && (
												<span className="block truncate text-xs text-muted-foreground">
													{result.breadcrumbs.join(" > ")}
												</span>
											)}
										</div>
									</button>
								</li>
							))}
						</ul>
					)}
					{search.length === 0 && (
						<div className="px-4 py-8 text-center text-sm text-muted-foreground">Type to search documentation</div>
					)}
				</div>
				<div className="flex items-center justify-between border-t px-3 py-2 text-xs text-muted-foreground">
					<span className="flex items-center gap-1">
						<KbdGroup>
							<Kbd className="border font-mono text-[10px]">↑</Kbd>
							<Kbd className="border font-mono text-[10px]">↓</Kbd>
						</KbdGroup>
						to navigate
					</span>
					<span className="flex items-center gap-1">
						<Kbd className="border font-mono text-[10px]">↵</Kbd> to select
					</span>
				</div>
			</DialogContent>
		</Dialog>
	);
}

export function useSearchDialog() {
	const [open, setOpen] = useState(false);

	useHotkey("Mod+K", () => setOpen((prev) => !prev));

	return { open, setOpen };
}
