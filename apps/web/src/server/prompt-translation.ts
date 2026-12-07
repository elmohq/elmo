import { createServerFn } from "@tanstack/react-start";
import { countrySchema, languageSchema } from "@workspace/config/markets";
import { MAX_PROMPTS } from "@workspace/lib/constants";
import { z } from "zod";
import { requireBrandSession } from "@/lib/auth/helpers";
import { draftPromptTranslations, promptLanguageDetector } from "@/server/prompt-language";

export const translatePromptsFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			brandId: z.string().min(1),
			market: z.object({ country: countrySchema, language: languageSchema }),
			texts: z.array(z.string().trim().min(1).max(2000)).min(1).max(MAX_PROMPTS),
			languages: z.array(languageSchema.nullable()).max(MAX_PROMPTS).optional(),
		}),
	)
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);

		return draftPromptTranslations(data.brandId, data.market, data.texts, data.languages);
	});

export const detectPromptLanguageFn = createServerFn({ method: "POST" })
	.validator(z.object({ brandId: z.string().min(1), text: z.string().trim().min(1).max(2000) }))
	.handler(async ({ data }) => {
		await requireBrandSession(data.brandId);
		return (await promptLanguageDetector(data.brandId))(data.text);
	});
