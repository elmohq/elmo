/**
 * GET /api/v1/brands/:brandId/citations/gaps — prompts where competitors are
 * cited over the window and the brand is not, a page at a time.
 */
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { publicRange, resolveAnalyticsWindow } from "@/lib/api/analytics-range";
import { createApiHandler, withMethodGuard } from "@/lib/api/handler";
import { analyticsListPaging, analyticsQuery, offsetOf, paginationOf } from "@/lib/api/query";
import { citationGapListSchema } from "@/lib/api/schemas/citations";
import { requireBrandInScope } from "@/lib/api/scope";
import { getBrandCitationGaps } from "@/server/analytics-core";

const listCitationGapsQuery = analyticsQuery.extend({
	...analyticsListPaging,
	q: z.string().optional(),
});

export const Route = createFileRoute("/api/v1/brands/$brandId/citations/gaps")({
	server: {
		handlers: withMethodGuard({
			GET: createApiHandler({
				response: citationGapListSchema,
				query: listCitationGapsQuery,
				scopes: ["read"],
				handle: async ({ params, query, auth }) => {
					const brand = await requireBrandInScope(auth, params.brandId);
					const range = resolveAnalyticsWindow(query.start, query.end);
					const { gaps, total } = await getBrandCitationGaps(
						brand.id,
						range,
						{ model: query.model, tags: query.tags },
						{ search: query.q, limit: query.limit, offset: offsetOf(query) },
					);
					return {
						brandId: brand.id,
						range: publicRange(range),
						data: gaps,
						pagination: paginationOf(query, total),
					};
				},
			}),
		}),
	},
});
