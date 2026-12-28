import { useEffect, useReducer } from "react";

const EVERY_MS = 30_000;

/** For text that depends on the current time, which a poll returning the same data wouldn't redraw. */
export function usePeriodicRender(): void {
	const [, render] = useReducer((count: number) => count + 1, 0);
	useEffect(() => {
		const timer = setInterval(render, EVERY_MS);
		return () => clearInterval(timer);
	}, []);
}
