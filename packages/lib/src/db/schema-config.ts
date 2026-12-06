const DEFAULT_PGBOSS_SCHEMA = "pgboss";
const SCHEMA_IDENTIFIER_PATTERN = /^[a-zA-Z_][a-zA-Z0-9_]{0,62}$/;

export function validateSchemaName(name: string, envVar: string): string {
	if (!SCHEMA_IDENTIFIER_PATTERN.test(name)) {
		throw new Error(`${envVar} must be a valid PostgreSQL schema identifier, got "${name}"`);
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
	return validateSchemaName(raw, "PGBOSS_SCHEMA");
}

export function withDatabaseSchema(url: string, schema: string | undefined): string {
	if (!schema || !url) return url;
	const parsed = new URL(url);
	const existingOptions = parsed.searchParams.get("options");
	const searchPathOption = `-c search_path=${schema}`;
	parsed.searchParams.set("options", existingOptions ? `${existingOptions} ${searchPathOption}` : searchPathOption);
	return parsed.toString();
}
