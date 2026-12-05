import { useSyncExternalStore } from "react";

const STORAGE_KEY = "elmo:filter-shortcuts";
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
	listeners.add(listener);
	window.addEventListener("storage", listener);
	return () => {
		listeners.delete(listener);
		window.removeEventListener("storage", listener);
	};
}

function read(): boolean {
	try {
		return window.localStorage.getItem(STORAGE_KEY) !== "off";
	} catch {
		return true;
	}
}

export function setFilterShortcutsEnabled(enabled: boolean): void {
	try {
		if (enabled) window.localStorage.removeItem(STORAGE_KEY);
		else window.localStorage.setItem(STORAGE_KEY, "off");
	} catch {
		return;
	}
	for (const listener of listeners) listener();
}

/** Single-letter shortcuts fire by accident under speech input, so each viewer can turn them off. */
export function useFilterShortcutsEnabled(): boolean {
	return useSyncExternalStore(subscribe, read, () => true);
}
