import { sql } from "drizzle-orm";
import {
	type AnyPgColumn,
	bigint,
	boolean,
	check,
	date,
	doublePrecision,
	index,
	integer,
	json,
	jsonb,
	numeric,
	pgEnum,
	pgTable,
	primaryKey,
	smallint,
	text,
	timestamp,
	uniqueIndex,
	uuid,
} from "drizzle-orm/pg-core";
import type { RunMentionAssessments } from "../mentions";
import { organization } from "./schema-auth";

// Re-exported so `import * as schema` sees the auth tables. That file is
// generated: run `pnpm run generate:auth-schema` to refresh it.
export * from "./schema-auth";

export const reportStatusEnum = pgEnum("report_status", ["pending", "processing", "completed", "failed"]);

export const brands = pgTable(
	"brands",
	{
		id: text("id").primaryKey().notNull(),
		name: text("name").notNull(),
		slug: text("slug"),
		website: text("website").notNull(),
		additionalDomains: text("additional_domains").array().notNull().default([]),
		aliases: text("aliases").array().notNull().default([]),
		enabled: boolean("enabled").default(true).notNull(),
		onboarded: boolean("onboarded").default(false).notNull(),
		delayOverrideHours: integer("delay_override_hours"),
		enabledModels: text("enabled_models").array(),
		country: text("country").notNull().default("US"),
		language: text("language").notNull().default("en"),
		/**
		 * Analysis name -> the stamp this brand's run history was last reprocessed to.
		 * Null for brands that predate stamping until the worker adopts today's stamps.
		 */
		analysisVersions: jsonb("analysis_versions").$type<Record<string, string>>().default({}),
		// The tenancy scope. Brand and organization ids are independent, so billing
		// and entitlement joins must use this key.
		organizationId: text("organization_id")
			.references(() => organization.id)
			.notNull(),
		createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
		updatedAt: timestamp("updated_at", { withTimezone: true })
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull(),
	},
	(table) => ({
		organizationIdIdx: index("brands_organization_id_idx").on(table.organizationId),
		// Postgres treats nulls as distinct here, which is what lets every
		// un-slugged brand in an organization coexist. NULLS NOT DISTINCT would
		// allow only one.
		organizationSlugIdx: uniqueIndex("brands_organization_id_slug_idx").on(table.organizationId, table.slug),
	}),
).enableRLS();

export const prompts = pgTable(
	"prompts",
	{
		id: uuid("id").defaultRandom().primaryKey().notNull(),
		brandId: text("brand_id")
			.references(() => brands.id)
			.notNull(),
		value: text("value").notNull(),
		parentId: uuid("parent_id").references((): AnyPgColumn => prompts.id, { onDelete: "set null" }),
		country: text("country"),
		language: text("language"),
		enabled: boolean("enabled").default(true).notNull(),
		/** Tracked grounded, one org premium slot per entry. */
		premiumModels: text("premium_models").array().notNull().default([]),
		tags: text("tags").array().notNull().default([]),
		systemTags: text("system_tags").array().notNull().default([]),
		createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
		updatedAt: timestamp("updated_at", { withTimezone: true })
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull(),
	},
	(table) => ({
		brandIdIdx: index("prompts_brand_id_idx").on(table.brandId),
		brandIdEnabledIdx: index("prompts_brand_id_enabled_idx").on(table.brandId, table.enabled),
		parentIdIdx: index("prompts_parent_id_idx").on(table.parentId),
	}),
).enableRLS();

export const competitors = pgTable(
	"competitors",
	{
		id: uuid("id").defaultRandom().primaryKey().notNull(),
		brandId: text("brand_id")
			.references(() => brands.id)
			.notNull(),
		name: text("name").notNull(),
		domains: text("domains").array().notNull().default([]),
		aliases: text("aliases").array().notNull().default([]),
		createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
		updatedAt: timestamp("updated_at", { withTimezone: true })
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull(),
	},
	(table) => [index("competitors_brand_id_idx").on(table.brandId)],
).enableRLS();

/**
 * Append-only: what was asked and what the provider returned, never rewritten (a
 * trigger rejects updates). Everything derived from it lives in `run_extractions`,
 * `run_mentions` and `citations`, which can be thrown away and re-derived.
 */
export const promptRuns = pgTable(
	"prompt_runs",
	{
		id: uuid("id").defaultRandom().primaryKey().notNull(),
		promptId: uuid("prompt_id")
			.references(() => prompts.id)
			.notNull(),
		brandId: text("brand_id")
			.references(() => brands.id)
			.notNull(),
		model: text("model").notNull(),
		provider: text("provider"),
		version: text("version").notNull(),
		webSearchEnabled: boolean("web_search_enabled").notNull(),
		/**
		 * The prompt's country as the provider was told it: null where it wasn't,
		 * so a run never claims a country it wasn't asked from.
		 */
		country: text("country"),
		rawOutput: json("raw_output").notNull(),
		/**
		 * The searches the provider reported running. Kept with the raw response
		 * because nothing can re-derive it from `raw_output` yet.
		 */
		webQueries: text("web_queries").array().notNull().default([]),
		createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
	},
	(table) => ({
		promptIdCreatedAtIdx: index("prompt_runs_prompt_id_created_at_idx").on(table.promptId, table.createdAt),
		createdAtIdx: index("prompt_runs_created_at_idx").on(table.createdAt),
	}),
).enableRLS();

/**
 * What a run's answer says, derived from `raw_output` and replaced wholesale when
 * the extractor changes (with the run's `citations`). One row per run.
 */
export const runExtractions = pgTable("run_extractions", {
	runId: uuid("run_id")
		.primaryKey()
		.references(() => promptRuns.id, { onDelete: "cascade" }),
	/** Null when the answer had no text, or the run predates stored text. */
	textContent: text("text_content"),
	/** The `extraction` stamp it was derived with; null for runs that predate stamping. */
	stamp: text("stamp"),
}).enableRLS();

/** Which tracked brands a run's answer mentions, under the brand config in `stamp`. One row per run. */
export const runMentions = pgTable("run_mentions", {
	runId: uuid("run_id")
		.primaryKey()
		.references(() => promptRuns.id, { onDelete: "cascade" }),
	brandMentioned: boolean("brand_mentioned").notNull(),
	competitorsMentioned: text("competitors_mentioned").array().notNull().default([]),
	/** The mention judge's assessments behind the columns above; null for mentions matched by name, before the judge. */
	assessments: jsonb("assessments").$type<RunMentionAssessments>(),
	/** The `mentions` stamp it was derived with; null for runs that predate stamping. */
	stamp: text("stamp"),
}).enableRLS();

export const citations = pgTable(
	"citations",
	{
		id: uuid("id").defaultRandom().primaryKey().notNull(),
		promptRunId: uuid("prompt_run_id")
			.references(() => promptRuns.id)
			.notNull(),
		promptId: uuid("prompt_id")
			.references(() => prompts.id)
			.notNull(),
		brandId: text("brand_id")
			.references(() => brands.id)
			.notNull(),
		model: text("model").notNull(),
		url: text("url").notNull(),
		domain: text("domain").notNull(),
		title: text("title"),
		citationIndex: smallint("citation_index").notNull(),
		createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
		/** The normalized page this URL is; null only until a backfill resolves citations stored before pages were. */
		pageId: bigint("page_id", { mode: "number" }).references((): AnyPgColumn => citedPages.id),
	},
	(table) => ({
		promptCreatedIdx: index("citations_prompt_id_created_at_idx").on(table.promptId, table.createdAt),
		// Replay, run detail and rollup rebuilds all reach a run's citations by its id.
		runIdx: index("citations_prompt_run_id_idx").on(table.promptRunId),
	}),
).enableRLS();

export const reports = pgTable(
	"reports",
	{
		id: uuid("id").defaultRandom().primaryKey().notNull(),
		brandName: text("brand_name").notNull(),
		// Other names the brand goes by; any of them counts as a brand mention.
		brandAliases: text("brand_aliases").array().notNull().default([]),
		brandWebsite: text("brand_website").notNull(),
		status: reportStatusEnum().notNull().default("pending"),
		progress: integer("progress").notNull().default(0),
		rawOutput: json("raw_output"),
		createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
		completedAt: timestamp("completed_at", { withTimezone: true }),
		updatedAt: timestamp("updated_at", { withTimezone: true })
			.defaultNow()
			.$onUpdate(() => new Date())
			.notNull(),
	},
	(table) => ({
		createdAtIdx: index("reports_created_at_idx").on(table.createdAt),
	}),
).enableRLS();

// Every generation is kept; the page reads the latest row and regenerates only
// when it's stale.
export const brandOpportunities = pgTable(
	"brand_opportunities",
	{
		id: uuid("id").defaultRandom().primaryKey().notNull(),
		brandId: text("brand_id")
			.references(() => brands.id)
			.notNull(),
		/** The full enriched opportunities report the page renders (OpportunitiesReport JSON). */
		report: json("report").notNull(),
		/** Model/provider that generated it, when known. */
		model: text("model"),
		createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
	},
	(table) => ({
		brandCreatedIdx: index("brand_opportunities_brand_id_created_at_idx").on(table.brandId, table.createdAt),
	}),
).enableRLS();

export const promptTranslations = pgTable(
	"prompt_translations",
	{
		brandId: text("brand_id")
			.notNull()
			.references(() => brands.id, { onDelete: "cascade" }),
		market: text("market").notNull(),
		sourceHash: text("source_hash").notNull(),
		translation: text("translation").notNull(),
		model: text("model"),
		createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
	},
	(table) => [primaryKey({ name: "prompt_translations_pk", columns: [table.brandId, table.market, table.sourceHash] })],
).enableRLS();

export type BrandOpportunity = typeof brandOpportunities.$inferSelect;
export type NewBrandOpportunity = typeof brandOpportunities.$inferInsert;

export type Brand = typeof brands.$inferSelect;
export type NewBrand = typeof brands.$inferInsert;

export type Prompt = typeof prompts.$inferSelect;
export type NewPrompt = typeof prompts.$inferInsert;

export type Competitor = typeof competitors.$inferSelect;
export type NewCompetitor = typeof competitors.$inferInsert;

export type PromptRun = typeof promptRuns.$inferSelect;
export type NewPromptRun = typeof promptRuns.$inferInsert;

export type BrandWithPrompts = Brand & {
	prompts: Prompt[];
	competitors: Competitor[];
};

export type CitationRecord = typeof citations.$inferSelect;
export type NewCitationRecord = typeof citations.$inferInsert;

export type Report = typeof reports.$inferSelect;
export type NewReport = typeof reports.$inferInsert;

export const SYSTEM_TAGS = {
	BRANDED: "branded",
	UNBRANDED: "unbranded",
} as const;

export type SystemTag = (typeof SYSTEM_TAGS)[keyof typeof SYSTEM_TAGS];

/**
 * Cloud billing state Elmo owns, beside the better-auth-managed `subscription`
 * table. An org without a row has no overrides and no add-on; unused outside cloud.
 */
export const organizationSettings = pgTable("organization_settings", {
	organizationId: text("organization_id")
		.primaryKey()
		.notNull()
		.references(() => organization.id),
	/** Sparse custom-plan overrides, shaped by `entitlementOverridesSchema`. */
	entitlementOverrides: jsonb("entitlement_overrides"),
	/** Extra premium slots, synced from Stripe subscription items by the billing webhook. */
	premiumAddonQuantity: integer("premium_addon_quantity").notNull().default(0),
	createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.defaultNow()
		.$onUpdate(() => new Date())
		.notNull(),
}).enableRLS();

export type OrganizationSettings = typeof organizationSettings.$inferSelect;

/** One row per provider call, in every mode. Costs are estimates (src/usage/cost.ts), not ground truth. */
export const usageEvents = pgTable(
	"usage_events",
	{
		id: uuid("id").defaultRandom().primaryKey().notNull(),
		organizationId: text("organization_id").notNull(),
		brandId: text("brand_id").notNull(),
		promptId: uuid("prompt_id"),
		eventType: text("event_type").notNull(),
		provider: text("provider"),
		model: text("model"),
		webSearchEnabled: boolean("web_search_enabled").notNull().default(false),
		units: integer("units").notNull().default(1),
		estimatedCostUsd: numeric("estimated_cost_usd", { precision: 12, scale: 6 }),
		createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
	},
	(table) => ({
		orgCreatedIdx: index("usage_events_org_created_idx").on(table.organizationId, table.createdAt),
		// Rows arrive in time order, so BRIN bounds a recent window across every org for almost no write cost.
		createdAtIdx: index("usage_events_created_at_idx").using("brin", table.createdAt),
	}),
).enableRLS();

export type UsageEvent = typeof usageEvents.$inferSelect;

// Encrypted overrides for credential environment variables, keyed by the env-var
// name they stand in for. Separate table, strictest access.
export const secrets = pgTable("secrets", {
	name: text("name").primaryKey().notNull(),
	encryptedValue: text("encrypted_value").notNull(),
	createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true })
		.defaultNow()
		.$onUpdate(() => new Date())
		.notNull(),
}).enableRLS();

/**
 * A function so each table gets its own column builders. `provider` is '' rather
 * than null because null key parts never compare equal, which would let a bucket
 * rebuild insert duplicates. Deleting a prompt cascades here, so no read has to
 * guard against rows that outlived theirs.
 */
const rollupKeyColumns = () => ({
	brandId: text("brand_id").notNull(),
	bucket: timestamp("bucket", { withTimezone: true }).notNull(),
	promptId: uuid("prompt_id")
		.notNull()
		.references(() => prompts.id, { onDelete: "cascade" }),
	model: text("model").notNull(),
	provider: text("provider").notNull().default(""),
	webSearchEnabled: boolean("web_search_enabled").notNull(),
});

export const rollupPromptRuns = pgTable(
	"rollup_prompt_runs",
	{
		...rollupKeyColumns(),
		runs: integer("runs").notNull(),
		brandMentionedRuns: integer("brand_mentioned_runs").notNull(),
		/** Runs mentioning at least one competitor. */
		competitorRuns: integer("competitor_runs").notNull(),
		/** Total competitor mentions across the bucket's runs. */
		competitorMentions: integer("competitor_mentions").notNull(),
		/** Runs mentioning neither the brand nor any competitor. */
		noMentionRuns: integer("no_mention_runs").notNull(),
		/**
		 * Runs mentioning the brand, by the judge's sentiment toward it.
		 * No default on these: a worker still on the previous release fails its rebuild, keeping the range marked
		 * for the new one, rather than writing zeros over it.
		 */
		positiveRuns: integer("positive_runs").notNull(),
		neutralRuns: integer("neutral_runs").notNull(),
		negativeRuns: integer("negative_runs").notNull(),
		mixedRuns: integer("mixed_runs").notNull(),
		/** The brand's position summed over the runs that rank it; divide by `positionedRuns` for the average. */
		positionSum: integer("position_sum").notNull(),
		positionedRuns: integer("positioned_runs").notNull(),
		/** Runs with at least one genuine fan-out query (see `isFanoutQuery`). */
		fanoutRuns: integer("fanout_runs").notNull(),
		/** Distinct genuine fan-out queries summed over runs. */
		fanoutQueries: integer("fanout_queries").notNull(),
		firstRunAt: timestamp("first_run_at", { withTimezone: true }).notNull(),
		lastRunAt: timestamp("last_run_at", { withTimezone: true }).notNull(),
	},
	(table) => [
		primaryKey({
			name: "rollup_prompt_runs_pk",
			columns: [table.brandId, table.bucket, table.promptId, table.model, table.provider, table.webSearchEnabled],
		}),
		index("rollup_prompt_runs_prompt_id_bucket_idx").on(table.promptId, table.bucket),
	],
).enableRLS();

export const rollupCompetitorMentions = pgTable(
	"rollup_competitor_mentions",
	{
		...rollupKeyColumns(),
		/** Keyed by name, not competitor id: a bulk competitor save reinserts rows with new ids. */
		competitorName: text("competitor_name").notNull(),
		runs: integer("runs").notNull(),
		/** The same sentiment and position measures as `rollup_prompt_runs` has for the brand. */
		positiveRuns: integer("positive_runs").notNull(),
		neutralRuns: integer("neutral_runs").notNull(),
		negativeRuns: integer("negative_runs").notNull(),
		mixedRuns: integer("mixed_runs").notNull(),
		positionSum: integer("position_sum").notNull(),
		positionedRuns: integer("positioned_runs").notNull(),
	},
	(table) => [
		primaryKey({
			name: "rollup_competitor_mentions_pk",
			columns: [
				table.brandId,
				table.bucket,
				table.promptId,
				table.model,
				table.provider,
				table.webSearchEnabled,
				table.competitorName,
			],
		}),
		index("rollup_competitor_mentions_prompt_id_bucket_idx").on(table.promptId, table.bucket),
	],
).enableRLS();

/**
 * Shared by every tenant, so classification here is the tenant-independent half;
 * brand and competitor domains are applied at read time.
 */
export const citedPages = pgTable("cited_pages", {
	id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey().notNull(),
	url: text("url").notNull().unique(),
	domain: text("domain").notNull(),
	/** Most recently seen non-null title. */
	title: text("title"),
	pageType: text("page_type").notNull(),
	staticCategory: text("static_category").notNull(),
	classifierVersion: integer("classifier_version").notNull(),
	firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull(),
	lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull(),
}).enableRLS();

export const rollupCitationUrls = pgTable(
	"rollup_citation_urls",
	{
		...rollupKeyColumns(),
		pageId: bigint("page_id", { mode: "number" })
			.notNull()
			.references(() => citedPages.id),
		/** Denormalized from cited_pages so domain reads need no join. */
		domain: text("domain").notNull(),
		citations: integer("citations").notNull(),
		/** Over `citations`, so the mean position can be re-aggregated across buckets. */
		positionSum: integer("position_sum").notNull(),
	},
	(table) => [
		primaryKey({
			name: "rollup_citation_urls_pk",
			columns: [
				table.brandId,
				table.bucket,
				table.promptId,
				table.model,
				table.provider,
				table.webSearchEnabled,
				table.pageId,
			],
		}),
		index("rollup_citation_urls_prompt_id_bucket_idx").on(table.promptId, table.bucket),
	],
).enableRLS();

/**
 * Copied from `cited_pages` so a brand's reads find its pages together. A page's
 * change reaches a brand when it next cites it; reclassification updates every copy.
 */
export const rollupCitationPages = pgTable(
	"rollup_citation_pages",
	{
		brandId: text("brand_id")
			.notNull()
			.references(() => brands.id, { onDelete: "cascade" }),
		pageId: bigint("page_id", { mode: "number" }).notNull(),
		url: text("url").notNull(),
		domain: text("domain").notNull(),
		title: text("title"),
		pageType: text("page_type").notNull(),
		staticCategory: text("static_category").notNull(),
	},
	(table) => [
		primaryKey({ name: "rollup_citation_pages_pk", columns: [table.brandId, table.pageId] }),
		index("rollup_citation_pages_page_id_idx").on(table.pageId),
	],
).enableRLS();

/** Genuine fan-out queries, each counted once per run that searched it. */
export const rollupWebQueries = pgTable(
	"rollup_web_queries",
	{
		...rollupKeyColumns(),
		/** Normalized; see `normalizedWebQuery`. */
		query: text("query").notNull(),
		runs: integer("runs").notNull(),
		brandMentionedRuns: integer("brand_mentioned_runs").notNull(),
	},
	(table) => [
		primaryKey({
			name: "rollup_web_queries_pk",
			columns: [
				table.brandId,
				table.bucket,
				table.promptId,
				table.model,
				table.provider,
				table.webSearchEnabled,
				table.query,
			],
		}),
		index("rollup_web_queries_prompt_id_bucket_idx").on(table.promptId, table.bucket),
	],
).enableRLS();

/**
 * For each sentiment, the run that best shows it: the one the judge is most
 * confident about, with a passage and answer text to quote from.
 */
export const rollupSentimentQuotes = pgTable(
	"rollup_sentiment_quotes",
	{
		...rollupKeyColumns(),
		sentiment: text("sentiment").notNull(),
		runId: uuid("run_id").notNull(),
		confidence: doublePrecision("confidence").notNull(),
		createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
	},
	(table) => [
		primaryKey({
			name: "rollup_sentiment_quotes_pk",
			columns: [
				table.brandId,
				table.bucket,
				table.promptId,
				table.model,
				table.provider,
				table.webSearchEnabled,
				table.sentiment,
			],
		}),
		index("rollup_sentiment_quotes_prompt_id_bucket_idx").on(table.promptId, table.bucket),
	],
).enableRLS();

/** Runs per brand per UTC day, summed from `rollup_prompt_runs` so instance-wide reads never touch its buckets. */
export const brandRunDays = pgTable(
	"brand_run_days",
	{
		brandId: text("brand_id")
			.notNull()
			.references(() => brands.id, { onDelete: "cascade" }),
		day: date("day", { mode: "string" }).notNull(),
		runs: integer("runs").notNull(),
		lastRunAt: timestamp("last_run_at", { withTimezone: true }).notNull(),
	},
	(table) => [
		primaryKey({ name: "brand_run_days_pk", columns: [table.brandId, table.day] }),
		index("brand_run_days_day_idx").on(table.day),
	],
).enableRLS();

/** What schedule-maintenance last found for each brand it covers: enabled, with an enabled prompt. */
export const brandRunHealth = pgTable("brand_run_health", {
	brandId: text("brand_id")
		.primaryKey()
		.references(() => brands.id, { onDelete: "cascade" }),
	/** Prompts whose plan runs at least one target. */
	trackedPrompts: integer("tracked_prompts").notNull(),
	latePrompts: integer("late_prompts").notNull(),
	/** Late prompts whose last cycles all failed, as opposed to ones nothing has attempted. */
	failingPrompts: integer("failing_prompts").notNull(),
	/** When the brand was first found late, kept until a check finds nothing late. */
	lateSince: timestamp("late_since", { withTimezone: true }),
	checkedAt: timestamp("checked_at", { withTimezone: true }).notNull(),
}).enableRLS();

/**
 * Invalidation outbox. Whoever changes raw data or interpretation marks the
 * affected buckets in the same transaction; the refresh job deletes marks in
 * the transaction that rebuilds them, so a rebuild that fails leaves its marks
 * behind and a write that lands mid-rebuild leaves a fresh one.
 */
export const rollupDirty = pgTable(
	"rollup_dirty",
	{
		brandId: text("brand_id").notNull(),
		bucket: timestamp("bucket", { withTimezone: true }).notNull(),
		firstMarkedAt: timestamp("first_marked_at", { withTimezone: true }).defaultNow().notNull(),
	},
	(table) => [
		primaryKey({ name: "rollup_dirty_pk", columns: [table.brandId, table.bucket] }),
		index("rollup_dirty_bucket_idx").on(table.bucket),
	],
).enableRLS();

/**
 * Single row recording which `ROLLUP_VERSION` the stored rollups were built
 * with. The worker compares it on startup and marks everything for a rebuild
 * when the code has moved on.
 */
export const pipelineState = pgTable(
	"pipeline_state",
	{
		id: smallint("id").primaryKey().default(1),
		rollupVersion: integer("rollup_version").notNull().default(0),
	},
	() => [check("pipeline_state_singleton", sql`id = 1`)],
).enableRLS();

export type CitedPage = typeof citedPages.$inferSelect;

export type PipelineState = typeof pipelineState.$inferSelect;

/**
 * Data migrations that need application code, so they run in the worker rather
 * than as SQL migrations: one row per migration, with where it has got to so a
 * restart resumes it, and when it finished so later starts skip it.
 */
export const backgroundMigrations = pgTable("background_migrations", {
	name: text("name").primaryKey(),
	startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
	updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
	finishedAt: timestamp("finished_at", { withTimezone: true }),
	/** The migration's own resume position. */
	progress: jsonb("progress"),
	rowsDone: bigint("rows_done", { mode: "number" }).notNull().default(0),
	lastError: text("last_error"),
}).enableRLS();

export type BackgroundMigration = typeof backgroundMigrations.$inferSelect;
