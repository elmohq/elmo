import { pgbossSchema } from "@workspace/lib/db/schema-config";
import type { PoolConfig } from "pg";
import { PgBoss } from "pg-boss";

let boss: PgBoss | undefined;

// A query on a silently dropped connection never settles and holds its pool slot,
// so without a limit enough of them stall the worker until it's restarted.
const poolOptions: PoolConfig = {
	keepAlive: true,
	keepAliveInitialDelayMillis: 10_000,
	query_timeout: 10 * 60_000,
};

// Built on first use rather than at import so startup env validation runs first.
export function getBoss(): PgBoss {
	boss ??= new PgBoss({
		...poolOptions,
		connectionString: process.env.DATABASE_URL,
		schema: pgbossSchema(),
		maintenanceIntervalSeconds: 30,
	});
	return boss;
}
