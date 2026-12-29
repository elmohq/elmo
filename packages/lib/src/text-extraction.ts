/** Providers extract with these at write time; bump to replay a parsing fix over stored `raw_output`. */
export const EXTRACTOR_VERSION = 1;

/** Payload shapes vary by provider and revision, so a read probes known locations in order. */
function firstText(emptyMessage: string, probes: Array<() => string | null>): string {
	try {
		for (const probe of probes) {
			const text = probe();
			if (text !== null) return text;
		}
		return emptyMessage;
	} catch (error) {
		console.error("Error extracting text content:", error);
		return "Error extracting text content.";
	}
}

/** Non-empty string, or null so the caller falls through to its next probe. */
function textOrNull(value: unknown): string | null {
	return typeof value === "string" && value.trim() ? value : null;
}

function joinText(chunks: unknown[]): string | null {
	return textOrNull(chunks.filter((chunk) => typeof chunk === "string" && chunk).join("\n"));
}

/** OpenAI-shaped `output`: message items whose content holds output_text chunks. */
function openAiOutputText(output: unknown): string | null {
	return joinText(
		pluck(byType(asArray(output), "message"), "content")
			.filter((c: any) => c?.type === "output_text")
			.map((c: any) => c?.text),
	);
}

export function extractTextFromOpenAI(rawOutput: any): string {
	return firstText("No text content found in OpenAI output.", [
		() => openAiOutputText(rawOutput?.output),
		() => textOrNull(rawOutput?.choices?.[0]?.message?.content),
		() => textOrNull(rawOutput?.text),
	]);
}

export function extractTextFromAnthropic(rawOutput: any): string {
	return firstText("No text content found in Anthropic output.", [
		() => joinText(byType(asArray(rawOutput?.content), "text").map((block: any) => block?.text)),
	]);
}

export function extractTextFromGoogle(rawOutput: any): string {
	return extractTextFromDataforseo(rawOutput);
}

/** The `dataforseo` provider routes to three DataForSEO products, so its rows carry three shapes. */
function isDataforseoScraperResult(result: any): boolean {
	return typeof result?.markdown === "string" || Array.isArray(result?.sources);
}

function isDataforseoLlmResponsesResult(items: any[]): boolean {
	return items.some((item: any) => Array.isArray(item?.sections));
}

export function extractTextFromDataforseo(rawOutput: any): string {
	try {
		const result = rawOutput?.tasks?.[0]?.result?.[0];
		if (result) {
			if (isDataforseoScraperResult(result)) {
				return extractTextFromDataforseoScraper(rawOutput);
			}
			const items = result.items || [];
			if (isDataforseoLlmResponsesResult(items)) {
				return extractTextFromDataforseoLlm(rawOutput);
			}
			const aiOverviewItems = items.filter((item: any) => item.type === "ai_overview");
			if (aiOverviewItems.length > 0 && aiOverviewItems[0].markdown) {
				return aiOverviewItems[0].markdown;
			}
		}
		return "No AI overview content found.";
	} catch (error) {
		console.error("Error extracting text from DataForSEO output:", error);
		return "Error extracting text content.";
	}
}

/** LLM Responses API: tasks[].result[].items[].sections[].{type:"text", text}; reasoning items are skipped. */
export function extractTextFromDataforseoLlm(rawOutput: any): string {
	try {
		const result = rawOutput?.tasks?.[0]?.result?.[0];
		if (!result) return "No text content found in DataForSEO LLM output.";
		const texts: string[] = [];
		for (const item of result.items ?? []) {
			if (item?.type === "reasoning") continue;
			for (const section of item?.sections ?? []) {
				if (typeof section?.text === "string" && section.text.trim()) {
					texts.push(section.text.trim());
				}
			}
		}
		if (texts.length) return texts.join("\n");
		return "No text content found in DataForSEO LLM output.";
	} catch (error) {
		console.error("Error extracting text from DataForSEO LLM output:", error);
		return "Error extracting text content.";
	}
}

/** LLM Scraper API: prefers the pre-rendered tasks[].result[].markdown over the same content split into items[]. */
export function extractTextFromDataforseoScraper(rawOutput: any): string {
	try {
		const result = rawOutput?.tasks?.[0]?.result?.[0];
		const markdown = result?.markdown;
		if (typeof markdown === "string" && markdown.trim()) return markdown;
		// Older or partial responses only have the per-item blocks. A blank line
		// keeps them apart: a single newline is a markdown soft break.
		const texts: string[] = [];
		for (const item of result?.items ?? []) {
			if (typeof item?.markdown === "string" && item.markdown.trim()) texts.push(item.markdown.trim());
		}
		if (texts.length) return texts.join("\n\n");
		return "No text content found in DataForSEO Scraper output.";
	} catch (error) {
		console.error("Error extracting text from DataForSEO Scraper output:", error);
		return "Error extracting text content.";
	}
}

/** ChatGPT's `search_results` are what the model was shown, not what it cited, so they are ignored. */
export function extractCitationsFromDataforseoScraper(rawOutput: any): Citation[] {
	return collectCitations((add) => {
		const result = rawOutput?.tasks?.[0]?.result?.[0];
		const sources = [...asArray(result?.sources), ...asArray(result?.items).flatMap((i: any) => asArray(i?.sources))];
		for (const source of sources) add(source?.url, source?.title);
	});
}

export function extractTextFromMistral(rawOutput: any): string {
	return firstText("No text content found in Mistral output.", [
		// Conversations API (web search enabled): outputs[].content[].text chunks.
		() => joinText(byType(pluck(asArray(rawOutput?.outputs), "content"), "text").map((chunk: any) => chunk?.text)),
		// Chat Completions API (no web search): OpenAI-shaped.
		() => textOrNull(rawOutput?.choices?.[0]?.message?.content),
	]);
}

/** Gemini generateContent: the first candidate's text parts, minus any thought summaries. */
export function extractTextFromGemini(rawOutput: any): string {
	return firstText("No text content found in Gemini output.", [
		() =>
			textOrNull(
				asArray(rawOutput?.candidates?.[0]?.content?.parts)
					.filter((part: any) => !part?.thought && typeof part?.text === "string")
					.map((part: any) => part.text)
					.join(""),
			),
	]);
}

export function isOpenRouterWebSearch(type: unknown): boolean {
	return type === "web_search_call" || type === "openrouter:web_search";
}

function openRouterAnswerMessages(rawOutput: any): any[] {
	const output = asArray(rawOutput?.output);
	const messages = byType(output, "message").filter(
		(item) => item.phase !== "commentary" && item.status !== "in_progress",
	);
	if (rawOutput?.incomplete_details?.reason === "content_filter") return messages;
	const final = messages.filter((item) => item.phase === "final_answer");
	if (final.length) return final;

	// Tool records can follow the answer. If the response was cut off, only an
	// unfinished message distinguishes a partial answer from a search preamble.
	const unphased: any[] = [];
	let trailingSearch = false;
	for (let i = output.length - 1; i >= 0; i--) {
		const item = output[i];
		if (isOpenRouterWebSearch(item?.type)) {
			if (unphased.length) break;
			trailingSearch = true;
		}
		if (item?.type === "message" && !item.phase && item.status !== "in_progress") unphased.push(item);
	}
	if (trailingSearch && rawOutput.status === "incomplete" && unphased[0]?.status !== "incomplete") return [];
	return unphased.reverse();
}

function openRouterAnswer(rawOutput: any): string | null {
	const messages = openRouterAnswerMessages(rawOutput);
	const refusals = byType(pluck(messages, "content"), "refusal");
	if (refusals.length || rawOutput?.incomplete_details?.reason === "content_filter") {
		return joinText(refusals.map((part) => part.refusal));
	}
	return joinText(
		messages.map((message) =>
			byType(asArray(message.content), "output_text")
				.map((part) => (typeof part.text === "string" ? part.text : ""))
				.join(""),
		),
	);
}

export function extractTextFromOpenRouter(rawOutput: any): string {
	return firstText("No text content found in OpenRouter output.", [
		() => textOrNull(rawOutput?.choices?.[0]?.message?.content),
		() => openRouterAnswer(rawOutput),
	]);
}

export function extractTextFromZai(rawOutput: any): string {
	return firstText("No text content found in Z.ai output.", [
		() => textOrNull(rawOutput?.choices?.[0]?.message?.content),
	]);
}

export function extractTextFromOlostep(rawOutput: any): string {
	return firstText("No text content found in Olostep output.", [
		() => {
			const jsonStr = rawOutput?.json_content ?? rawOutput?.result?.json_content;
			const parsed = typeof jsonStr === "string" ? JSON.parse(jsonStr) : rawOutput;
			return (
				textOrNull(parsed?.result?.markdown_content) ??
				textOrNull(parsed?.answer_markdown) ??
				textOrNull(parsed?.result?.text_content) ??
				textOrNull(parsed?.answer)
			);
		},
	]);
}

// BrightData's SERP `ai_overview.texts` is a tree: paragraph blocks carry a
// `snippet`, list blocks nest their items under `list` (which can themselves
// nest), so walk it depth-first and collect snippets in reading order.
function collectAioSnippets(node: any, out: string[], depth = 0): void {
	if (node == null || depth > 8) return;
	if (typeof node === "string") {
		if (node.trim()) out.push(node.trim());
		return;
	}
	if (Array.isArray(node)) {
		for (const child of node) collectAioSnippets(child, out, depth + 1);
		return;
	}
	if (typeof node !== "object") return;
	const snippet = textOrNull(node.snippet) ?? textOrNull(node.text);
	if (snippet) out.push(snippet.trim());
	for (const key of ["list", "texts", "items", "blocks", "paragraphs"]) {
		collectAioSnippets(asArray(node[key]), out, depth + 1);
	}
}

// Google AI Overview arrives through BrightData's SERP API (brd_json), where the
// overview sits under `ai_overview` rather than the chatbot answer fields.
function extractBrightdataAiOverviewText(record: any): string | null {
	const aio = record?.ai_overview;
	if (!aio || typeof aio !== "object") return null;
	for (const key of ["markdown", "text", "aio_text", "content", "answer"]) {
		if (typeof aio[key] === "string" && aio[key].trim()) return aio[key].trim();
	}
	for (const listKey of ["texts", "items", "text_blocks", "blocks", "paragraphs"]) {
		if (!Array.isArray(aio[listKey])) continue;
		const snippets: string[] = [];
		collectAioSnippets(aio[listKey], snippets);
		// A blank line between snippets: a single newline is a markdown soft break.
		if (snippets.length) return snippets.join("\n\n");
	}
	return null;
}

export function extractTextFromBrightdata(rawOutput: any): string {
	try {
		const record = Array.isArray(rawOutput) ? rawOutput[0] : rawOutput;
		if (!record) return "No content in BrightData output.";
		const aiOverview = extractBrightdataAiOverviewText(record);
		if (aiOverview) return aiOverview;
		for (const key of [
			"answer_text_markdown",
			"answer_text",
			"answer",
			"response_raw",
			"response",
			"text",
			"content",
		]) {
			if (typeof record[key] === "string" && record[key].trim()) return record[key].trim();
		}
		return "No text content found in BrightData output.";
	} catch {
		return "Error extracting text content.";
	}
}

// The wrapping has shifted across Oxylabs revisions, so probe both the
// nested-results and top-level shapes.
function oxylabsAiOverviews(content: any): any[] {
	const aio = content?.results?.ai_overviews ?? content?.ai_overviews;
	return Array.isArray(aio) ? aio : [];
}

function extractOxylabsAiOverviewText(content: any): string | null {
	const parts: string[] = [];
	const push = (v: any) => {
		if (typeof v === "string" && v.trim()) parts.push(v.trim());
	};
	for (const overview of oxylabsAiOverviews(content)) {
		for (const answer of overview?.answer_text ?? []) {
			if (typeof answer === "string") push(answer);
			for (const fragment of answer?.fragments ?? []) push(fragment?.text);
		}
		if (parts.length === 0) push(overview?.text ?? overview?.markdown);
	}
	return parts.length > 0 ? parts.join("\n\n") : null;
}

export function extractTextFromOxylabs(rawOutput: any): string {
	try {
		const content = rawOutput?.results?.[0]?.content;
		if (!content) return "No content in Oxylabs output.";
		const aiOverview = extractOxylabsAiOverviewText(content);
		if (aiOverview) return aiOverview;
		for (const key of [
			"markdown_text", // ChatGPT parsed
			"answer_results_md", // Perplexity parsed
			"response_text", // ChatGPT / Google AI Mode fallback
			"answer_text",
			"answer",
		]) {
			if (typeof content[key] === "string" && content[key].trim()) return content[key].trim();
		}
		return "No text content found in Oxylabs output.";
	} catch {
		return "Error extracting text content.";
	}
}

/**
 * The answer object inside a Cloro task `response`, or null when there isn't
 * one. Chatbot tasks (ChatGPT, Perplexity, Copilot, Gemini) and Google AI Mode
 * put the answer at the top level; the Google AI Overview task nests it under
 * `aioverview`, which is null when Google showed no overview.
 */
export function cloroAnswer(rawOutput: any): Record<string, any> | null {
	const answer =
		rawOutput && typeof rawOutput === "object" && "aioverview" in rawOutput ? rawOutput.aioverview : rawOutput;
	return answer && typeof answer === "object" ? answer : null;
}

export function extractTextFromCloro(rawOutput: any): string {
	try {
		const answer = cloroAnswer(rawOutput);
		if (!answer) return "No content in Cloro output.";
		// `markdown` keeps the inline citations `text` flattens away; some stored runs only have `text`.
		for (const key of ["markdown", "text"]) {
			if (typeof answer[key] === "string" && answer[key].trim()) return answer[key].trim();
		}
		return "No text content found in Cloro output.";
	} catch {
		return "Error extracting text content.";
	}
}

export function searchapiAnswer(rawOutput: any): Record<string, any> | null {
	if (!rawOutput || typeof rawOutput !== "object") return null;
	const answer = "ai_overview" in rawOutput ? rawOutput.ai_overview : rawOutput;
	return answer && typeof answer === "object" ? answer : null;
}

function collectSearchapiBlocks(node: any, out: string[], depth = 0): void {
	if (depth > 8) return;
	for (const block of asArray(node)) {
		const answer = textOrNull(block?.answer) ?? textOrNull(block?.code);
		if (answer) out.push(answer.trim());
		collectSearchapiBlocks(block?.items, out, depth + 1);
	}
}

/** Providers gate a run on this, so "is there an answer?" can't drift from what the extractor reads. */
export function searchapiText(rawOutput: any): string | null {
	const answer = searchapiAnswer(rawOutput);
	if (!answer) return null;
	const markdown = textOrNull(answer.markdown);
	if (markdown) return markdown.trim();
	const blocks: string[] = [];
	collectSearchapiBlocks(answer.text_blocks, blocks);
	return blocks.length > 0 ? blocks.join("\n\n") : null;
}

export function extractTextFromSearchapi(rawOutput: any): string {
	return firstText("No text content found in SearchApi output.", [() => searchapiText(rawOutput)]);
}

export function extractTextContent(rawOutput: any, providerOrEngine: string): string {
	return (extractor(providerOrEngine)?.text ?? tryGenericExtraction)(rawOutput);
}

function tryGenericExtraction(rawOutput: any): string {
	if (!rawOutput) return "No content.";
	if (typeof rawOutput === "string") return rawOutput;
	if (rawOutput?.choices?.[0]?.message?.content) return rawOutput.choices[0].message.content;
	if (rawOutput?.answer_markdown) return rawOutput.answer_markdown;
	if (rawOutput?.answer_text) return rawOutput.answer_text;
	if (rawOutput?.content?.[0]?.text) return rawOutput.content[0].text;
	return "Unknown provider format - cannot extract text content.";
}

/** Stored as a run's text, a placeholder would be treated as the answer by every later layer. */
const EXTRACTION_FAILURE_SENTINELS: ReadonlySet<string> = new Set([
	"Error extracting text content.",
	"No AI overview content found.",
	"No content.",
	"No content in BrightData output.",
	"No content in Cloro output.",
	"No content in Oxylabs output.",
	"No text content found in Anthropic output.",
	"No text content found in BrightData output.",
	"No text content found in Cloro output.",
	"No text content found in DataForSEO LLM output.",
	"No text content found in DataForSEO Scraper output.",
	"No text content found in Gemini output.",
	"No text content found in Mistral output.",
	"No text content found in Olostep output.",
	"No text content found in OpenAI output.",
	"No text content found in OpenRouter output.",
	"No text content found in Oxylabs output.",
	"No text content found in SearchApi output.",
	"No text content found in Z.ai output.",
	"Unknown provider format - cannot extract text content.",
]);

/** An answer worth storing, or null for a blank answer or an extraction placeholder. */
export function storableText(text: unknown): string | null {
	if (typeof text !== "string") return null;
	const storable = text.replaceAll("\u0000", "");
	if (!storable.trim() || EXTRACTION_FAILURE_SENTINELS.has(storable)) return null;
	return storable;
}

export function tryExtractTextContent(rawOutput: unknown, providerOrEngine: string): string | null {
	// The Responses reader returns null for missing text, so a literal model
	// answer like "No content." can't be confused with a display placeholder.
	if (providerOrEngine === "openrouter" && rawOutput && typeof rawOutput === "object" && "output" in rawOutput) {
		return textOrNull(openRouterAnswer(rawOutput)?.replaceAll("\u0000", ""));
	}
	return storableText(extractTextContent(rawOutput, providerOrEngine));
}

export type Citation = {
	url: string;
	title?: string;
	domain: string;
	citationIndex: number;
};

export const CITATION_TITLE_MAX_LENGTH = 256;

export function normalizeCitationTitle(title: unknown): string | undefined {
	if (typeof title !== "string") return undefined;
	const chars = Array.from(title.replaceAll("\u0000", ""));
	return chars.length > 0 ? chars.slice(0, CITATION_TITLE_MAX_LENGTH).join("") : undefined;
}

function parseCitationUrl(url: string, title: string | undefined, idx: number): Citation | null {
	try {
		const parsed = new URL(url);
		return {
			url,
			title: normalizeCitationTitle(title),
			domain: parsed.hostname.replace(/^www\./, ""),
			citationIndex: idx,
		};
	} catch {
		return null;
	}
}

type AddCitation = (url: unknown, title?: unknown) => void;

/** Read a payload field that should hold a list but may be missing or malformed. */
function asArray(value: unknown): any[] {
	return Array.isArray(value) ? value : [];
}

function pluck(nodes: any[], ...fields: string[]): any[] {
	return nodes.flatMap((node) => fields.flatMap((field) => asArray(node?.[field])));
}

function byType(nodes: any[], type: string): any[] {
	return nodes.filter((node) => node?.type === type);
}

/** Source lists mix bare URL strings with objects that name the URL differently. */
function sourceUrl(item: any, ...fields: string[]): unknown {
	if (typeof item === "string") return item;
	return fields.map((field) => item?.[field]).find((value) => typeof value === "string");
}

/** A payload malformed enough to throw yields no citations rather than failing its run. */
function collectCitations(traverse: (add: AddCitation) => void): Citation[] {
	const citations: Citation[] = [];
	const seen = new Set<string>();
	const add: AddCitation = (url, title) => {
		if (typeof url !== "string" || !url.startsWith("http") || seen.has(url)) return;
		seen.add(url);
		const citation = parseCitationUrl(url, typeof title === "string" ? title : undefined, citations.length);
		if (citation) citations.push(citation);
	};
	try {
		traverse(add);
	} catch {
		return [];
	}
	return citations;
}

export function extractCitationsFromOpenAI(rawOutput: any): Citation[] {
	return collectCitations((add) => {
		const messages = asArray(rawOutput?.output).filter((message: any) => message?.type === "message");
		const texts = pluck(messages, "content").filter((content: any) => content?.type === "output_text");
		for (const annotation of pluck(texts, "annotations")) {
			if (annotation?.type === "url_citation") add(annotation.url, annotation.title);
		}
	});
}

export function extractCitationsFromGoogle(rawOutput: any): Citation[] {
	return extractCitationsFromDataforseo(rawOutput);
}

export function extractCitationsFromDataforseo(rawOutput: any): Citation[] {
	const result = rawOutput?.tasks?.[0]?.result?.[0];
	if (isDataforseoScraperResult(result)) return extractCitationsFromDataforseoScraper(rawOutput);
	const items = asArray(result?.items);
	if (isDataforseoLlmResponsesResult(items)) return extractCitationsFromDataforseoLlm(rawOutput);
	return collectCitations((add) => {
		for (const reference of pluck(byType(items, "ai_overview"), "references")) add(reference?.url, reference?.title);
	});
}

/** `annotations` is null when web search was off, and may be empty when it cited nothing. */
export function extractCitationsFromDataforseoLlm(rawOutput: any): Citation[] {
	return collectCitations((add) => {
		const items = asArray(rawOutput?.tasks?.[0]?.result?.[0]?.items);
		for (const annotation of pluck(pluck(items, "sections"), "annotations")) add(annotation?.url, annotation?.title);
	});
}

export function extractCitationsFromMistral(rawOutput: any): Citation[] {
	return collectCitations((add) => {
		for (const chunk of pluck(asArray(rawOutput?.outputs), "content")) {
			if (chunk?.type === "tool_reference") add(chunk.url, chunk.title);
		}
	});
}

/** Google Search grounding lists every source it drew on as a web chunk. */
export function extractCitationsFromGemini(rawOutput: any): Citation[] {
	return collectCitations((add) => {
		for (const chunk of asArray(rawOutput?.candidates?.[0]?.groundingMetadata?.groundingChunks)) {
			add(chunk?.web?.uri, chunk?.web?.title);
		}
	});
}

export function openRouterSources(rawOutput: unknown): { url: string; title?: string; uncited?: boolean }[] {
	const parts = byType(pluck(openRouterAnswerMessages(rawOutput), "content"), "output_text");
	return byType(pluck(parts, "annotations"), "url_citation");
}

export function extractCitationsFromOpenRouter(rawOutput: any): Citation[] {
	return collectCitations((add) => {
		for (const annotation of asArray(rawOutput?.choices?.[0]?.message?.annotations)) {
			if (annotation?.type !== "url_citation") continue;
			const cite = annotation.url_citation ?? annotation;
			add(cite?.url, cite?.title);
		}
		if (rawOutput?.incomplete_details?.reason === "content_filter") return;
		for (const source of openRouterSources(rawOutput)) {
			if (!source.uncited) add(source.url, source.title);
		}
	});
}

function mentionsRefer(text: string, refer: unknown): boolean {
	if (typeof refer !== "string" || !refer) return false;
	return new RegExp(`\\b${refer.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(text);
}

/**
 * Z.ai returns every page its web_search tool fed the model as a top-level
 * `web_search` array. When the answer marks sources inline by their `refer` id
 * (`ref_1`), only those count as cited; otherwise the whole grounding set does.
 */
export function extractCitationsFromZai(rawOutput: any): Citation[] {
	return collectCitations((add) => {
		const results = asArray(rawOutput?.web_search);
		const text = rawOutput?.choices?.[0]?.message?.content;
		const referenced =
			typeof text === "string" ? results.filter((result: any) => mentionsRefer(text, result?.refer)) : [];
		for (const result of referenced.length > 0 ? referenced : results) add(result?.link, result?.title);
	});
}

export function extractCitationsFromOlostep(rawOutput: any): Citation[] {
	return collectCitations((add) => {
		const jsonStr = rawOutput?.json_content ?? rawOutput?.result?.json_content;
		const parsed = typeof jsonStr === "string" ? JSON.parse(jsonStr) : rawOutput;
		const sources = parsed?.sources ?? parsed?.result?.links_on_page ?? parsed?.inline_references;
		for (const source of asArray(sources)) {
			if (typeof source === "string") add(source);
			else add(source?.url, source?.title ?? source?.label);
		}
	});
}

export function extractCitationsFromAnthropic(rawOutput: any): Citation[] {
	return collectCitations((add) => {
		const blocks = asArray(rawOutput?.content);
		for (const cit of pluck(byType(blocks, "text"), "citations")) {
			if (cit?.type === "web_search_result_location") add(cit.url, cit.title);
		}
		for (const result of pluck(byType(blocks, "web_search_tool_result"), "content")) {
			if (result?.type === "web_search_result") add(result.url, result.title);
		}
	});
}

// BrightData suffixes AI Overview titles with ". Opens in new tab." Cut with
// indexOf rather than a backtracking regex over an uncontrolled title.
function stripAioTitleNoise(title: string): string {
	const marker = title.toLowerCase().indexOf("opens in new tab");
	if (marker === -1) return title.trim();
	return title
		.slice(0, marker)
		.replace(/[.\s]+$/, "")
		.trim();
}

export function extractCitationsFromBrightdata(rawOutput: any): Citation[] {
	return collectCitations((add) => {
		const record = Array.isArray(rawOutput) ? rawOutput[0] : rawOutput;
		// SERP API (Google AI Overview).
		for (const item of pluck([record?.ai_overview], "references", "source_links", "sources", "links")) {
			const title = typeof item?.title === "string" ? stripAioTitleNoise(item.title) : item?.name;
			add(sourceUrl(item, "href", "url", "link"), title);
		}
		// Chatbot dataset citation fields.
		for (const item of pluck([record], "citations", "links_attached", "sources")) {
			add(sourceUrl(item, "url"), item?.title);
		}
	});
}

export function extractCitationsFromOxylabs(rawOutput: any): Citation[] {
	return collectCitations((add) => {
		const content = rawOutput?.results?.[0]?.content;
		// Common citation fields across Oxylabs parsed AI sources.
		// - ChatGPT: top-level `citations` with `{ url, title }`
		// - Google AI Mode: top-level `citations` with `{ text, urls: [...] }`
		// - Perplexity: nested under `additional_results.sources_results`
		const sources = pluck([content], "citations", "external_links", "links", "sources").concat(
			pluck([content?.additional_results], "sources_results"),
		);
		for (const item of sources) {
			const title = item?.title ?? item?.name;
			// Google AI Mode groups one or more source URLs under each citation.
			for (const url of asArray(item?.urls)) add(url, title);
			if (!Array.isArray(item?.urls)) add(sourceUrl(item, "url", "link"), title);
		}

		// Google AI Overview references hang off each answer fragment, with any
		// extra sources listed in the overview's source panel.
		const overviews = oxylabsAiOverviews(content);
		for (const ref of pluck(pluck(pluck(overviews, "answer_text"), "fragments"), "references")) {
			add(ref?.url, ref?.source);
		}
		for (const item of overviews.flatMap((o: any) => asArray(o?.source_panel?.items))) {
			add(sourceUrl(item, "url", "link"), item?.title ?? item?.source);
		}
	});
}

export function extractCitationsFromCloro(rawOutput: any): Citation[] {
	return collectCitations((add) => {
		// AI Overview's `relatedLinks` are links Google offers alongside the answer,
		// not sources it drew on. Google Shopping links in these fields stay: the
		// citations page builds its Shopping module from them.
		for (const item of pluck([cloroAnswer(rawOutput)], "sources", "citationPills")) {
			add(sourceUrl(item, "url", "link"), item?.label ?? item?.title);
		}
	});
}

export function extractCitationsFromSearchapi(rawOutput: any): Citation[] {
	return collectCitations((add) => {
		// ChatGPT's `web_results` is everything it retrieved, not what it cited.
		for (const ref of pluck([searchapiAnswer(rawOutput)], "reference_links")) {
			add(sourceUrl(ref, "link", "url"), ref?.title ?? ref?.source);
		}
	});
}

export function extractCitations(rawOutput: any, providerOrEngine: string): Citation[] {
	return extractor(providerOrEngine)?.citations(rawOutput) ?? [];
}

export function extractRun(
	rawOutput: unknown,
	providerOrEngine: string,
): { textContent: string | null; citations: Citation[] } {
	return {
		textContent: tryExtractTextContent(rawOutput, providerOrEngine),
		citations: extractCitations(rawOutput, providerOrEngine),
	};
}

interface Extractor {
	text: (rawOutput: any) => string;
	citations: (rawOutput: any) => Citation[];
}

const OPENAI: Extractor = { text: extractTextFromOpenAI, citations: extractCitationsFromOpenAI };
const ANTHROPIC: Extractor = { text: extractTextFromAnthropic, citations: extractCitationsFromAnthropic };
const DATAFORSEO: Extractor = { text: extractTextFromDataforseo, citations: extractCitationsFromDataforseo };

/** By provider (how the data was fetched), or by engine for runs that don't name one. */
const EXTRACTORS: Record<string, Extractor> = {
	"openai-api": OPENAI,
	openai: OPENAI,
	chatgpt: OPENAI,
	"anthropic-api": ANTHROPIC,
	anthropic: ANTHROPIC,
	claude: ANTHROPIC,
	"mistral-api": { text: extractTextFromMistral, citations: extractCitationsFromMistral },
	"gemini-api": { text: extractTextFromGemini, citations: extractCitationsFromGemini },
	"zai-api": { text: extractTextFromZai, citations: extractCitationsFromZai },
	dataforseo: DATAFORSEO,
	google: DATAFORSEO,
	"google-ai-mode": DATAFORSEO,
	"google-ai-overview": DATAFORSEO,
	openrouter: { text: extractTextFromOpenRouter, citations: extractCitationsFromOpenRouter },
	searchapi: { text: extractTextFromSearchapi, citations: extractCitationsFromSearchapi },
	olostep: { text: extractTextFromOlostep, citations: extractCitationsFromOlostep },
	brightdata: { text: extractTextFromBrightdata, citations: extractCitationsFromBrightdata },
	oxylabs: { text: extractTextFromOxylabs, citations: extractCitationsFromOxylabs },
	cloro: { text: extractTextFromCloro, citations: extractCitationsFromCloro },
};

/**
 * Which extractor reads a stored run: its provider's, or, when the provider names none (runs
 * recorded as `direct`, or before the provider column), its engine's.
 */
export function extractorFor(run: { provider: string | null; model: string }): string {
	return run.provider && extractor(run.provider) ? run.provider : run.model;
}

function extractor(key: string): Extractor | undefined {
	return Object.hasOwn(EXTRACTORS, key) ? EXTRACTORS[key] : undefined;
}
