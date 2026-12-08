import { createFileRoute } from "@tanstack/react-router";
import { hostedSpec } from "@/lib/openapi";

export const Route = createFileRoute("/api/openapi.json")({
	server: {
		handlers: {
			GET: async () => Response.json(hostedSpec),
		},
	},
});
