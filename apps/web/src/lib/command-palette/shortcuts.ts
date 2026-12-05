export type FilterMenu = "all" | "time" | "model";

export type FilterShortcut = "open" | "clear";

export const FILTER_SHORTCUTS: Array<{ shortcut: FilterShortcut; keys: string[]; label: string }> = [
	{ shortcut: "open", keys: ["F"], label: "Open Filters" },
	{ shortcut: "clear", keys: ["Shift", "F"], label: "Clear Filters" },
];

export type PaletteShortcut = "toggle" | FilterShortcut;

export interface KeyPress {
	key: string;
	code: string;
	shiftKey: boolean;
	metaKey: boolean;
	ctrlKey: boolean;
	altKey: boolean;
	repeat: boolean;
}

export interface ShortcutContext {
	/** Ctrl+K is "delete to end of line" in every macOS text field, so there only Cmd+K opens the palette. */
	apple: boolean;
	filterKeys: boolean;
	typing: boolean;
}

/** Falls back to the key's position so a Cyrillic, Greek, Hebrew or Arabic layout still reaches the letter. */
function pressedLetter(press: KeyPress): string {
	if (/^[a-z]$/i.test(press.key)) return press.key.toLowerCase();
	return press.code.startsWith("Key") ? press.code.slice(3).toLowerCase() : "";
}

function isToggle(press: KeyPress, letter: string, apple: boolean): boolean {
	if (letter !== "k" || press.shiftKey) return false;
	return apple ? press.metaKey && !press.ctrlKey : press.ctrlKey && !press.metaKey;
}

export function paletteShortcut(press: KeyPress, context: ShortcutContext): PaletteShortcut | null {
	if (press.repeat || press.altKey) return null;
	const letter = pressedLetter(press);
	if (press.metaKey || press.ctrlKey) return isToggle(press, letter, context.apple) ? "toggle" : null;
	if (!context.filterKeys || context.typing) return null;
	if (letter !== "f") return null;
	return press.shiftKey ? "clear" : "open";
}

export function ownsKeyboard(target: EventTarget | null): boolean {
	if (!(target instanceof HTMLElement)) return false;
	if (target.isContentEditable) return true;
	return target.closest("input, textarea, select, [role='dialog'], [role='menu'], [role='listbox']") !== null;
}

/** Opening over a dialog would let a result navigate away and drop whatever it had unsaved. */
export function anotherDialogIsOpen(): boolean {
	return (
		document.querySelector("[data-slot='dialog-overlay'], [data-slot='sheet-overlay'], [role='alertdialog']") !== null
	);
}
