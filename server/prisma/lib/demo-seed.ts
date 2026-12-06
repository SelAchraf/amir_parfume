/**
 * Demo staff and demo orders (D-065). Loaded only with SEED_DEMO=true, never in production.
 *
 * Orders go through the app's own services (checkout, call log, status flow, POS sale), so totals,
 * delivery fees, stock reservations, sales, returns, history rows and audit entries follow the same
 * rules as real orders. The seed then only does two things the services cannot: it moves each order
 * to its reserved demo number (AP-<year>-99NNNN, the idempotency key) and backdates every row of it.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";
import type { Role } from "../../src/generated/prisma/client.js";
import { hashPassword } from "../../src/lib/password.js";
import { prisma } from "../../src/lib/prisma.js";
import type { AuthUser } from "../../src/middleware/auth.js";
import { passwordPolicy } from "../../src/modules/auth/auth.schema.js";
import { changeStatus, logCall } from "../../src/modules/orders/orders.service.js";
import type { Status } from "../../src/modules/orders/orders.schema.js";
import { sell } from "../../src/modules/pos/pos.service.js";
import { saleSchema } from "../../src/modules/pos/pos.schema.js";
import { placeOrder } from "../../src/modules/store/checkout.service.js";
import { orderSchema } from "../../src/modules/store/store.schema.js";
import { createUserSchema } from "../../src/modules/users/users.schema.js";

const read = (name: string): unknown =>
  JSON.parse(readFileSync(resolve(import.meta.dirname, "../seeds", name), "utf8"));

// ───────────── Guard ─────────────

export type SeedEnv = Partial<Record<"NODE_ENV" | "SEED_DEMO" | "SEED_DEMO_PASSWORD", string>>;

/** Demo data is opt-in, refused in production, and needs a password that passes the admin policy. */
export function demoConfig(env: SeedEnv): { enabled: false } | { enabled: true; password: string } {
  if (env.SEED_DEMO !== "true") return { enabled: false };
  if (env.NODE_ENV === "production") {
    throw new Error(
      "SEED_DEMO=true is refused when NODE_ENV=production: demo data is never seeded in production (D-026).",
    );
  }
  const password = env.SEED_DEMO_PASSWORD;
  if (!password)
    throw new Error(
      "SEED_DEMO=true needs SEED_DEMO_PASSWORD: the password given to the five demo.* accounts.",
    );
  const check = passwordPolicy.safeParse(password);
  if (!check.success) {
    throw new Error(
      `SEED_DEMO_PASSWORD is too weak (${check.error.issues.map((i) => i.message).join(", ")}): use 12+ characters with letters and digits.`,
    );
  }
  return { enabled: true, password };
}

// ───────────── Users ─────────────

const demoUser = createUserSchema
  .omit({ password: true })
  .extend({ role: z.enum(["ADMIN", "VENDEUR"]) })
  .refine((u) => u.username.startsWith("demo."), { message: "demo usernames start with demo." })
  .refine((u) => !u.email || u.email.endsWith("@example.com"), {
    message: "demo emails use example.com",
  });

export function readDemoUsers() {
  return z.object({ users: z.array(demoUser).min(1) }).parse(read("demo-users.json")).users;
}

/** Upserts the demo.* accounts only; no super-admin, no other account is read or changed. */
export async function seedDemoUsers(password: string) {
  const users = readDemoUsers();
  const passwordHash = await hashPassword(password);
  for (const u of users) {
    const data = {
      name: u.name,
      email: u.email,
      phone: u.phone,
      role: u.role as Role,
      isActive: true,
      passwordHash,
    };
    await prisma.user.upsert({
      where: { username: u.username },
      create: { username: u.username, ...data },
      update: data,
    });
  }
  return users.length;
}

// ───────────── Orders ─────────────

const outcome = z.enum(["PAS_DE_REPONSE", "RAPPELER", "CONFIRMEE", "ANNULEE", "FAUX_NUMERO"]);
const item = z.object({
  sku: z.string().startsWith("DEMO-"),
  qty: z.number().int().min(1).max(10),
});
const common = {
  key: z.number().int().min(1).max(9999),
  daysAgo: z.number().int().min(0).max(30),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  items: z.array(item).min(1).max(3),
};
const webOrder = z
  .object({
    ...common,
    source: z.literal("WEB"),
    customer: z.object({ name: z.string(), phone: z.string() }),
    wilayaCode: z.number().int(),
    communeId: z.number().int(),
    deliveryMode: z.enum(["HOME", "DESK"]),
    address: z.string().optional(),
    note: z.string().optional(),
    status: z.enum([
      "NOUVELLE",
      "CONFIRMEE",
      "PREPAREE",
      "EXPEDIEE",
      "LIVREE",
      "RETOURNEE",
      "ANNULEE",
    ]),
    calls: z.array(outcome).max(4).default([]),
    cancelFrom: z.enum(["NOUVELLE", "CONFIRMEE", "PREPAREE"]).default("NOUVELLE"),
    cancelReason: z.string().optional(),
    returnFrom: z.enum(["EXPEDIEE", "LIVREE"]).default("EXPEDIEE"),
    carrierName: z.string().optional(),
    trackingNumber: z.string().optional(),
  })
  .strict();
const shopOrder = z
  .object({
    ...common,
    source: z.literal("BOUTIQUE"),
    seller: z.string().startsWith("demo."),
    customer: z.object({ name: z.string(), phone: z.string() }).optional(),
    status: z.literal("LIVREE"),
    /** What the seller types at the till (D-058); the amount is computed by the POS service. */
    discountPercent: z.number().int().min(1).max(50).optional(),
  })
  .strict();
const demoOrder = z.discriminatedUnion("source", [webOrder, shopOrder]);
export type DemoOrder = z.infer<typeof demoOrder>;
type WebOrder = z.infer<typeof webOrder>;

export function readDemoOrders() {
  const { orders } = z
    .object({ orders: z.array(demoOrder).min(1) })
    .parse(read("demo-orders.json"));
  if (new Set(orders.map((o) => o.key)).size !== orders.length)
    throw new Error("demo-orders.json: duplicate key");
  return orders;
}

/** The reserved number suffix: AP-<year>-99NNNN. Real numbering would need 990 000 orders in a year to reach it. */
export const demoSuffix = (key: number) => `-99${String(key).padStart(4, "0")}`;

/** Statuses a web order goes through after NOUVELLE to reach its final one (D-009 flow). */
export function pathOf(o: WebOrder): Status[] {
  const shipped: Status[] = ["CONFIRMEE", "PREPAREE", "EXPEDIEE"];
  switch (o.status) {
    case "NOUVELLE":
      return [];
    case "CONFIRMEE":
      return ["CONFIRMEE"];
    case "PREPAREE":
      return ["CONFIRMEE", "PREPAREE"];
    case "EXPEDIEE":
      return shipped;
    case "LIVREE":
      return [...shipped, "LIVREE"];
    case "RETOURNEE":
      return o.returnFrom === "LIVREE"
        ? [...shipped, "LIVREE", "RETOURNEE"]
        : [...shipped, "RETOURNEE"];
    case "ANNULEE": {
      const before: Status[] =
        o.cancelFrom === "PREPAREE"
          ? ["CONFIRMEE", "PREPAREE"]
          : o.cancelFrom === "CONFIRMEE"
            ? ["CONFIRMEE"]
            : [];
      return [...before, "ANNULEE"];
    }
  }
}

const HOUR = 3_600_000;

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`demo seed: missing ${what}`);
  return value;
}
/** Hours after the previous step, so the history reads like a real week in the shop. */
const GAP: Record<Status, number> = {
  NOUVELLE: 0,
  CONFIRMEE: 1,
  PREPAREE: 18,
  EXPEDIEE: 10,
  LIVREE: 60,
  RETOURNEE: 72,
  ANNULEE: 2,
};

/** Algiers is UTC+1 all year: `daysAgo` at `time` local, never later than a few minutes before `now`. */
function baseTime(o: DemoOrder, now: Date) {
  const local = new Date(now.getTime() + HOUR);
  const day = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - o.daysAgo);
  const [h = 0, m = 0] = o.time.split(":").map(Number);
  const at = day - HOUR + (h * 60 + m) * 60_000;
  return Math.min(at, now.getTime() - (60 + o.key) * 60_000);
}

/** Staff work 09:00–22:00 Algiers time: a step that would land at night waits for the morning. */
function inShopHours(t: number) {
  const hour = new Date(t + HOUR).getUTCHours();
  if (hour >= 9 && hour < 22) return t;
  return t + ((9 - hour + 24) % 24) * HOUR;
}

/** Spreads the steps from `base`; squeezed when the full gaps would run past `now`. */
function stepTimes(base: number, gapsHours: number[], now: Date) {
  const offsets = gapsHours.reduce<number[]>((acc, g) => {
    const prev = acc.at(-1);
    return [...acc, prev === undefined ? 0 : inShopHours(base + prev + g * HOUR) - base];
  }, []);
  const room = now.getTime() - 5 * 60_000 - base;
  const span = offsets.at(-1) ?? 0;
  const scale = span > room ? Math.max(0, room) / span : 1;
  return offsets.map((off) => new Date(base + Math.round(off * scale)));
}

type Ctx = {
  since: Date;
  prefix: string;
  admin: AuthUser;
  vendeurs: AuthUser[];
  byUsername: Map<string, AuthUser>;
  variantIds: Map<string, string>;
};

/** Every row the services just wrote for this order (they are stamped "now") moves to `at`. */
async function stamp(orderId: string, at: Date, since: Date) {
  const where = { orderId, createdAt: { gte: since } };
  await prisma.orderStatusEvent.updateMany({ where, data: { createdAt: at } });
  await prisma.callAttempt.updateMany({ where, data: { createdAt: at } });
  await prisma.stockMovement.updateMany({ where, data: { createdAt: at } });
  await prisma.auditLog.updateMany({
    where: { entity: "Order", entityId: orderId, createdAt: { gte: since } },
    data: { createdAt: at },
  });
}

/**
 * Gives a just-created order its demo number. The rows written with the counter's number (stock
 * notes, POS audit entry) follow, and the counter steps back so real numbering keeps no gap.
 */
async function renumber(
  order: { id: string; number: string },
  o: DemoOrder,
  at: Date,
  prefix: string,
) {
  const number = `${prefix}-${at.getUTCFullYear()}${demoSuffix(o.key)}`;
  const [, year, seq] = order.number.split("-");
  await prisma.$transaction([
    prisma.order.update({ where: { id: order.id }, data: { number } }),
    prisma.stockMovement.updateMany({
      where: { orderId: order.id, note: order.number },
      data: { note: number },
    }),
    prisma.$executeRaw`UPDATE "audit_logs" SET "diff" = jsonb_set("diff", '{number}', to_jsonb(${number}::text)) WHERE "entityId" = ${order.id} AND "diff"->>'number' = ${order.number}`,
    prisma.orderCounter.updateMany({
      where: { year: Number(year), last: Number(seq) },
      data: { last: { decrement: 1 } },
    }),
  ]);
}

const lines = (o: DemoOrder, ctx: Ctx) =>
  o.items.map((i) => {
    const variantId = ctx.variantIds.get(i.sku);
    if (!variantId)
      throw new Error(`demo order ${o.key}: unknown SKU ${i.sku} (load the demo products first)`);
    return { variantId, qty: i.qty };
  });

async function seedShopSale(o: Extract<DemoOrder, { source: "BOUTIQUE" }>, ctx: Ctx, now: Date) {
  const seller = ctx.byUsername.get(o.seller);
  if (!seller) throw new Error(`demo order ${o.key}: unknown seller ${o.seller}`);
  const at = new Date(baseTime(o, now));
  const input = saleSchema.parse({
    items: lines(o, ctx),
    customerName: o.customer?.name ?? "",
    phone: o.customer?.phone ?? "",
    ...(o.discountPercent ? { discount: { type: "PERCENT", value: o.discountPercent } } : {}),
  });
  const sale = await sell(seller, input);
  await renumber(sale, o, at, ctx.prefix);
  await stamp(sale.id, at, ctx.since);
  await prisma.order.update({
    where: { id: sale.id },
    data: { createdAt: at, confirmedAt: at, deliveredAt: at, updatedAt: at },
  });
}

/** Places the order now and returns the rest of its history, run once every web order is placed. */
async function placeWebOrder(o: WebOrder, ctx: Ctx, now: Date): Promise<() => Promise<void>> {
  const path = pathOf(o);
  const lastCall = o.calls.at(-1);
  const callConfirms = lastCall === "CONFIRMEE";
  const callCancels = lastCall === "ANNULEE" || lastCall === "FAUX_NUMERO";
  if (callConfirms && path[0] !== "CONFIRMEE")
    throw new Error(`demo order ${o.key}: a confirming call needs a confirmed path`);
  if (callCancels && path.join() !== "ANNULEE")
    throw new Error(`demo order ${o.key}: a cancelling call needs a direct cancel`);
  if (o.calls.slice(0, -1).some((c) => c !== "PAS_DE_REPONSE" && c !== "RAPPELER"))
    throw new Error(`demo order ${o.key}: only the last call may decide`);
  if (path.includes("ANNULEE") && !o.cancelReason)
    throw new Error(`demo order ${o.key}: cancelled without a reason`);
  if (path.includes("EXPEDIEE") && !(o.carrierName && o.trackingNumber))
    throw new Error(`demo order ${o.key}: shipped without carrier and tracking`);

  // The steps after the order: each call, then each status the calls did not already apply.
  const statusSteps = path.slice(callConfirms || callCancels ? 1 : 0);
  const times = stepTimes(
    baseTime(o, now),
    [0, ...o.calls.map((_, i) => (i === 0 ? 0.5 : 2)), ...statusSteps.map((s) => GAP[s])],
    now,
  );
  const createdAt = must(times[0], `order ${o.key} time`);
  const after = times.slice(1);
  const callTimes = after.slice(0, o.calls.length);
  const statusTimes = after.slice(o.calls.length);

  const order = await placeOrder(
    orderSchema.parse({
      items: lines(o, ctx),
      name: o.customer.name,
      phone: o.customer.phone,
      wilayaCode: o.wilayaCode,
      communeId: o.communeId,
      deliveryMode: o.deliveryMode,
      address: o.address ?? "",
      note: o.note ?? "",
      website: "",
      elapsedMs: 90_000,
    }),
  );
  await renumber(order, o, createdAt, ctx.prefix);
  await stamp(order.id, createdAt, ctx.since);

  return async () => {
    // Phone calls and the first confirm / cancel are a vendeur's job (D-015); the rest is the admin's.
    const agent = must(ctx.vendeurs[o.key % ctx.vendeurs.length], "vendeur");
    const dates: { confirmedAt?: Date; shippedAt?: Date; deliveredAt?: Date } = {};
    for (const [i, call] of o.calls.entries()) {
      const at = must(callTimes[i], `order ${o.key} call time`);
      await logCall(agent, order.id, {
        outcome: call,
        note: call === "RAPPELER" ? "Occupé, rappeler plus tard" : null,
        callbackAt:
          call === "RAPPELER" ? new Date(at.getTime() + 3 * HOUR).toISOString() : undefined,
        cancelReason: callCancels ? o.cancelReason : undefined,
      });
      await stamp(order.id, at, ctx.since);
      if (call === "CONFIRMEE") dates.confirmedAt = at;
    }
    let from: Status = callConfirms ? "CONFIRMEE" : callCancels ? "ANNULEE" : "NOUVELLE";
    for (const [i, to] of statusSteps.entries()) {
      const at = must(statusTimes[i], `order ${o.key} step time`);
      const byVendeur =
        (to === "CONFIRMEE" || to === "ANNULEE") && (from === "NOUVELLE" || from === "CONFIRMEE");
      await changeStatus(byVendeur ? agent : ctx.admin, order.id, {
        status: to,
        ...(to === "ANNULEE" ? { cancelReason: o.cancelReason } : {}),
        ...(to === "EXPEDIEE"
          ? { carrierName: o.carrierName, trackingNumber: o.trackingNumber }
          : {}),
      });
      await stamp(order.id, at, ctx.since);
      if (to === "CONFIRMEE") dates.confirmedAt = at;
      if (to === "EXPEDIEE") dates.shippedAt = at;
      if (to === "LIVREE") dates.deliveredAt = at;
      from = to;
    }
    await prisma.order.update({
      where: { id: order.id },
      data: { createdAt, ...dates, updatedAt: times.at(-1) ?? createdAt },
    });
  };
}

/**
 * Creates the demo orders that do not exist yet (looked up by their reserved number), oldest first,
 * so a second run adds nothing: no order, movement, history row or call twice.
 */
export async function seedDemoOrders(now = new Date()) {
  const orders = readDemoOrders();
  const users = await prisma.user.findMany({
    where: { username: { in: readDemoUsers().map((u) => u.username) }, isActive: true },
    select: { id: true, username: true, name: true, role: true },
  });
  const admin = users.find((u) => u.role === "ADMIN");
  const vendeurs = users
    .filter((u) => u.role === "VENDEUR")
    .sort((a, b) => a.username.localeCompare(b.username));
  if (!admin || vendeurs.length === 0)
    throw new Error("demo orders need the demo admin and vendeurs (seedDemoUsers first)");
  const variants = await prisma.variant.findMany({
    where: { sku: { startsWith: "DEMO-" } },
    select: { id: true, sku: true },
  });
  const settings = await prisma.setting.findUnique({ where: { key: "orders" } });
  const ctx: Ctx = {
    // Rows stamped "now" by the services are told apart from backdated ones by this instant.
    since: new Date(Date.now() - 1000),
    prefix: (settings?.value as { numberPrefix?: string } | null)?.numberPrefix ?? "AP",
    admin,
    vendeurs,
    byUsername: new Map(users.map((u) => [u.username, u])),
    variantIds: new Map(variants.map((v) => [v.sku, v.id])),
  };

  let created = 0;
  const pending: DemoOrder[] = [];
  for (const o of orders) {
    if (
      !(await prisma.order.findFirst({
        where: { number: { endsWith: demoSuffix(o.key) } },
        select: { id: true },
      }))
    )
      pending.push(o);
  }
  // Oldest first, so stock moves in the order it would have in the shop.
  pending.sort((a, b) => baseTime(a, now) - baseTime(b, now));
  // All web orders are placed before any is backdated: the duplicate check (same phone, same items
  // within the window) then sees the pair the data sets up, as it would have on the day.
  const histories: (() => Promise<void>)[] = [];
  for (const o of pending) {
    if (o.source === "WEB") histories.push(await placeWebOrder(o, ctx, now));
    else await seedShopSale(o, ctx, now);
    created++;
  }
  for (const run of histories) await run();
  return { created, existing: orders.length - created };
}
