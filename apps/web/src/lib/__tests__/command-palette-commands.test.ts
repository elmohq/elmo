import type { Brand } from "@workspace/lib/db/schema";
import { describe, expect, it } from "vitest";
import { brandSwitchLink } from "@/lib/command-palette/brand-switch";
import {
	buildCommands,
	type CommandContext,
	filterMenuGroups,
	resolveFilterMenu,
	resultGroups,
} from "@/lib/command-palette/commands";
import { indexItems } from "@/lib/command-palette/search";
import { type KeyPress, paletteShortcut } from "@/lib/command-palette/shortcuts";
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
		tags: ["branded", "unbranded", "pricing"],
		shortcutsEnabled: true,
	});
	const all = (overrides: Partial<CommandContext>) => buildCommands(context(overrides));
	const choices = (overrides: Partial<CommandContext>) => all(overrides).filter((command) => command.filterKind);
	const byId = (overrides: Partial<CommandContext>, id: string) => all(overrides).find((command) => command.id === id);

	it("offers no filters on a page without a filter bar", () => {
		expect(all({}).filter((command) => command.group === "Filters")).toEqual([]);
	});

	it("marks the time range and model in effect, defaults included", () => {
		const current = choices({ filters: filters() })
			.filter((command) => command.current)
			.map((command) => command.id);

		expect(current).toEqual(["filter:lookback:1m", "filter:model:all"]);
	});

	it("drops a filter from the URL when it is set back to its default", () => {
		const page = { filters: filters({ lookback: "1w", model: "claude" }) };

		expect(byId(page, "filter:lookback:1m")?.filter).toEqual({ lookback: undefined });
		expect(byId(page, "filter:lookback:3m")?.filter).toEqual({ lookback: "3m" });
		expect(byId(page, "filter:model:all")?.filter).toEqual({ model: undefined });
	});

	it("adds a tag to the ones already chosen and removes one that is", () => {
		const page = { filters: filters({ tags: "pricing" }) };

		expect(byId(page, "filter:tag:branded")?.filter).toEqual({ tags: "pricing,branded" });
		expect(byId(page, "filter:tag:pricing")).toMatchObject({ current: true, filter: { tags: undefined } });
	});

	it("leaves the model choice out when the brand tracks a single model", () => {
		const page = { filters: { ...filters(), models: ["chatgpt"] } };

		expect(choices(page).some((command) => command.filterKind === "model")).toBe(false);
		expect(byId(page, "filter:menu:model")).toBeUndefined();
	});

	it("offers to clear filters only when something narrows the page, and leaves the time range alone", () => {
		expect(byId({ filters: filters() }, "filter:clear")).toBeUndefined();
		expect(byId({ filters: filters({ lookback: "1w" }) }, "filter:clear")).toBeUndefined();
		expect(byId({ filters: filters({ tags: "pricing", lookback: "1w" }) }, "filter:clear")?.filter).toEqual({
			q: undefined,
			tags: undefined,
			model: undefined,
		});
	});

	it("shows the keys on the two commands they run, until the viewer turns the shortcuts off", () => {
		const on = { filters: filters({ tags: "pricing" }) };
		const off = { filters: { ...filters({ tags: "pricing" }), shortcutsEnabled: false } };

		expect(
			all(on)
				.filter((command) => command.shortcut)
				.map((command) => [command.label, command.shortcut]),
		).toEqual([
			["Show All Filters", ["F"]],
			["Clear Filters", ["Shift", "F"]],
		]);
		expect(all(off).filter((command) => command.shortcut)).toEqual([]);
		expect(byId(off, "filter:shortcuts")?.label).toBe("Turn On Filter Keyboard Shortcuts");
		expect(byId({ filters: filters() }, "filter:shortcuts")?.label).toBe("Turn Off Filter Keyboard Shortcuts");
	});

	it("lists every filter the page has when the whole menu is asked for", () => {
		const groups = filterMenuGroups(all({ filters: filters({ tags: "pricing" }) }), "all", "");

		expect(groups.map((group) => [group.heading, group.commands.length])).toEqual([
			["Set Time Range", 6],
			["Filter by Model", 3],
			["Filter by Tag", 3],
			["Clear", 1],
		]);
	});

	it("narrows the menu to one kind of filter, keeping the way to clear them", () => {
		const groups = filterMenuGroups(all({ filters: filters({ model: "claude" }) }), "time", "");

		expect(groups.map((group) => group.heading)).toEqual(["Set Time Range", "Clear"]);
	});

	it("narrows the menu by what is typed", () => {
		const groups = filterMenuGroups(all({ filters: filters() }), "all", "pric");

		expect(groups).toEqual([
			{ heading: "Filter by Tag", commands: [expect.objectContaining({ id: "filter:tag:pricing" })] },
		]);
	});

	it("has no filter menu on a page without filters", () => {
		expect(resolveFilterMenu("all", all({}))).toBeNull();
	});

	describe("searching", () => {
		const prompts = indexItems([
			{ id: "prompt:1", group: "Prompts" as const, label: "filter pitcher reviews" },
			{ id: "prompt:2", group: "Prompts" as const, label: "best water filters" },
		]);
		const search = (query: string, overrides: Partial<CommandContext> = { filters: filters() }) => {
			const commands = all(overrides);
			return resultGroups({ commands, commandIndex: indexItems(commands), promptIndex: prompts, menu: null, query });
		};
		const headings = (query: string) => search(query).map((group) => group.heading);

		it("lists every filter for the word filters, followed by whatever else it matches", () => {
			expect(headings("filters")).toEqual(["Set Time Range", "Filter by Model", "Filter by Tag", "Open Prompt"]);
			expect(
				search("filters")
					.at(-1)
					?.commands.map((command) => command.label),
			).toContain("best water filters");
		});

		it("still finds a prompt whose text starts with the word filter", () => {
			const found = search("filter pitcher").flatMap((group) => group.commands.map((command) => command.label));

			expect(found).toEqual(["filter pitcher reviews"]);
		});

		it("finds one filter by naming it after the word", () => {
			const found = search("filter claude").flatMap((group) => group.commands.map((command) => command.id));

			expect(found).toEqual(["filter:model:claude"]);
		});

		it("treats the word as an ordinary search on a page without filters", () => {
			expect(search("filters", {}).map((group) => group.heading)).toEqual(["Open Prompt"]);
		});
	});
});

describe("paletteShortcut", () => {
	const key = (name: string, modifiers: Partial<KeyPress> = {}): KeyPress => ({
		key: name,
		code: "",
		shiftKey: false,
		metaKey: false,
		ctrlKey: false,
		altKey: false,
		repeat: false,
		...modifiers,
	});
	const page = { apple: false, filterKeys: true, typing: false };

	it("toggles the palette on Ctrl+K, even while typing or with filter keys off", () => {
		expect(paletteShortcut(key("k", { ctrlKey: true }), { apple: false, filterKeys: false, typing: true })).toBe(
			"toggle",
		);
	});

	it("uses Cmd+K on Apple platforms and leaves Ctrl+K to the text field", () => {
		const apple = { ...page, apple: true };

		expect(paletteShortcut(key("k", { metaKey: true }), apple)).toBe("toggle");
		expect(paletteShortcut(key("k", { ctrlKey: true }), apple)).toBeNull();
		expect(paletteShortcut(key("k", { metaKey: true }), page)).toBeNull();
	});

	it("opens the filters on F and leaves the other letters alone", () => {
		expect(paletteShortcut(key("f"), page)).toBe("open");
		expect(paletteShortcut(key("t"), page)).toBeNull();
		expect(paletteShortcut(key("m"), page)).toBeNull();
	});

	it("clears filters on Shift+F", () => {
		expect(paletteShortcut(key("F", { shiftKey: true }), page)).toBe("clear");
	});

	it("reads the key's position when the layout does not type Latin letters", () => {
		expect(paletteShortcut(key("а", { code: "KeyF" }), page)).toBe("open");
		expect(paletteShortcut(key("л", { code: "KeyK", ctrlKey: true }), page)).toBe("toggle");
	});

	it("follows the letter, not the position, on a rearranged Latin layout", () => {
		expect(paletteShortcut(key("u", { code: "KeyF" }), page)).toBeNull();
	});

	it("ignores a key that is being held down", () => {
		expect(paletteShortcut(key("f", { repeat: true }), page)).toBeNull();
		expect(paletteShortcut(key("k", { ctrlKey: true, repeat: true }), page)).toBeNull();
	});

	it("leaves the letters alone while typing or when filter keys are off", () => {
		expect(paletteShortcut(key("f"), { ...page, typing: true })).toBeNull();
		expect(paletteShortcut(key("f"), { ...page, filterKeys: false })).toBeNull();
	});

	it("ignores other keys and browser shortcuts that share a letter", () => {
		expect(paletteShortcut(key("v"), page)).toBeNull();
		expect(paletteShortcut(key("f", { ctrlKey: true }), page)).toBeNull();
		expect(paletteShortcut(key("t", { metaKey: true }), page)).toBeNull();
	});
});
