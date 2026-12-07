import { LANGUAGES, type Market, resolveMarket } from "@workspace/config/markets";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "@workspace/ui/components/command";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@workspace/ui/components/dialog";
import { Spinner } from "@workspace/ui/components/spinner";
import { useState } from "react";
import { languageName, sortedByName } from "@/lib/market-names";
import type { MarketSupport } from "@/lib/market-support";
import { m } from "@/paraglide/messages.js";

export interface TranslationSource {
	groupId: string;
	value: string;
	country: string | null;
	language: string | null;
}

export interface TranslatedDraft {
	source: TranslationSource;
	language: string;
	value: string;
}

export type TranslateFn = (
	market: Market,
	texts: string[],
	languages: (string | null)[],
) => Promise<{ translation: string }[]>;

interface TranslatePromptsDialogProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	source: TranslationSource | null;
	existing: readonly TranslationSource[];
	support: MarketSupport;
	room: number;
	translate: TranslateFn;
	onTranslated: (drafts: TranslatedDraft[]) => void;
}

export function TranslatePromptsDialog({
	open,
	onOpenChange,
	source,
	existing,
	support,
	room,
	translate,
	onTranslated,
}: TranslatePromptsDialogProps) {
	const [selected, setSelected] = useState<string[]>([]);
	const [working, setWorking] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const languageOf = (row: TranslationSource) => resolveMarket(row, support.brandMarket).language;
	const taken = new Set(existing.filter((row) => row.groupId === source?.groupId).map(languageOf));
	const overCapacity = selected.length > room;

	const close = (next: boolean) => {
		if (working) return;
		if (!next) {
			setSelected([]);
			setError(null);
		}
		onOpenChange(next);
	};

	const toggle = (code: string) =>
		setSelected((prev) => (prev.includes(code) ? prev.filter((entry) => entry !== code) : [...prev, code]));

	const run = async () => {
		if (!source) return;
		setWorking(true);
		setError(null);
		try {
			const { country } = resolveMarket(source, support.brandMarket);
			const drafts: TranslatedDraft[] = [];
			for (const language of selected) {
				const [translated] = await translate({ country, language }, [source.value], [source.language]);
				drafts.push({ source, language, value: translated.translation });
			}
			onTranslated(drafts);
			setSelected([]);
			onOpenChange(false);
		} catch (err) {
			setError(err instanceof Error ? err.message : m.translate_prompts_dialog_couldnt_translate_this_prompt());
		} finally {
			setWorking(false);
		}
	};

	return (
		<Dialog open={open} onOpenChange={close}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>{m.translate_prompts_dialog_translate_prompt()}</DialogTitle>
					<DialogDescription>
						{m.translate_prompts_dialog_choose_the_languages_to_translate({ prompt: source?.value ?? "" })}
					</DialogDescription>
				</DialogHeader>

				<Command className="rounded-md border">
					<CommandInput placeholder={m.translate_prompts_dialog_search_languages()} />
					<CommandList className="max-h-60">
						<CommandEmpty>{m.translate_prompts_dialog_no_language_matches()}</CommandEmpty>
						<CommandGroup>
							{sortedByName(LANGUAGES, languageName).map((language) => (
								<CommandItem
									key={language.code}
									value={languageName(language.code)}
									disabled={taken.has(language.code) || working}
									onSelect={() => toggle(language.code)}
								>
									<Checkbox checked={selected.includes(language.code)} className="pointer-events-none" />
									<span className="flex-1">{languageName(language.code)}</span>
									{taken.has(language.code) && (
										<span className="text-xs text-muted-foreground">{m.translate_prompts_dialog_already_added()}</span>
									)}
								</CommandItem>
							))}
						</CommandGroup>
					</CommandList>
				</Command>

				{overCapacity && (
					<p role="alert" className="text-sm text-destructive">
						{m.translate_prompts_dialog_that_is_more_than_the({ count: selected.length - room })}
					</p>
				)}
				{error && (
					<p role="alert" className="text-sm text-destructive">
						{error}
					</p>
				)}

				<DialogFooter>
					<Button variant="outline" onClick={() => close(false)} disabled={working} className="cursor-pointer">
						{m.common_cancel()}
					</Button>
					<Button onClick={run} disabled={selected.length === 0 || overCapacity || working} className="cursor-pointer">
						{working && <Spinner className="size-3.5" />}
						{m.translate_prompts_dialog_add_variants({ count: Math.max(selected.length, 1) })}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
