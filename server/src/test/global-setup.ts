import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import pg from "pg";

/**
 * Creates the test database if needed and applies migrations (prisma migrate deploy).
 * Requires the local PostgreSQL to be running (see README « Local database »).
 */
export default async function setup() {
  const url = new URL(process.env.TEST_DATABASE_URL ?? "postgresql://amir:amir_dev@localhost:5432/amir_parfume_test");
  const dbName = url.pathname.slice(1);
  const admin = new URL(url);
  admin.pathname = "/postgres";
  const client = new pg.Client({ connectionString: admin.toString() });
  try {
    await client.connect();
  } catch (err) {
    throw new Error(`Test database unreachable at ${url.host}. Start the local PostgreSQL (see README « Local database »).`, { cause: err });
  }
  const exists = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [dbName]);
  if (exists.rowCount === 0) await client.query(`CREATE DATABASE "${dbName.replace(/"/g, "")}"`);
  await client.end();

  execFileSync(resolve(import.meta.dirname, "../../node_modules/.bin/prisma"), ["migrate", "deploy"], {
    cwd: resolve(import.meta.dirname, "../.."),
    env: { ...process.env, DATABASE_URL: url.toString(), DIRECT_URL: url.toString() },
    stdio: "pipe",
  });
}
