export const GO_TO_LEADER = "g";

/** Long enough to find the second key, short enough that a stray G is forgotten. */
const CHORD_WINDOW_MS = 1500;

export interface ChordState {
	/** When the leader was pressed, while its second key is still awaited. */
	armedAt: number | null;
}

export const IDLE_CHORD: ChordState = { armedAt: null };

/**
 * G then a letter. Returns the letter once the pair is complete; any other
 * key, or a pause, drops the leader so ordinary typing never fires a jump.
 */
export function advanceChord(state: ChordState, key: string, now: number): { state: ChordState; letter?: string } {
	const pressed = key.toLowerCase();
	const armed = state.armedAt !== null && now - state.armedAt <= CHORD_WINDOW_MS;

	if (armed) return pressed.length === 1 ? { state: IDLE_CHORD, letter: pressed } : { state: IDLE_CHORD };
	if (pressed === GO_TO_LEADER) return { state: { armedAt: now } };
	return { state: IDLE_CHORD };
}

/** Keys typed into a field, or a menu or dialog that owns the keyboard, are not shortcuts. */
export function ownsKeyboard(target: EventTarget | null): boolean {
	if (!(target instanceof HTMLElement)) return false;
	if (target.isContentEditable) return true;
	return target.closest("input, textarea, select, [role='dialog'], [role='menu'], [role='listbox']") !== null;
}
