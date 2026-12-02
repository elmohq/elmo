import { describe, expect, it } from "vitest";
import { reportLanguageInstruction } from "@/server/report-language";

describe("reportLanguageInstruction", () => {
	it.each([undefined, "", "en", "en-GB", "EN-us"])("leaves the report in English for %j", (language) => {
		expect(reportLanguageInstruction(language)).toBe("");
	});

	it("asks for the configured language by name", () => {
		expect(reportLanguageInstruction("de")).toContain("German");
		expect(reportLanguageInstruction("pt-BR")).toContain("Brazilian Portuguese");
	});

	it("keeps related prompts verbatim so they still link to the tracked prompt", () => {
		expect(reportLanguageInstruction("fr")).toContain("relatedPrompts verbatim");
	});

	it("falls back to the raw tag when it has no known name", () => {
		expect(reportLanguageInstruction("not a tag")).toContain('"not a tag"');
	});
});
