import { useEffect, useSyncExternalStore } from "react";

let mounted = 0;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

function emit(): void {
	for (const listener of listeners) listener();
}

export function useAnnounceFilterBar(): void {
	useEffect(() => {
		mounted++;
		emit();
		return () => {
			mounted--;
			emit();
		};
	}, []);
}

/**
 * Whether the page on screen is showing the filter bar. Asked of the bar
 * itself because a page can drop it for an empty or onboarding state, and a
 * filter changed there would move the URL with nothing to show for it.
 */
export function useFilterBarShown(): boolean {
	return useSyncExternalStore(
		subscribe,
		() => mounted > 0,
		() => false,
	);
}
