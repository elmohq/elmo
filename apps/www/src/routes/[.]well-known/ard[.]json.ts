import { createFileRoute } from "@tanstack/react-router";
import { aiCatalog, aiCatalogHeaders } from "@/lib/ai-catalog";

export const Route = createFileRoute("/.well-known/ard.json")({
	server: {
		handlers: {
			GET: async () => Response.json(aiCatalog, { headers: aiCatalogHeaders }),
		},
	},
});
