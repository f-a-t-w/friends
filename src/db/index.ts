import "server-only";

import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";

// Turbopack re-evaluates server modules on every HMR cycle. Without a global
// cache that opens a fresh SQLite handle per edit, which under WAL leads to
// lock contention and SQLITE_BUSY.
const globalForDb = globalThis as unknown as {
  sqlite?: Database.Database;
};

const sqlite =
  globalForDb.sqlite ?? new Database(process.env.DB_FILE_NAME ?? "./sqlite.db");

if (!globalForDb.sqlite) {
  sqlite.pragma("journal_mode = WAL");
  // SQLite disables foreign key enforcement per connection by default, which
  // would make every .references() in the schema inert.
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");
}

if (process.env.NODE_ENV !== "production") globalForDb.sqlite = sqlite;

export const db = drizzle({ client: sqlite, schema });
export { schema };
