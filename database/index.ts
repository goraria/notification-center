import { createDatabasePoolFactory } from "@gorth-com/structure/modules/database";
import { Pool } from "pg";
import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "@/database/schema";

import { databaseUrl, pgPoolMax } from "@/utils/environment";

const connectionString = databaseUrl;
const defaultPoolMax = 5;
const poolMax = Number.parseInt(pgPoolMax ?? `${defaultPoolMax}`, 10);

if (!connectionString) {
  throw new Error("DATABASE_URL is required");
}

const globalForDatabase = globalThis as typeof globalThis & {
  notificationPool?: InstanceType<typeof Pool>;
};

const sharedPool =
  globalForDatabase.notificationPool ??
  createDatabasePoolFactory((options) => new Pool(options))({
    connectionString,
    max: Number.isNaN(poolMax) ? defaultPoolMax : poolMax,
  });

if (!globalForDatabase.notificationPool) {
  attachDatabasePool(sharedPool);
  sharedPool.on("error", (error: unknown) => {
    console.error("[notification-pg-pool-error]", error);
  });

  globalForDatabase.notificationPool = sharedPool;
}

export const pool = globalForDatabase.notificationPool;
export const database = drizzle({ client: pool });

export interface DatabaseHandle {
  database: typeof database;
}

export { schema };
export default database;
