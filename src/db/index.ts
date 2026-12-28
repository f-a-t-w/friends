import "server-only";

import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

function createPool() {
  // Without this, pg silently falls back to localhost.
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not set. See .env.example.");
  }
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    idleTimeoutMillis: 5000,
  });
  // An idle connection dropped by the server (Neon scaling to zero, say) emits
  // "error" on the pool, which would otherwise crash the process.
  pool.on("error", (error) => {
    console.error("[db] idle connection lost:", error.message);
  });
  // Closes idle connections before Vercel suspends the function. Does nothing
  // elsewhere.
  attachDatabasePool(pool);
  return pool;
}

// Turbopack re-evaluates server modules on every HMR cycle. Without a global
// cache that opens a fresh pool per edit until Postgres runs out of connections.
const globalForDb = globalThis as unknown as { pool?: Pool };

const pool = globalForDb.pool ?? createPool();

if (process.env.NODE_ENV !== "production") globalForDb.pool = pool;

export const db = drizzle({ client: pool, schema });
/** The database, or a transaction on it. */
export type Executor =
  | typeof db
  | Parameters<Parameters<typeof db.transaction>[0]>[0];
export { schema };
