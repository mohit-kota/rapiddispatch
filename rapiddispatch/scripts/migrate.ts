import "dotenv/config";
import { logger } from "../src/server/observability/logger";
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { getPool } from "../src/server/db";

async function migrate(): Promise<void> {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("SELECT pg_advisory_lock(731004)");
    await client.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
    );
    const directory = resolve("db/migrations");
    for (const name of (await readdir(directory))
      .filter((file) => file.endsWith(".sql"))
      .sort()) {
      const existing = await client.query(
        "SELECT 1 FROM schema_migrations WHERE name = $1",
        [name],
      );
      if (existing.rowCount) continue;
      await client.query("BEGIN");
      try {
        await client.query(await readFile(resolve(directory, name), "utf8"));
        await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [
          name,
        ]);
        await client.query("COMMIT");
        logger.info({ migration: name }, "migration.applied");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    }
  } finally {
    await client.query("SELECT pg_advisory_unlock(731004)");
    client.release();
    await pool.end();
  }
}
migrate().catch((error: unknown) => {
  logger.fatal({ err: error }, "migrate.failed");
  process.exitCode = 1;
});
