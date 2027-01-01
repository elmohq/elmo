import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

// drizzle-kit qualifies enum types and foreign-key targets with "public", which
// would pin them there even when DATABASE_SCHEMA puts the tables elsewhere.
execFileSync("drizzle-kit", ["generate", ...process.argv.slice(2)], { stdio: "inherit" });

const migrationsDir = new URL("../src/db/migrations/", import.meta.url);
for (const file of readdirSync(migrationsDir).filter((name) => name.endsWith(".sql"))) {
	const path = new URL(file, migrationsDir);
	const sql = readFileSync(path, "utf8");
	const unqualified = sql.replaceAll('"public".', "");
	if (unqualified !== sql) {
		writeFileSync(path, unqualified);
		console.log(`Removed "public". from ${file}`);
	}
}
