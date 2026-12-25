const DEFAULT_PGBOSS_SCHEMA = "pgboss";
// Lowercase only: search_path and pg-boss use the name unquoted, which PostgreSQL
// folds to lowercase, while Elmo's own queries quote it.
const SCHEMA_IDENTIFIER_PATTERN = /^[a-z_][a-z0-9_]*$/;
const POSTGRES_MAX_IDENTIFIER_LENGTH = 63;
const PGBOSS_MAX_SCHEMA_LENGTH = 50;

type SchemaQuery = (text: string) => Promise<{ rows: { schema: string | null }[] }>;

export function validateSchemaName(name: string, envVar: string, maxLength = POSTGRES_MAX_IDENTIFIER_LENGTH): string {
	if (!SCHEMA_IDENTIFIER_PATTERN.test(name) || name.length > maxLength) {
		throw new Error(
			`${envVar} must be lowercase letters, digits, and underscores, not start with a digit, and be at most ${maxLength} characters, got "${name}"`,
		);
	}
	return name;
}

export function databaseSchema(env: Record<string, string | undefined> = process.env): string | undefined {
	const raw = env.DATABASE_SCHEMA?.trim();
	if (!raw) return undefined;
	return validateSchemaName(raw, "DATABASE_SCHEMA");
}

export function pgbossSchema(env: Record<string, string | undefined> = process.env): string {
	const raw = env.PGBOSS_SCHEMA?.trim();
	if (!raw) return DEFAULT_PGBOSS_SCHEMA;
	return validateSchemaName(raw, "PGBOSS_SCHEMA", PGBOSS_MAX_SCHEMA_LENGTH);
}

export function withDatabaseSchema(url: string, schema: string | undefined): string {
	if (!schema || !url) return url;
	const parsed = new URL(url);
	const existingOptions = parsed.searchParams.get("options");
	const searchPathOption = `-c search_path=${schema}`;
	parsed.searchParams.set("options", existingOptions ? `${existingOptions} ${searchPathOption}` : searchPathOption);
	return parsed.toString();
}

/** A pooler that drops the search_path startup option would otherwise leave Elmo
 *  reading and writing whichever schema the connection defaults to. */
export async function assertDatabaseSchema(
	client: { query: SchemaQuery },
	env: Record<string, string | undefined> = process.env,
): Promise<void> {
	const expected = databaseSchema(env);
	if (!expected) return;
	const { rows } = await client.query("SELECT current_schema() AS schema");
	const actual = rows[0]?.schema ?? null;
	if (actual !== expected) {
		throw new Error(
			`DATABASE_SCHEMA is "${expected}" but connections use ${actual ? `"${actual}"` : "no schema"}. Either the schema has not been created yet (run the migrations with DATABASE_SCHEMA set) or a connection pooler is dropping the search_path startup option.`,
		);
	}
}
