import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";
import { env } from "../config/env.js";

/**
 * Timeouts on every database call (error-handling audit E5): a database that hangs must fail fast with a
 * 503, never hold requests and `/health` open. Connecting: 5 s. A statement: 20 s on the server, 25 s on
 * the client (a server that died mid-query). A transaction left open: 30 s.
 */
export const DB_TIMEOUTS = { connectionTimeoutMillis: 5_000, statement_timeout: 20_000, query_timeout: 25_000, idle_in_transaction_session_timeout: 30_000 } as const;

export function createPrisma(url: string = env.DATABASE_URL) {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url, ...DB_TIMEOUTS }) });
}

export const prisma = createPrisma();
