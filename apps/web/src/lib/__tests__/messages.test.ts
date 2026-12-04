import { describe, expect, it } from "vitest";
import { m } from "@/paraglide/messages.js";
import de from "../../../messages/de.json";
import deCH from "../../../messages/de-CH.json";
import en from "../../../messages/en.json";

const placeholders = (message: unknown) => new Set(JSON.stringify(message).match(/\{\w+\}/g));
const keys = (messages: object) => Object.keys(messages).filter((key) => !key.startsWith("$"));

describe("German messages", () => {
	it("translate every English message with the same placeholders", () => {
		const german = de as Record<string, unknown>;
		for (const key of keys(en)) {
			expect(german[key], key).toBeDefined();
			expect(placeholders(german[key]), key).toEqual(placeholders((en as Record<string, unknown>)[key]));
		}
	});

	it("only override German where Swiss spelling differs", () => {
		for (const key of keys(deCH)) {
			expect(JSON.stringify((deCH as Record<string, unknown>)[key]), key).not.toMatch(/ß|„/);
		}
	});

	it("fall back from Swiss German to German", () => {
		expect(m.nav_user_language({}, { locale: "de-CH" })).toBe("Sprache");
		expect(m.prompt_suggestions_close({}, { locale: "de" })).toBe("Schließen");
		expect(m.prompt_suggestions_close({}, { locale: "de-CH" })).toBe("Schliessen");
	});
});
