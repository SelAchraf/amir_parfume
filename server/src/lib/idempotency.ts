import { z } from "zod";
import { Prisma } from "../generated/prisma/client.js";
import { coded } from "./errors.js";
import { prisma } from "./prisma.js";

/**
 * Idempotent order creation (error-handling audit E1, E2). The client makes one key per order attempt
 * (checkout) or per sale (POS) and sends it again on a retry; the server stores it on the order
 * (`orders.idempotencyKey`, unique). The same key gives back the order it created, never a second one.
 */
export const idempotencyKeyField = z
  .string()
  .regex(/^[A-Za-z0-9-]{16,64}$/)
  .optional();

type Source = "WEB" | "BOUTIQUE";

/** The order a key already created, if any. A key used by another channel or seller is a client bug: 409. */
export async function orderForKey(key: string | undefined, source: Source, sellerId?: string) {
  if (!key) return null;
  const row = await prisma.order.findUnique({
    where: { idempotencyKey: key },
    select: { id: true, number: true, subtotalDa: true, discountDa: true, totalDa: true, source: true, sellerId: true },
  });
  if (!row) return null;
  if (row.source !== source || (sellerId !== undefined && row.sellerId !== sellerId)) {
    throw coded(409, "IDEMPOTENCY_CONFLICT", "Cette clé de commande a déjà servi ailleurs. Rechargez la page.");
  }
  return { id: row.id, number: row.number, subtotalDa: row.subtotalDa, discountDa: row.discountDa, totalDa: row.totalDa };
}

/** True when a create failed because another request with the same key committed first. */
export function isKeyClash(err: unknown): boolean {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== "P2002") return false;
  return uniqueTarget(err).some((t) => t.includes("idempotencyKey"));
}

/** The columns or index of a unique violation, as Prisma 7 reports them with or without the driver adapter. */
export function uniqueTarget(err: Prisma.PrismaClientKnownRequestError): string[] {
  const meta = (err.meta ?? {}) as { target?: unknown; driverAdapterError?: { cause?: { constraint?: { index?: string; fields?: string[] } } } };
  if (Array.isArray(meta.target)) return meta.target.map(String);
  if (typeof meta.target === "string") return [meta.target];
  const c = meta.driverAdapterError?.cause?.constraint;
  return [...(c?.fields ?? []), ...(c?.index ? [c.index] : [])];
}
