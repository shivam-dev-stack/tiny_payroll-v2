import dotenv from "dotenv";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const directory = path.dirname(fileURLToPath(import.meta.url));
const envPath = [
  path.resolve(directory, "../.env"),
  path.resolve(directory, "../../../.env"),
].find((candidate) => fs.existsSync(candidate));

dotenv.config(envPath ? { path: envPath } : undefined);

const { Pool } = pg;

const password = process.env.DB_PASSWORD;
if (!password) {
  throw new Error(
    "DB_PASSWORD is missing or empty. Set a non-empty value in server/src/.env or the process environment."
  );
}

const pool = new Pool({
  user: process.env.DB_USER,
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  password,
  port: Number(process.env.DB_PORT) || 5432,
});

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value) {
  return typeof value === "string" && UUID_RE.test(value);
}

// Helper: Set transaction-local RLS context for workspace isolation
export const setWorkspaceContext = async (client, workspaceId) => {
  if (!isValidUuid(workspaceId)) {
    throw new Error("A valid workspaceId UUID is required for RLS context");
  }
  await client.query("SELECT set_config('app.workspace_id', $1, true)", [
    workspaceId,
  ]);
};

// Helper: Execute a callback inside a transaction with RLS context
export const withWorkspaceTransaction = async (workspaceId, fn) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await setWorkspaceContext(client, workspaceId);
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

// Helper: Execute query with transaction-local RLS context
export const queryWithContext = async (
  text,
  params,
  workspaceId,
  client = null
) => {
  if (client) {
    if (workspaceId) {
      await setWorkspaceContext(client, workspaceId);
    }
    return client.query(text, params);
  }
  if (!workspaceId) {
    return pool.query(text, params);
  }
  return withWorkspaceTransaction(workspaceId, (txClient) =>
    txClient.query(text, params)
  );
};

// Standard query (for non-tenant tables)
export const query = (text, params) => pool.query(text, params);

export default pool;