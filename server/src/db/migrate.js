import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import pool from "./pool.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.join(__dirname, "migrations");

// Create migrations table if it doesn't exist
async function initMigrationsTable() {
  const query = `
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      executed_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;
  await pool.query(query);
}

// Get list of applied migrations
async function getAppliedMigrations() {
  const result = await pool.query(
    "SELECT name FROM schema_migrations ORDER BY name"
  );
  return result.rows.map((row) => row.name);
}

// Get list of migration files
function getMigrationFiles() {
  const files = fs.readdirSync(migrationsDir)
  .filter(f => f.endsWith('.sql') && !f.includes('rollback'))
  .sort();
  return files.sort();
}

// Run pending migrations
export async function runMigrations() {
  try {
    await initMigrationsTable();
    const applied = await getAppliedMigrations();
    const files = getMigrationFiles();

    const pending = files.filter((f) => !applied.includes(f));

    if (pending.length === 0) {
      console.log("✓ All migrations already applied");
      return;
    }

    for (const file of pending) {
      const filePath = path.join(migrationsDir, file);
      const sql = fs.readFileSync(filePath, "utf8");

      console.log(`Running migration: ${file}`);
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await client.query(sql);
        await client.query(
          "INSERT INTO schema_migrations (name) VALUES ($1)",
          [file]
        );
        await client.query("COMMIT");
      } catch (migrationError) {
        await client.query("ROLLBACK");
        throw migrationError;
      } finally {
        client.release();
      }
      console.log(`✓ Migration applied: ${file}`);
    }

    console.log(`✓ All ${pending.length} migration(s) applied successfully`);
  } catch (error) {
    console.error("Migration failed:", error.message);
    throw error;
  }
}

// Utility: Rollback last migration (for dev only)
export async function rollbackLastMigration() {
  try {
    const result = await pool.query(
      "SELECT name FROM schema_migrations ORDER BY executed_at DESC LIMIT 1"
    );

    if (result.rows.length === 0) {
      console.log("No migrations to rollback");
      return;
    }

    const lastMigration = result.rows[0].name;
    const rollbackFile = lastMigration.replace(".sql", ".rollback.sql");
    const rollbackPath = path.join(migrationsDir, rollbackFile);

    if (!fs.existsSync(rollbackPath)) {
      console.error(
        `Rollback file not found: ${rollbackFile}. Manual cleanup required.`
      );
      return;
    }

    const sql = fs.readFileSync(rollbackPath, "utf8");
    console.log(`Rolling back: ${lastMigration}`);
    await pool.query(sql);
    await pool.query("DELETE FROM schema_migrations WHERE name = $1", [
      lastMigration,
    ]);
    console.log(`✓ Rolled back: ${lastMigration}`);
  } catch (error) {
    console.error("Rollback failed:", error.message);
  }
}
