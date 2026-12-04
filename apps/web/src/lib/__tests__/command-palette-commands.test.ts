import type { Brand } from "@workspace/lib/db/schema";
import { describe, expect, it } from "vitest";
import { brandSwitchLink } from "@/lib/command-palette/brand-switch";
import {
	buildCommands,
	type CommandContext,
	filterMenuGroups,
	resolveFilterMenu,
} from "@/lib/command-palette/commands";
import { paletteShortcut } from "@/lib/command-palette/shortcuts";
import type { OrganizationSummary } from "@/lib/organizations/types";

const acme: OrganizationSummary = {
	id: "org-acme",
	slug: "acme",
	name: "Acme",
	brandCreation: { kind: "allowed" },
	brands: [
		{ id: "b-boots", slug: "boots", name: "Acme Boots", website: "https://boots.example.com", onboarded: true },
		{ id: "b-tents", slug: null, name: "Acme Tents", website: "https://tents.example.com", onboarded: true },
		{ id: "b-new", slug: "new", name: "Acme New", website: "https://new.example.com", onboarded: false },
	],
};

const globex: OrganizationSummary = {
	id: "org-globex",
	slug: "globex",
	name: "Globex",
	brandCreation: { kind: "not-offered" },
	brands: [],
};

const boots = { ...acme.brands[0], organizationId: acme.id } as Brand;

function context(overrides: Partial<CommandContext> = {}): CommandContext {
	return {
		scope: { section: "brand", organization: acme, brand: boots },
		organizations: [acme, globex],
		pathname: "/app/org/acme/brand/boots/citations",
		mode: "local",
		isAdmin: false,
		hasReportAccess: false,
		supportChat: false,
		...overrides,
	};
}

const find = (commands: ReturnType<typeof buildCommands>, label: string) =>
	commands.filter((command) => command.label === label);

describe("buildCommands", () => {
	it("offers the current brand's pages up front and the organization's only on search", () => {
		const commands = buildCommands(context());

		expect(find(commands, "Citations")[0]).toMatchObject({ group: "Pages", suggested: true });
		expect(find(commands, "API Keys")[0]).toMatchObject({ group: "Pages", suggested: false });
	});

	it("lists every brand but does not suggest switching to the one already open", () => {
		const brands = buildCommands(context()).filter((command) => command.group === "Brands");

		expect(brands.map((command) => command.label)).toEqual(["Acme Boots", "Acme Tents", "Acme New"]);
		expect(brands[0]).toMatchObject({ current: true, suggested: false });
		expect(brands[1]).toMatchObject({ current: false, suggested: true });
	});

	it("offers other organizations but not the one whose pages are already listed", () => {
		const organizations = buildCommands(context()).filter((command) => command.group === "Organizations");

		expect(organizations.map((command) => command.label)).toEqual(["Globex"]);
	});

	it("offers brand creation only where the organization allows it", () => {
		expect(find(buildCommands(context()), "New Brand")).toHaveLength(1);
		expect(
			find(buildCommands(context({ scope: { section: "organization", organization: globex } })), "New Brand"),
		).toHaveLength(0);
	});

	it("hides admin pages from viewers who are not admins", () => {
		expect(find(buildCommands(context()), "Workflows")).toHaveLength(0);
		expect(find(buildCommands(context({ isAdmin: true })), "Workflows")).toHaveLength(1);
	});

	it("leaves account actions out of the shared demo account", () => {
		const labels = buildCommands(context({ mode: "demo" })).map((command) => command.label);

		expect(labels).not.toContain("Log Out");
		expect(labels).not.toContain("Change Password");
	});

	it("offers support only when the chat is available", () => {
		expect(find(buildCommands(context()), "Contact Support")).toHaveLength(0);
		expect(find(buildCommands(context({ supportChat: true })), "Contact Support")).toHaveLength(1);
	});
});

describe("brandSwitchLink", () => {
	const tents = acme.brands[1];

	it("keeps the viewer on the same page of the other brand", () => {
		expect(brandSwitchLink("/app/org/acme/brand/boots/citations", acme, tents)).toEqual({
			to: "/app/org/$org/brand/$brand/citations",
			params: { org: "acme", brand: "b-tents" },
		});
		expect(brandSwitchLink("/app/org/acme/brand/boots/settings/competitors/", acme, tents).to).toBe(
			"/app/org/$org/brand/$brand/settings/competitors",
		);
	});

	it("lands on the overview from a page that belongs to the old brand alone", () => {
		expect(brandSwitchLink("/app/org/acme/brand/boots/prompts/123", acme, tents).to).toBe("/app/org/$org/brand/$brand");
	});

	it("lands on the overview from outside a brand", () => {
		expect(brandSwitchLink("/app/org/acme/settings/brands", acme, tents).to).toBe("/app/org/$org/brand/$brand");
	});

	it("lands on the overview of a brand that is not set up yet, which has no other pages", () => {
		expect(brandSwitchLink("/app/org/acme/brand/boots/citations", acme, acme.brands[2]).to).toBe(
			"/app/org/$org/brand/$brand",
		);
	});
});

describe("page filters", () => {
	const filters = (search: Record<string, string> = {}) => ({
		search,
		models: ["all", "chatgpt", "claude"],
		tags: ["comparison", "pricing"],
	});
	const offered = (overrides: Partial<CommandContext>) =>
		buildCommands(context(overrides)).filter((command) => command.group === "Filters");

	it("offers no filters on a page without a filter bar", () => {
		expect(offered({})).toEqual([]);
	});

	it("marks the time range and model in effect, defaults included", () => {
		const current = offered({ filters: filters() })
			.filter((command) => command.current)
			.map((command) => command.id);

		expect(current).toEqual(["filter:lookback:1m", "filter:model:all"]);
	});

	it("drops a filter from the URL when it is set back to its default", () => {
		const commands = offered({ filters: filters({ lookback: "1w", model: "claude" }) });

		expect(commands.find((command) => command.id === "filter:lookback:1m")?.filter).toEqual({ lookback: undefined });
		expect(commands.find((command) => command.id === "filter:lookback:3m")?.filter).toEqual({ lookback: "3m" });
		expect(commands.find((command) => command.id === "filter:model:all")?.filter).toEqual({ model: undefined });
	});

	it("adds a tag to the ones already chosen and removes one that is", () => {
		const commands = offered({ filters: filters({ tags: "pricing" }) });

		expect(commands.find((command) => command.id === "filter:tag:comparison")?.filter).toEqual({
			tags: "pricing,comparison",
		});
		expect(commands.find((command) => command.id === "filter:tag:pricing")).toMatchObject({
			current: true,
			filter: { tags: undefined },
		});
	});

	it("leaves the model choice out when the brand tracks a single model", () => {
		const commands = offered({ filters: { ...filters(), models: ["chatgpt"] } });

		expect(commands.some((command) => command.hint === "Model")).toBe(false);
	});

	it("offers to clear filters only when one is set", () => {
		expect(offered({ filters: filters() }).some((command) => command.id === "filter:clear")).toBe(false);
		expect(offered({ filters: filters({ tags: "pricing" }) }).some((command) => command.id === "filter:clear")).toBe(
			true,
		);
	});

	it("lists every filter the page has when the whole menu is asked for", () => {
		const groups = filterMenuGroups(buildCommands(context({ filters: filters({ tags: "pricing" }) })), "all", "");

		expect(groups.map((group) => [group.heading, group.commands.length])).toEqual([
			["Time Range", 6],
			["Model", 3],
			["Tags", 2],
			["Reset", 1],
		]);
	});

	it("narrows the menu to one kind of filter, keeping the way to clear them", () => {
		const groups = filterMenuGroups(buildCommands(context({ filters: filters({ model: "claude" }) })), "time", "");

		expect(groups.map((group) => group.heading)).toEqual(["Time Range", "Reset"]);
	});

	it("narrows the menu by what is typed", () => {
		const groups = filterMenuGroups(buildCommands(context({ filters: filters() })), "all", "pric");

		expect(groups).toEqual([{ heading: "Tags", commands: [expect.objectContaining({ id: "filter:tag:pricing" })] }]);
	});
});

describe("resolveFilterMenu", () => {
	it("opens the full filter menu when the query starts with filter or filters", () => {
		expect(resolveFilterMenu(null, true, "filters")).toEqual({ menu: "all", menuQuery: "" });
		expect(resolveFilterMenu(null, true, "Filter claude")).toEqual({ menu: "all", menuQuery: "claude" });
	});

	it("leaves other queries alone, including words that merely start the same way", () => {
		expect(resolveFilterMenu(null, true, "visibility").menu).toBeNull();
		expect(resolveFilterMenu(null, true, "filtered water bottles").menu).toBeNull();
	});

	it("keeps a menu opened by its shortcut, searching it with everything typed", () => {
		expect(resolveFilterMenu("time", true, "filters")).toEqual({ menu: "time", menuQuery: "filters" });
	});

	it("has no menu on a page without filters", () => {
		expect(resolveFilterMenu("all", false, "filters").menu).toBeNull();
	});
});

describe("paletteShortcut", () => {
	const key = (name: string, modifiers: Partial<Parameters<typeof paletteShortcut>[0]> = {}) => ({
		key: name,
		shiftKey: false,
		metaKey: false,
		ctrlKey: false,
		altKey: false,
		...modifiers,
	});
	const onFilteredPage = { hasFilters: true, typing: false };

	it("toggles the palette on Cmd+K or Ctrl+K, even while typing", () => {
		expect(paletteShortcut(key("k", { metaKey: true }), { hasFilters: false, typing: true })).toBe("toggle");
		expect(paletteShortcut(key("K", { ctrlKey: true }), onFilteredPage)).toBe("toggle");
	});

	it("opens a filter menu on its letter", () => {
		expect(paletteShortcut(key("f"), onFilteredPage)).toBe("all");
		expect(paletteShortcut(key("t"), onFilteredPage)).toBe("time");
		expect(paletteShortcut(key("m"), onFilteredPage)).toBe("model");
	});

	it("clears filters on Shift+F", () => {
		expect(paletteShortcut(key("F", { shiftKey: true }), onFilteredPage)).toBe("clear");
	});

	it("leaves the letters alone while typing or on a page without filters", () => {
		expect(paletteShortcut(key("f"), { hasFilters: true, typing: true })).toBeNull();
		expect(paletteShortcut(key("f"), { hasFilters: false, typing: false })).toBeNull();
	});

	it("ignores other keys and browser shortcuts that share a letter", () => {
		expect(paletteShortcut(key("v"), onFilteredPage)).toBeNull();
		expect(paletteShortcut(key("f", { ctrlKey: true }), onFilteredPage)).toBeNull();
		expect(paletteShortcut(key("t", { metaKey: true }), onFilteredPage)).toBeNull();
	});
});
