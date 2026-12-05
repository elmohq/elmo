import type { Brand } from "@workspace/lib/db/schema";
import { describe, expect, it } from "vitest";
import { brandSwitchLink } from "@/lib/command-palette/brand-switch";
import { buildCommands, type CommandContext } from "@/lib/command-palette/commands";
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

describe("clearing filters", () => {
	const clear = (filters?: Record<string, string>) =>
		buildCommands(context({ filters })).find((command) => command.id === "filter:clear");

	it("is not offered on a page without a filter bar", () => {
		expect(clear()).toBeUndefined();
	});

	it("is offered only when something narrows the page, and leaves the time range alone", () => {
		expect(clear({})).toBeUndefined();
		expect(clear({ lookback: "1w" })).toBeUndefined();
		expect(clear({ model: "claude" })).toBeDefined();
		expect(clear({ q: "boots" })).toBeDefined();
		expect(clear({ tags: "pricing", lookback: "1w" })?.filter).toEqual({
			q: undefined,
			tags: undefined,
			model: undefined,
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
	const page = { apple: false, filters: true, typing: false };

	it("toggles the palette on Ctrl+K, even while typing or on a page without filters", () => {
		expect(paletteShortcut(key("k", { ctrlKey: true }), { apple: false, filters: false, typing: true })).toBe("toggle");
	});

	it("uses Cmd+K on Apple platforms and leaves Ctrl+K to the text field", () => {
		const apple = { ...page, apple: true };

		expect(paletteShortcut(key("k", { metaKey: true }), apple)).toBe("toggle");
		expect(paletteShortcut(key("k", { ctrlKey: true }), apple)).toBeNull();
		expect(paletteShortcut(key("k", { metaKey: true }), page)).toBeNull();
	});

	it("clears filters on Shift+F and leaves a plain F alone", () => {
		expect(paletteShortcut(key("F", { shiftKey: true }), page)).toBe("clear-filters");
		expect(paletteShortcut(key("f"), page)).toBeNull();
	});

	it("reads the key's position when the layout does not type Latin letters", () => {
		expect(paletteShortcut(key("А", { code: "KeyF", shiftKey: true }), page)).toBe("clear-filters");
		expect(paletteShortcut(key("л", { code: "KeyK", ctrlKey: true }), page)).toBe("toggle");
	});

	it("follows the letter, not the position, on a rearranged Latin layout", () => {
		expect(paletteShortcut(key("U", { code: "KeyF", shiftKey: true }), page)).toBeNull();
	});

	it("ignores a key that is being held down", () => {
		expect(paletteShortcut(key("F", { shiftKey: true, repeat: true }), page)).toBeNull();
		expect(paletteShortcut(key("k", { ctrlKey: true, repeat: true }), page)).toBeNull();
	});

	it("leaves Shift+F alone while typing or on a page without filters", () => {
		expect(paletteShortcut(key("F", { shiftKey: true }), { ...page, typing: true })).toBeNull();
		expect(paletteShortcut(key("F", { shiftKey: true }), { ...page, filters: false })).toBeNull();
	});

	it("ignores other keys and browser shortcuts that share a letter", () => {
		expect(paletteShortcut(key("v"), page)).toBeNull();
		expect(paletteShortcut(key("f", { ctrlKey: true }), page)).toBeNull();
		expect(paletteShortcut(key("F", { shiftKey: true, ctrlKey: true }), page)).toBeNull();
	});
});
