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

// Helper: Set RLS context for workspace isolation
export const setWorkspaceContext = async (client, workspaceId) => {
  if (!workspaceId) {
    throw new Error("workspaceId is required for RLS context");
  }
  await client.query(`SET LOCAL app.workspace_id TO '${workspaceId}'`);
};

// Helper: Execute query with RLS context
export const queryWithContext = async (
  text,
  params,
  workspaceId,
  client = null
) => {
  const connection = client || pool;
  if (workspaceId) {
    await connection.query(
      `SET LOCAL app.workspace_id TO '${workspaceId}'`
    );
  }
  return connection.query(text, params);
};

// Standard query (backward compat, use queryWithContext for multi-tenant)
export const query = (text, params) => pool.query(text, params);

export default pool;