import { defineConfig } from "drizzle-kit";
import { databaseSchema, withDatabaseSchema } from "./src/db/schema-config";

const schema = databaseSchema();

export default defineConfig({
	schema: ["./src/db/schema.ts", "./src/db/schema-auth.ts"],
	out: "./src/db/migrations",
	dialect: "postgresql",
	dbCredentials: {
		url: withDatabaseSchema(process.env.DATABASE_URL!, schema),
	},
	...(schema ? { migrations: { schema } } : {}),
});
