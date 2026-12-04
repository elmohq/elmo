import type { FilterMenu } from "@/lib/command-palette/commands";

export type FilterShortcut = FilterMenu | "clear";

/** Shown beside the commands these keys run, so the palette teaches them. */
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

/**
 * Cmd/Ctrl+K works everywhere. The bare letters belong to the page's filters,
 * so they only count on a page that has them and while nothing is being typed.
 */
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

/** Keys typed into a field, or a menu or dialog that owns the keyboard, are not shortcuts. */
export function ownsKeyboard(target: EventTarget | null): boolean {
	if (!(target instanceof HTMLElement)) return false;
	if (target.isContentEditable) return true;
	return target.closest("input, textarea, select, [role='dialog'], [role='menu'], [role='listbox']") !== null;
}
