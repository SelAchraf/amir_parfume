import type { Prisma } from "../generated/prisma/client.js";
import type { prisma } from "./prisma.js";

type Tx = Prisma.TransactionClient | typeof prisma;

/** Append-only admin audit trail: who changed what, before → after (SECURITY.md). No customer PII. */
export async function audit(
  db: Tx,
  entry: { userId: string | null; action: string; entity: string; entityId?: string | null; diff?: Prisma.InputJsonValue; ip?: string | null },
) {
  await db.auditLog.create({
    data: { userId: entry.userId, action: entry.action, entity: entry.entity, entityId: entry.entityId ?? null, diff: entry.diff, ip: entry.ip ?? null },
  });
}

/** Only the fields that changed, as { field: [before, after] }. */
export function diffOf<T extends object>(before: T, after: Partial<T>): Prisma.InputJsonObject {
  const out: Record<string, [unknown, unknown]> = {};
  for (const [k, v] of Object.entries(after)) {
    if (v === undefined) continue;
    const prev = (before as Record<string, unknown>)[k];
    if (JSON.stringify(prev) !== JSON.stringify(v)) out[k] = [prev ?? null, v];
  }
  // JSON round-trip: Dates become ISO strings, Decimals become strings.
  return JSON.parse(JSON.stringify(out)) as Prisma.InputJsonObject;
}
