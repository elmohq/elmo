import type { FilterMenu } from "@/lib/command-palette/commands";

export type FilterShortcut = FilterMenu | "clear";

export const FILTER_SHORTCUT_KEYS: Record<FilterShortcut, string[]> = {
	all: ["F"],
	time: ["T"],
	model: ["M"],
	clear: ["Shift", "F"],
};

export type PaletteShortcut = "toggle" | FilterShortcut;

interface KeyPress {
	key: string;
	shiftKey: boolean;
	metaKey: boolean;
	ctrlKey: boolean;
	altKey: boolean;
}

export function paletteShortcut(
	press: KeyPress,
	page: { hasFilters: boolean; typing: boolean },
): PaletteShortcut | null {
	if (press.altKey) return null;
	const key = press.key.toLowerCase();
	if (press.metaKey || press.ctrlKey) return key === "k" && !press.shiftKey ? "toggle" : null;
	if (!page.hasFilters || page.typing) return null;
	if (key === "f") return press.shiftKey ? "clear" : "all";
	if (press.shiftKey) return null;
	if (key === "t") return "time";
	if (key === "m") return "model";
	return null;
}

export function ownsKeyboard(target: EventTarget | null): boolean {
	if (!(target instanceof HTMLElement)) return false;
	if (target.isContentEditable) return true;
	return target.closest("input, textarea, select, [role='dialog'], [role='menu'], [role='listbox']") !== null;
}
