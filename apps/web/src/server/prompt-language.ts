import type { Market } from "@workspace/config/markets";
import { db } from "@workspace/lib/db/db";
import { brands, competitors } from "@workspace/lib/db/schema";
import { detectLanguage } from "@workspace/lib/markets/detect-language";
import { type TranslatedPrompt, translatePrompts } from "@workspace/lib/markets/translate";
import { eq } from "drizzle-orm";

export type PromptLanguageDetector = (text: string, stored?: string | null) => Promise<string | null>;

async function brandWording(brandId: string): Promise<{ language: string; names: string[] } | null> {
	const [[brand], rivals] = await Promise.all([
		db
			.select({ name: brands.name, aliases: brands.aliases, language: brands.language })
			.from(brands)
			.where(eq(brands.id, brandId)),
		db
			.select({ name: competitors.name, aliases: competitors.aliases })
			.from(competitors)
			.where(eq(competitors.brandId, brandId)),
	]);
	if (!brand) return null;
	const names = [...new Set([brand, ...rivals].flatMap((company) => [company.name, ...company.aliases]))];
	return { language: brand.language, names };
}

export function detectorFor(wording: { language: string; names: string[] }): PromptLanguageDetector {
	return async (text, stored = null) => {
		const language = await detectLanguage(text, wording.names);
		if (language === null) return stored;
		return language === wording.language ? null : language;
	};
}

export async function promptLanguageDetector(brandId: string): Promise<PromptLanguageDetector> {
	const wording = await brandWording(brandId);
	return wording ? detectorFor(wording) : async () => null;
}

export async function draftPromptTranslations(
	brandId: string,
	market: Market,
	texts: string[],
	languages: readonly (string | null)[] = [],
): Promise<TranslatedPrompt[]> {
	const wording = await brandWording(brandId);
	if (!wording) throw new Error("Brand not found");

	const detect = detectorFor(wording);
	const written = await Promise.all(
		texts.map(async (text, index) => (await detect(text, languages[index])) ?? wording.language),
	);
	const foreign = texts.filter((_, index) => written[index] !== market.language);
	const translated =
		foreign.length > 0 ? await translatePrompts({ brandId, keepAsWritten: wording.names, texts: foreign, market }) : [];

	let next = 0;
	return texts.map((text, index) =>
		written[index] === market.language ? { source: text, translation: text } : translated[next++],
	);
}
