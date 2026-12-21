import { LANGUAGES } from "@workspace/config/markets";
import { wholeWordPattern } from "../mentions";

/**
 * The detector's score below which a guess is dropped. Short English prompts
 * made of product names score up to about 0.66 for some other language; real
 * text in another language scores 0.7 and up.
 */
const MIN_CONFIDENCE = 0.7;

/**
 * Answers the detector gives for more than one supported language: it has no
 * Indonesian and reads it as Malay, and reads Serbian in Latin script as
 * Croatian. Neither is safe to store unasked.
 */
const AMBIGUOUS = new Set(["ms", "hr"]);

type Detector = typeof import("eld/medium")["eld"];

let detector: Promise<Detector> | undefined;

function loadDetector(): Promise<Detector> {
	detector ??= import("eld/medium").then(({ eld }) => {
		eld.setLanguageSubset(LANGUAGES.map((language) => language.code));
		return eld;
	});
	return detector;
}

export async function detectLanguage(text: string, ignore: readonly string[] = []): Promise<string | null> {
	const names = ignore.filter((name) => name.trim().length > 0);
	const stripped = names.reduce((rest, name) => rest.replace(wholeWordPattern(name), " "), text);

	const result = (await loadDetector()).detect(stripped);
	if (!result.language || !result.isReliable() || AMBIGUOUS.has(result.language)) return null;

	return (result.getScores()[result.language] ?? 0) >= MIN_CONFIDENCE ? result.language : null;
}
