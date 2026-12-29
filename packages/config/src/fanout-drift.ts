import type { FanoutSupport } from "./fanout-support";

export interface ProviderTestEntry {
	ts: string;
	status: "pass" | "fail";
	realWebQueries?: number;
}

export type ObservedFanout =
	{ status: "returning" } | { status: "silent"; lastSeen: string | null } | { status: "unknown" };

const QUIET_DAYS = 7;
const QUIET_PASSES = 10;

/** `history` is oldest first. */
export function observeFanout(history: ProviderTestEntry[], now: Date): ObservedFanout {
	const passed = history.filter((entry) => entry.status === "pass" && entry.realWebQueries !== undefined);
	const lastSeen = passed.filter((entry) => (entry.realWebQueries ?? 0) > 0).at(-1)?.ts ?? null;
	if (lastSeen && now.getTime() - new Date(lastSeen).getTime() < QUIET_DAYS * 86_400_000) {
		return { status: "returning" };
	}
	// A target whose test keeps failing hasn't shown it stopped returning queries.
	const quietPasses = lastSeen ? passed.filter((entry) => entry.ts > lastSeen).length : passed.length;
	return quietPasses >= QUIET_PASSES ? { status: "silent", lastSeen } : { status: "unknown" };
}

/**
 * Silence with no `lastSeen` fits both "never" and "discontinued": test history
 * is trimmed, so the last run that returned queries eventually drops out of it.
 */
export function hasFanoutDrifted(declared: FanoutSupport, observed: ObservedFanout): boolean {
	if (observed.status === "unknown") return false;
	if (observed.status === "returning") return declared.status !== "supported";
	switch (declared.status) {
		case "never":
			return observed.lastSeen !== null;
		case "discontinued":
			return observed.lastSeen !== null && observed.lastSeen.slice(0, 10) > declared.since;
		default:
			return true;
	}
}
