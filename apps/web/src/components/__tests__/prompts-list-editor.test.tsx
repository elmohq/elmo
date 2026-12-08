import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { newPromptEntry, type PromptLocales, PromptsListEditor } from "@/components/prompts-list-editor";
import type { MarketSupport } from "@/lib/market-support";

vi.mock("@tanstack/react-router", async () => {
	const actual = await vi.importActual<typeof import("@tanstack/react-router")>("@tanstack/react-router");
	return {
		...actual,
		Link: ({ children, ...props }: Record<string, unknown>) => <a {...props}>{children as never}</a>,
	};
});

vi.mock("@/hooks/use-route-params", () => ({
	useOrganizationParams: () => ({ org: "acme" }),
	useBrandParams: () => ({ org: "acme", brand: "acme" }),
}));

vi.mock("@/hooks/use-deployment-features", () => ({
	useDeploymentMode: () => "local",
}));

const SUPPORT: MarketSupport = {
	brandMarket: { country: "US", language: "en" },
	targets: [{ value: "chatgpt:openai:online", runsPerDay: 1, replication: 1, costPerRunUsd: 0.01 }],
	promptAllowance: null,
};

const LOCALES: PromptLocales = {
	support: SUPPORT,
	translate: async () => [],
	detectLanguage: async () => null,
};

describe("PromptsListEditor responsive layout", () => {
	it("switches between stacked cards and table columns using container width", () => {
		const prompt = newPromptEntry({
			id: "prompt-1",
			value: "best crm for small business",
			tags: ["crm"],
			systemTags: ["unbranded"],
			premiumModels: ["claude"],
			country: "DE",
			language: "de",
		});

		const html = renderToStaticMarkup(
			<PromptsListEditor
				prompts={[prompt]}
				onChange={() => {}}
				changedKeys={new Set([prompt._key])}
				premium={{ total: 20, assignedElsewhere: 4 }}
				variants
				locales={LOCALES}
			/>,
		);

		expect(html).toContain("@container");
		expect(html).toContain("@5xl:hidden");
		expect(html).toContain("@5xl:grid");
		expect(html).not.toContain("md:grid");
		expect(html).not.toContain("md:hidden");
		expect(html).toContain("best crm for small business");
		expect(html).toContain("5 of 20");
	});
});
