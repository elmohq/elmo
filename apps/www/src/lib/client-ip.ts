// Vercel sets x-vercel-forwarded-for itself, so prefer it over headers a client could have sent.
export function clientIp(headers: Headers): string {
	const forwarded = headers.get("x-vercel-forwarded-for") ?? headers.get("x-real-ip") ?? headers.get("x-forwarded-for");
	return forwarded?.split(",")[0]?.trim() || "unknown";
}
