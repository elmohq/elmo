import { getRequest } from "@tanstack/react-start/server";
import { clientIp } from "@/lib/client-ip";
import { getRedis, redisConfigured } from "@/lib/redis";
import { ToolError } from "./site-url";

/**
 * A per-IP cap on the free tools. They cost nothing per run, but they do fetch
 * arbitrary URLs on request, and an uncapped endpoint that does that is a
 * crawler someone else gets to point.
 *
 * Fails open: when Upstash is not configured (local dev) or is unreachable, the
 * request proceeds. Losing the limiter should not take the tools down with it.
 */

const WINDOW_SECONDS = 60;

export async function enforceRateLimit(bucket: string, limit: number): Promise<void> {
	if (!redisConfigured()) return;
	const store = getRedis();
	const key = `tools:rate:${bucket}:${clientIp(getRequest().headers)}`;

	try {
		const used = await store.incr(key);
		if (used === 1) await store.expire(key, WINDOW_SECONDS);
		if (used <= limit) return;
	} catch {
		return;
	}

	throw new ToolError("You're going a bit fast for our free tools. Wait a minute and try again.");
}
