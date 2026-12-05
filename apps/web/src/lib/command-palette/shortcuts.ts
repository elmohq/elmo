export interface KeyPress {
	key: string;
	code: string;
	shiftKey: boolean;
	metaKey: boolean;
	ctrlKey: boolean;
	altKey: boolean;
	repeat: boolean;
}

/** Falls back to the key's position so a Cyrillic, Greek, Hebrew or Arabic layout still reaches the letter. */
function pressedLetter(press: KeyPress): string {
	if (/^[a-z]$/i.test(press.key)) return press.key.toLowerCase();
	return press.code.startsWith("Key") ? press.code.slice(3).toLowerCase() : "";
}

/** Ctrl+K is "delete to end of line" in every macOS text field, so there only Cmd+K opens the palette. */
export function togglesPalette(press: KeyPress, apple: boolean): boolean {
	if (press.repeat || press.altKey || press.shiftKey || pressedLetter(press) !== "k") return false;
	return apple ? press.metaKey && !press.ctrlKey : press.ctrlKey && !press.metaKey;
}

/** Opening over a dialog would let a result navigate away and drop whatever it had unsaved. */
export function anotherDialogIsOpen(): boolean {
	return (
		document.querySelector("[data-slot='dialog-overlay'], [data-slot='sheet-overlay'], [role='alertdialog']") !== null
	);
}
