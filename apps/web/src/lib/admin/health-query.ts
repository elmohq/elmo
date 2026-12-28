import { getAdminSystemHealthFn } from "@/server/admin";

export const adminHealthQuery = {
	queryKey: ["admin", "health"] as const,
	queryFn: () => getAdminSystemHealthFn(),
	refetchInterval: 30_000,
};
