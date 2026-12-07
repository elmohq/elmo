import { createServerOnlyFn } from "@tanstack/react-start";
import { Redis } from "@upstash/redis";

let client: Redis | undefined;

export function redisConfigured(): boolean {
	return Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
}

export const getRedis = createServerOnlyFn(() => {
	client ??= new Redis({
		url: process.env.UPSTASH_REDIS_REST_URL!,
		token: process.env.UPSTASH_REDIS_REST_TOKEN!,
	});
	return client;
});
