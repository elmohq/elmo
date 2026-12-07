/**
 * Translates prompts into a market's language once and remembers what the model
 * returned, so asking again for the same text is free. A translation is only a
 * draft: it becomes an ordinary prompt the user edits and saves.
 */
import { createHash } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { describeLanguageForMarket, type Market, marketId } from "@workspace/config/markets";
import { and, eq, gt, inArray, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { PoolClient } from "pg";
import { z } from "zod";
import { db, pool } from "../db/db";
import { promptTranslations } from "../db/schema";
import { resolveResearchProvider } from "../onboarding/llm";

/** Models translate a long numbered list less reliably, and one bad batch loses less. */
const BATCH_SIZE = 25;

/** New translations a brand may request in a day, far above any real edit session. */
export const DAILY_TRANSLATION_LIMIT = 500;

export class TranslationLimitError extends Error {
	constructor() {
		super(`This brand has reached today's limit of ${DAILY_TRANSLATION_LIMIT} new translations. Try again tomorrow.`);
		this.name = "TranslationLimitError";
	}
}

export class TranslationBusyError extends Error {
	constructor() {
		super("Other translations for this brand are still running. Try again in a moment.");
		this.name = "TranslationBusyError";
	}
}

export interface TranslatePromptsInput {
	brandId: string;
	/** Names the translator must leave as written. */
	keepAsWritten: string[];
	texts: string[];
	market: Market;
}

export interface TranslatedPrompt {
	source: string;
	translation: string;
}

const translationsSchema = z.object({
	translations: z
		.array(z.string())
		.describe("One translation per numbered prompt, in the same order, with no numbering."),
});

/** Whitespace-insensitive, so a prompt re-pasted from a wrapped document finds its translation. */
function sourceHash(text: string): string {
	return createHash("sha256").update(text.trim().replace(/\s+/g, " ")).digest("hex");
}

function buildTranslationPrompt(texts: string[], market: Market, keepAsWritten: string[]): string {
	const names = keepAsWritten.filter(Boolean);
	const keep =
		names.length > 0 ? `\nLeave these names exactly as written, whatever the language: ${names.join(", ")}.` : "";
	return `Translate each prompt below into ${describeLanguageForMarket(market)}.

Each one is a question a person types into an AI assistant such as ChatGPT. Phrase it the way a native speaker would naturally ask it rather than word for word, and keep its meaning, length, and tone. Do not answer the question, and do not add or drop details.${keep}

${texts.map((text, index) => `${index + 1}. ${text}`).join("\n")}`;
}

async function translateBatch(texts: string[], market: Market, keepAsWritten: string[]) {
	const provider = resolveResearchProvider();
	// The stub answers every call with one canned object, which can't hold a translation per input.
	if (provider.id === "stub") {
		return { translations: texts.map((text) => `${text} (${marketId(market)})`), model: "stub" };
	}
	if (!provider.runStructuredResearch) {
		throw new Error(`Provider "${provider.id}" does not implement structured research`);
	}
	const result = await provider.runStructuredResearch({
		prompt: buildTranslationPrompt(texts, market, keepAsWritten),
		schema: translationsSchema,
		webSearch: false,
	});
	const translations = result.object.translations.map((translation) => translation.trim());
	if (translations.length !== texts.length || translations.some((translation) => !translation)) {
		throw new Error(`The model returned ${translations.length} translations for ${texts.length} prompts.`);
	}
	return { translations, model: result.modelVersion ?? provider.id };
}

type Queries = Pick<typeof db, "select" | "insert">;

async function newTranslationsToday(conn: Queries, brandId: string): Promise<number> {
	const [row] = await conn
		.select({ value: sql<number>`count(*)::int` })
		.from(promptTranslations)
		.where(
			and(eq(promptTranslations.brandId, brandId), gt(promptTranslations.createdAt, sql`now() - interval '24 hours'`)),
		);
	return row?.value ?? 0;
}

async function storedTranslations(
	conn: Queries,
	brandId: string,
	market: string,
	hashes: string[],
): Promise<Map<string, string>> {
	const stored = await conn
		.select({ sourceHash: promptTranslations.sourceHash, translation: promptTranslations.translation })
		.from(promptTranslations)
		.where(
			and(
				eq(promptTranslations.brandId, brandId),
				eq(promptTranslations.market, market),
				inArray(promptTranslations.sourceHash, [...new Set(hashes)]),
			),
		);
	return new Map(stored.map((row) => [row.sourceHash, row.translation]));
}

/** Connections this process may hold for translations at once, each for as long as its model calls take. */
const MAX_HELD_CONNECTIONS = 2;
const LOCK_RETRY_MS = 250;
const LOCK_WAIT_MS = 30_000;
const LOCK_NAMESPACE = "elmo-prompt-translations";

let heldConnections = 0;

async function lockedClient(brandId: string): Promise<PoolClient | null> {
	const client = await pool.connect();
	try {
		const { rows } = await client.query<{ locked: boolean }>(
			"select pg_try_advisory_lock(hashtext($1), hashtext($2)) as locked",
			[LOCK_NAMESPACE, brandId],
		);
		if (rows[0]?.locked) return client;
	} catch (error) {
		client.release(true);
		throw error;
	}
	client.release();
	return null;
}

async function unlock(client: PoolClient, brandId: string): Promise<void> {
	try {
		await client.query("select pg_advisory_unlock(hashtext($1), hashtext($2))", [LOCK_NAMESPACE, brandId]);
		client.release();
	} catch {
		// Closing the connection ends the session, which is what releases the lock.
		client.release(true);
	}
}

async function holdBrandLock<T>(brandId: string, work: (conn: Queries) => Promise<T>): Promise<{ result: T } | null> {
	if (heldConnections >= MAX_HELD_CONNECTIONS) return null;
	heldConnections++;
	try {
		const client = await lockedClient(brandId);
		if (!client) return null;
		try {
			return { result: await work(drizzle({ client })) };
		} finally {
			await unlock(client, brandId);
		}
	} finally {
		heldConnections--;
	}
}

/**
 * One brand's translations run one request at a time. Otherwise parallel
 * requests would each see the same allowance left and each pay to translate
 * the same text.
 *
 * The lock is a session lock on one connection that `work` also queries
 * through, and a request that can't take it waits without a connection.
 * Queued requests therefore can't use up the pool the holder needs to finish.
 * Nothing runs in a transaction, so a later batch failing keeps what was
 * already paid for.
 */
async function withBrandTranslationLock<T>(brandId: string, work: (conn: Queries) => Promise<T>): Promise<T> {
	const deadline = Date.now() + LOCK_WAIT_MS;
	for (;;) {
		const held = await holdBrandLock(brandId, work);
		if (held) return held.result;
		if (Date.now() >= deadline) throw new TranslationBusyError();
		await sleep(LOCK_RETRY_MS);
	}
}

export async function translatePrompts(input: TranslatePromptsInput): Promise<TranslatedPrompt[]> {
	const market = marketId(input.market);
	const sources = input.texts.map((text) => text.trim());
	const hashes = sources.map(sourceHash);
	if (sources.length === 0) return [];

	const answer = (known: Map<string, string>) =>
		sources.map((source, index) => ({ source, translation: known.get(hashes[index]) ?? source }));

	const cached = await storedTranslations(db, input.brandId, market, hashes);
	if (hashes.every((hash) => cached.has(hash))) return answer(cached);

	return withBrandTranslationLock(input.brandId, async (conn) => {
		// Read again under the lock: a request that was ahead of this one may have just stored some of these.
		const known = await storedTranslations(conn, input.brandId, market, hashes);
		const missing = [...new Map(sources.map((text, index) => [hashes[index], text])).entries()].filter(
			([hash]) => !known.has(hash),
		);
		if (
			missing.length > 0 &&
			(await newTranslationsToday(conn, input.brandId)) + missing.length > DAILY_TRANSLATION_LIMIT
		) {
			throw new TranslationLimitError();
		}

		for (let start = 0; start < missing.length; start += BATCH_SIZE) {
			const batch = missing.slice(start, start + BATCH_SIZE);
			const { translations, model } = await translateBatch(
				batch.map(([, text]) => text),
				input.market,
				input.keepAsWritten,
			);
			await conn
				.insert(promptTranslations)
				.values(
					batch.map(([hash], index) => ({
						brandId: input.brandId,
						market,
						sourceHash: hash,
						translation: translations[index],
						model,
					})),
				)
				.onConflictDoNothing();
			batch.forEach(([hash], index) => {
				known.set(hash, translations[index]);
			});
		}

		return answer(known);
	});
}
