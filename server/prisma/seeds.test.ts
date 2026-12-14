import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { v2 as cloudinary } from "cloudinary";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { lineTotal, sumDa } from "../src/lib/money.js";
import { verifyPassword } from "../src/lib/password.js";
import { prisma } from "../src/lib/prisma.js";
import { resetDb } from "../src/test/db.js";
import { demoConfig, demoSuffix, readDemoOrders, readDemoUsers } from "./lib/demo-seed.js";
import { runSeed } from "./seed.js";

const read = <T>(name: string): T =>
  JSON.parse(readFileSync(resolve(import.meta.dirname, "seeds", name), "utf8")) as T;

type Wilaya = {
  code: number;
  homeFeeDa: number;
  deskFeeDa: number;
  delayMinDays: number;
  delayMaxDays: number;
};
type Commune = { id: number; wilayaCode: number; nameFr: string; nameAr: string };
type Variant = {
  sku: string;
  concentration: string | null;
  size: number;
  sizeUnit: string;
  decantOf?: string;
  openMl?: number;
  priceDa: number;
  compareAtDa: number | null;
  stock: number;
  barcodes: string[];
};
type Product = {
  slug: string;
  brand: string;
  category: string;
  gender: string;
  inspiredByName?: string | null;
  notes: Record<string, string[]>;
  attributes: Record<string, string[]>;
  variants: Variant[];
  images: string[];
  imageAlt?: { fr: string; ar: string };
};

const { wilayas } = read<{ wilayas: Wilaya[] }>("delivery-rates.json");
const communes = read<Commune[]>("communes.json");
const { products } = read<{ products: Product[] }>("demo-products.json");
const slugs = (f: string) => new Set(read<{ slug: string }[]>(f).map((x) => x.slug));
const categories = slugs("categories.json");
const brands = slugs("brands.json");
const notes = slugs("notes.json");
const attributes = read<{ slug: string; values: { slug: string }[] }[]>("attributes.json");

const isEan13 = (code: string) => {
  if (!/^\d{13}$/.test(code)) return false;
  const sum = [...code.slice(0, 12)].reduce((s, c, i) => s + Number(c) * (i % 2 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === Number(code[12]);
};

describe("delivery seed", () => {
  it("has exactly the 69 official wilayas, numbered 1..69", () => {
    expect(wilayas.map((w) => w.code)).toEqual(Array.from({ length: 69 }, (_, i) => i + 1));
  });
  it("has integer fees and coherent delays", () => {
    for (const w of wilayas) {
      expect(Number.isInteger(w.homeFeeDa) && Number.isInteger(w.deskFeeDa)).toBe(true);
      expect(w.delayMinDays).toBeLessThanOrEqual(w.delayMaxDays);
    }
  });
  it("has 1541 unique communes, each in a known wilaya, every wilaya non-empty", () => {
    expect(communes).toHaveLength(1541);
    expect(new Set(communes.map((c) => c.id)).size).toBe(1541);
    for (const c of communes) {
      expect(c.wilayaCode).toBeGreaterThanOrEqual(1);
      expect(c.wilayaCode).toBeLessThanOrEqual(69);
    }
    expect(new Set(communes.map((c) => c.wilayaCode)).size).toBe(69);
  });
  // Tatweel and presentation forms (« تــيـــت », « ﻭﺍﺭﻳﺯﺍﻥ ») defeat search and are missing from the
  // Arabic font subsets (D-097): every Arabic name in the seeds is plain letters, single-spaced.
  it("writes every Arabic name with plain letters", () => {
    const odd = /[\u0640\uFB50-\uFDFF\uFE70-\uFEFF]|\s{2}|^\s|\s$/;
    const files = ["communes.json", "delivery-rates.json", "categories.json", "brands.json", "notes.json", "attributes.json"];
    const bad: string[] = [];
    const walk = (v: unknown, at: string) => {
      if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${at}[${i}]`));
      else if (v && typeof v === "object")
        for (const [k, x] of Object.entries(v)) {
          if (k.endsWith("Ar") && typeof x === "string" && odd.test(x)) bad.push(`${at}.${k}: ${x}`);
          walk(x, `${at}.${k}`);
        }
    };
    for (const f of files) walk(read<unknown>(f), f);
    expect(bad).toEqual([]);
  });
  it("contains the store's commune (Mohammadia, Alger)", () => {
    expect(communes.find((c) => c.id === 582)).toMatchObject({
      wilayaCode: 16,
      nameFr: "Mohammadia",
    });
  });
});

describe("categories seed: SEO texts (SEO audit §4.1, D-099)", () => {
  const rows = read<{ slug: string; seoTitleFr?: string; seoTitleAr?: string; seoDescFr?: string; seoDescAr?: string }[]>("categories.json");
  it("gives every rayon a title of at most 60 characters and a description of at most 155, in French and Arabic", () => {
    for (const r of rows) {
      for (const t of [r.seoTitleFr, r.seoTitleAr]) {
        expect([...(t ?? "")].length, `${r.slug} title`).toBeGreaterThan(10);
        expect([...(t ?? "")].length, `${r.slug} title`).toBeLessThanOrEqual(60);
      }
      for (const d of [r.seoDescFr, r.seoDescAr]) {
        expect([...(d ?? "")].length, `${r.slug} description`).toBeGreaterThan(40);
        expect([...(d ?? "")].length, `${r.slug} description`).toBeLessThanOrEqual(155);
      }
    }
  });
});

describe("categories seed (D-061)", () => {
  const rows = read<{ slug: string; allowsInspiredBy?: boolean }[]>("categories.json");
  it("allows « Inspiré de » for Inspirés and Orientaux only", () => {
    expect(
      rows
        .filter((c) => c.allowsInspiredBy)
        .map((c) => c.slug)
        .sort(),
    ).toEqual(["inspires", "orientaux"]);
  });
  it("gives « Inspiré de » to demo products of those categories only", () => {
    const allowed = new Set(rows.filter((c) => c.allowsInspiredBy).map((c) => c.slug));
    for (const p of products)
      if (p.inspiredByName) expect(allowed.has(p.category), p.slug).toBe(true);
  });
});

describe("demo products seed", () => {
  it("references only known categories, brands, notes and attribute values", () => {
    for (const p of products) {
      expect(categories, p.slug).toContain(p.category);
      expect(brands, p.slug).toContain(p.brand);
      for (const list of Object.values(p.notes))
        for (const n of list) expect(notes, `${p.slug} note`).toContain(n);
      for (const [attr, vals] of Object.entries(p.attributes)) {
        const def = attributes.find((a) => a.slug === attr);
        expect(def, `${p.slug} attribute ${attr}`).toBeDefined();
        for (const v of vals) expect(def?.values.map((x) => x.slug)).toContain(v);
      }
    }
  });
  it("covers every gender and every concentration", () => {
    expect(new Set(products.map((p) => p.gender))).toEqual(new Set(["HOMME", "FEMME", "MIXTE"]));
    const conc = new Set(products.flatMap((p) => p.variants.map((v) => v.concentration)));
    for (const c of ["EXTRAIT", "PARFUM", "EDP", "EDT", "EDC", "HUILE", "BRUME", null])
      expect(conc).toContain(c);
  });
  it("uses integer prices, DEMO- SKUs, valid unique EAN-13 barcodes; null concentration only for bakhoor", () => {
    const codes: string[] = [];
    for (const p of products)
      for (const v of p.variants) {
        expect(v.sku.startsWith("DEMO-")).toBe(true);
        expect(Number.isInteger(v.priceDa) && v.priceDa > 0).toBe(true);
        if (v.compareAtDa != null) expect(v.compareAtDa).toBeGreaterThan(v.priceDa);
        if (v.concentration === null) expect(p.category).toBe("bakhoor");
        if (p.category === "bakhoor") expect(v.sizeUnit).toBe("G");
        for (const b of v.barcodes) expect(isEan13(b), b).toBe(true);
        codes.push(...v.barcodes);
      }
    expect(new Set(codes).size).toBe(codes.length);
  });
  it("gives a photo description in both languages, only to products that have photos", () => {
    const described = products.filter((p) => p.imageAlt);
    expect(described.map((p) => p.slug)).toContain("ard-al-zaafaran-bakhoor-dirham");
    for (const p of described) {
      expect(p.images.length, p.slug).toBeGreaterThan(0);
      expect(p.imageAlt!.fr.trim(), p.slug).not.toBe("");
      expect(p.imageAlt!.ar, p.slug).toMatch(/[\u0600-\u06FF]/);
    }
  });
  it("pours each décant from a larger full bottle of the same product, in ml, same concentration (D-082)", () => {
    const decants = products.flatMap((p) => p.variants.filter((v) => v.decantOf).map((v) => ({ p, v })));
    expect(decants.length).toBeGreaterThanOrEqual(7);
    for (const { p, v } of decants) {
      const src = p.variants.find((x) => x.sku === v.decantOf);
      expect(src, `${v.sku}: source in the same product`).toBeDefined();
      expect(src!.decantOf, `${v.sku}: the source is not itself a décant`).toBeUndefined();
      expect(v.sizeUnit, v.sku).toBe("ML");
      expect(src!.sizeUnit, v.sku).toBe("ML");
      expect(Number.isInteger(v.size), v.sku).toBe(true);
      expect(v.size, v.sku).toBeLessThan(src!.size);
      expect(v.concentration, v.sku).toBe(src!.concentration);
      expect(v.stock, `${v.sku}: no stock of its own`).toBe(0);
      expect(v.openMl, `${v.sku}: a décant has no pool`).toBeUndefined();
    }
    for (const p of products) for (const v of p.variants) if (v.openMl !== undefined) expect(Number.isInteger(v.openMl) && v.openMl >= 0, v.sku).toBe(true);
  });
  it("has unique slugs", () =>
    expect(new Set(products.map((p) => p.slug)).size).toBe(products.length));
});

describe("demo users and orders data (D-065)", () => {
  const users = readDemoUsers();
  const orders = readDemoOrders();
  const skus = new Set(products.flatMap((p) => p.variants.map((v) => v.sku)));

  it("has one admin and four vendeurs, demo.* usernames, example.com emails, no password", () => {
    expect(users.map((u) => u.role).sort()).toEqual([
      "ADMIN",
      "VENDEUR",
      "VENDEUR",
      "VENDEUR",
      "VENDEUR",
    ]);
    for (const u of users) {
      expect(u.username).toMatch(/^demo\.[a-z0-9._-]+$/);
      expect(u).not.toHaveProperty("password");
    }
  });
  it("covers every status, both sources and delivery modes, only demo SKUs and no price", () => {
    expect(new Set(orders.map((o) => o.status))).toEqual(
      new Set(["NOUVELLE", "CONFIRMEE", "PREPAREE", "EXPEDIEE", "LIVREE", "RETOURNEE", "ANNULEE"]),
    );
    expect(orders.filter((o) => o.source === "WEB").length).toBeGreaterThanOrEqual(25);
    expect(orders.filter((o) => o.source === "BOUTIQUE").length).toBeGreaterThanOrEqual(8);
    const modes = new Set(orders.flatMap((o) => (o.source === "WEB" ? [o.deliveryMode] : [])));
    expect(modes).toEqual(new Set(["HOME", "DESK"]));
    for (const o of orders)
      for (const i of o.items) expect(skus, `order ${o.key}`).toContain(i.sku);
    // Money rule: the JSON holds no amount at all; the seed computes them through the services.
    expect(JSON.stringify(orders)).not.toMatch(/Da"|price|total|fee/i);
  });
  it("uses known communes of the order's wilaya", () => {
    for (const o of orders) {
      if (o.source !== "WEB") continue;
      expect(communes.find((c) => c.id === o.communeId)?.wilayaCode, `order ${o.key}`).toBe(
        o.wilayaCode,
      );
    }
  });
});

describe("demo seed guard", () => {
  it("is off unless SEED_DEMO=true", () => {
    expect(demoConfig({})).toEqual({ enabled: false });
    expect(demoConfig({ SEED_DEMO: "false", SEED_DEMO_PASSWORD: "demo-password-2026" })).toEqual({
      enabled: false,
    });
  });
  it("refuses production, a missing password and a weak one", () => {
    expect(() =>
      demoConfig({
        SEED_DEMO: "true",
        NODE_ENV: "production",
        SEED_DEMO_PASSWORD: "demo-password-2026",
      }),
    ).toThrow(/production/);
    expect(() => demoConfig({ SEED_DEMO: "true" })).toThrow(/SEED_DEMO_PASSWORD/);
    expect(() => demoConfig({ SEED_DEMO: "true", SEED_DEMO_PASSWORD: "short-1" })).toThrow(
      /too weak/,
    );
    expect(() => demoConfig({ SEED_DEMO: "true", SEED_DEMO_PASSWORD: "no-digits-at-all" })).toThrow(
      /too weak/,
    );
    expect(demoConfig({ SEED_DEMO: "true", SEED_DEMO_PASSWORD: "demo-password-2026" })).toEqual({
      enabled: true,
      password: "demo-password-2026",
    });
  });
});

describe("demo seed in the database (D-065)", () => {
  const SEED = 120_000;
  const demoEnv = { NODE_ENV: "test", SEED_DEMO: "true", SEED_DEMO_PASSWORD: "demo-password-2026" };
  const counts = async () => ({
    users: await prisma.user.count({ where: { username: { startsWith: "demo." } } }),
    orders: await prisma.order.count(),
    items: await prisma.orderItem.count(),
    events: await prisma.orderStatusEvent.count(),
    calls: await prisma.callAttempt.count(),
    movements: await prisma.stockMovement.count(),
    audit: await prisma.auditLog.count(),
    stock: (await prisma.variant.aggregate({ _sum: { stock: true, reserved: true } }))._sum,
  });

  beforeAll(async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await resetDb();
  });
  afterAll(() => vi.restoreAllMocks());

  it(
    "loads no demo data without SEED_DEMO=true, and refuses before writing in production",
    async () => {
      await runSeed({ NODE_ENV: "test" });
      expect(await prisma.variant.count({ where: { sku: { startsWith: "DEMO-" } } })).toBe(0);
      expect(await prisma.user.count()).toBe(0);
      expect(await prisma.order.count()).toBe(0);
      await expect(runSeed({ ...demoEnv, NODE_ENV: "production" })).rejects.toThrow(/production/);
      expect(await prisma.user.count()).toBe(0);
    },
    SEED,
  );

  it(
    "fills brand logos and note images once, and keeps a picture uploaded by staff (D-068)",
    async () => {
      await runSeed({ NODE_ENV: "test" });
      expect(await prisma.brand.findUniqueOrThrow({ where: { slug: "dior" } })).toMatchObject({
        logoUrl: "/catalog/brands/dior.svg",
        logoPublicId: null,
      });
      // A logo supplied by the owner is seeded like the downloaded ones.
      expect(await prisma.brand.findUniqueOrThrow({ where: { slug: "ard-al-zaafaran" } })).toMatchObject({
        logoUrl: "/catalog/brands/ard-al-zaafaran.jpg",
        logoPublicId: null,
      });
      expect((await prisma.note.findUniqueOrThrow({ where: { slug: "oud" } })).imageUrl).toBe(
        "/catalog/notes/oud.jpg",
      );
      const staff = "https://res.cloudinary.com/demo/image/upload/amir/brands/creed.png";
      await prisma.brand.update({ where: { slug: "creed" }, data: { logoUrl: staff } });
      await prisma.note.update({ where: { slug: "rose" }, data: { imageUrl: null } });
      // A placeholder left by an older seed is replaced by the current seed file, even without Cloudinary.
      await prisma.category.update({ where: { slug: "orientaux" }, data: { imageUrl: "/perfumes/b2.png" } });
      await runSeed({ NODE_ENV: "test" });
      expect((await prisma.category.findUniqueOrThrow({ where: { slug: "orientaux" } })).imageUrl).toBe(
        "/catalog/categories/orientaux.jpg",
      );
      expect((await prisma.brand.findUniqueOrThrow({ where: { slug: "creed" } })).logoUrl).toBe(staff);
      expect((await prisma.note.findUniqueOrThrow({ where: { slug: "rose" } })).imageUrl).toBe(
        "/catalog/notes/rose.jpg",
      );
    },
    SEED,
  );

  it(
    "with Cloudinary, moves the local seed pictures there and still keeps staff uploads (D-068)",
    async () => {
      const upload = vi.spyOn(cloudinary.uploader, "upload").mockImplementation((async (
        _file: string,
        opts?: { public_id?: string },
      ) => ({
        secure_url: `https://res.cloudinary.com/demo/image/upload/${opts?.public_id}`,
        public_id: opts?.public_id,
        width: 800,
        height: 600,
        // Dynamic-folder account where an earlier run left the file in Home ("").
        asset_folder: "",
      })) as unknown as typeof cloudinary.uploader.upload);
      const move = vi
        .spyOn(cloudinary.api, "update")
        .mockResolvedValue({} as Awaited<ReturnType<typeof cloudinary.api.update>>);
      // A picture from a seed run before D-070 (old « amir/seed/ » folder) is moved too.
      await prisma.note.update({
        where: { slug: "rose" },
        data: { imageUrl: "https://res.cloudinary.com/demo/image/upload/amir/seed/notes/rose", imagePublicId: "amir/seed/notes/rose" },
      });
      const cloud = {
        CLOUDINARY_CLOUD_NAME: "demo",
        CLOUDINARY_API_KEY: "key",
        CLOUDINARY_API_SECRET: "secret",
        CLOUDINARY_FOLDER: "amir_parfume",
      };
      Object.assign(process.env, cloud);
      try {
        await runSeed({ NODE_ENV: "test" });
      } finally {
        for (const k of Object.keys(cloud)) Reflect.deleteProperty(process.env, k);
      }
      expect(await prisma.brand.findUniqueOrThrow({ where: { slug: "dior" } })).toMatchObject({
        logoUrl: "https://res.cloudinary.com/demo/image/upload/amir_parfume/seed/brands/dior",
        logoPublicId: "amir_parfume/seed/brands/dior",
      });
      expect((await prisma.note.findUniqueOrThrow({ where: { slug: "oud" } })).imagePublicId).toBe(
        "amir_parfume/seed/notes/oud",
      );
      expect((await prisma.note.findUniqueOrThrow({ where: { slug: "rose" } })).imagePublicId).toBe(
        "amir_parfume/seed/notes/rose",
      );
      expect(
        (await prisma.category.findUniqueOrThrow({ where: { slug: "orientaux" } })).imagePublicId,
      ).toBe("amir_parfume/seed/categories/orientaux");
      // creed carries a staff upload from the previous test
      expect((await prisma.brand.findUniqueOrThrow({ where: { slug: "creed" } })).logoUrl).toBe(
        "https://res.cloudinary.com/demo/image/upload/amir/brands/creed.png",
      );
      expect(upload).not.toHaveBeenCalledWith(expect.stringMatching(/creed\.svg$/), expect.anything());
      expect(upload).toHaveBeenCalledWith(
        expect.stringMatching(/dior\.svg$/),
        expect.objectContaining({ public_id: "amir_parfume/seed/brands/dior", asset_folder: "amir_parfume/seed/brands" }),
      );
      expect(move).toHaveBeenCalledWith("amir_parfume/seed/brands/dior", { asset_folder: "amir_parfume/seed/brands" });
      move.mockRestore();
      upload.mockRestore();
    },
    SEED,
  );

  it(
    "creates the demo staff and orders once: a second run changes nothing",
    async () => {
      const owner = await prisma.user.create({
        data: { username: "owner", name: "Owner", role: "SUPER_ADMIN", passwordHash: "untouched" },
      });
      await runSeed(demoEnv);
      const first = await counts();
      expect(first.users).toBe(5);
      const vendeur = await prisma.user.findUniqueOrThrow({ where: { username: "demo.yanis" } });
      expect(await verifyPassword(vendeur.passwordHash, demoEnv.SEED_DEMO_PASSWORD)).toBe(true);
      expect(first.orders).toBe(readDemoOrders().length);
      await runSeed(demoEnv);
      expect(await counts()).toEqual(first);
      expect(await prisma.user.findUniqueOrThrow({ where: { id: owner.id } })).toMatchObject({
        passwordHash: "untouched",
        role: "SUPER_ADMIN",
      });
      expect(await prisma.user.count({ where: { role: "SUPER_ADMIN" } })).toBe(1);
      // Reserved numbers, and the real counter is left where it was.
      for (const o of await prisma.order.findMany({ select: { number: true } }))
        expect(o.number).toMatch(/^AP-\d{4}-99\d{4}$/);
      expect(await prisma.orderCounter.findMany({ where: { last: { gt: 0 } } })).toEqual([]);
    },
    SEED,
  );

  it("stores the totals the app computes: catalogue prices, wilaya fee, seller discount", async () => {
    const wilayaFees = new Map(wilayas.map((w) => [w.code, w]));
    const orders = await prisma.order.findMany({
      include: { items: { include: { variant: { select: { priceDa: true } } } } },
    });
    for (const o of orders) {
      for (const i of o.items) {
        expect(i.unitPriceDa).toBe(i.variant?.priceDa);
        expect(i.lineTotalDa).toBe(lineTotal(i.unitPriceDa, i.qty));
      }
      expect(o.subtotalDa, o.number).toBe(sumDa(o.items.map((i) => i.lineTotalDa)));
      const w = o.wilayaCode ? wilayaFees.get(o.wilayaCode) : undefined;
      const fee =
        o.source === "WEB" && w ? (o.deliveryMode === "HOME" ? w.homeFeeDa : w.deskFeeDa) : 0;
      expect(o.deliveryFeeDa, o.number).toBe(fee);
      expect(o.totalDa, o.number).toBe(o.subtotalDa - o.discountDa + o.deliveryFeeDa);
    }
    expect(orders.some((o) => o.discountDa > 0)).toBe(true);
  });

  it("keeps stock equal to its movements, and reserved equal to the open web orders", async () => {
    const variants = await prisma.variant.findMany({
      where: { sku: { startsWith: "DEMO-" } },
      include: { stockMovements: true, decants: { include: { stockMovements: true } } },
    });
    const open = await prisma.orderItem.findMany({
      where: { order: { source: "WEB", status: { in: ["NOUVELLE", "CONFIRMEE", "PREPAREE"] } } },
      include: { variant: { select: { size: true } } },
    });
    const held = (r: string) => r === "RESERVATION" || r === "LIBERATION";
    const ml = (ms: { reason: string; quantityMl: number | null }[], h: boolean) =>
      ms.filter((m) => held(m.reason) === h).reduce((s, m) => s + (m.quantityMl ?? 0), 0);
    for (const v of variants) {
      if (v.decantSourceId) {
        // D-082: a décant has no stock of its own; its moves are counted on its bottle below.
        expect([v.stock, v.reserved], v.sku).toEqual([0, 0]);
        continue;
      }
      expect(v.stock, v.sku).toBe(
        v.stockMovements.filter((m) => !held(m.reason)).reduce((s, m) => s + m.delta, 0),
      );
      expect(v.reserved, v.sku).toBe(
        v.stockMovements.filter((m) => held(m.reason)).reduce((s, m) => s + m.delta, 0),
      );
      expect(v.reserved, v.sku).toBe(
        open.filter((i) => i.variantId === v.id).reduce((s, i) => s + i.qty, 0),
      );
      // The pool: its own openings and counts, plus its décants' sales and returns, in ml.
      const all = [...v.stockMovements, ...v.decants.flatMap((d) => d.stockMovements)];
      expect(v.openMl, v.sku).toBe(ml(all, false));
      expect(v.reservedMl, v.sku).toBe(ml(all, true));
      const ids = new Set(v.decants.map((d) => d.id));
      expect(v.reservedMl, v.sku).toBe(
        open.filter((i) => i.variantId && ids.has(i.variantId)).reduce((s, i) => s + i.qty * Number(i.variant!.size), 0),
      );
    }
    // The demo pools the brief describes (D-082).
    const pool = (sku: string) => variants.find((v) => v.sku === sku)!;
    expect(pool("DEMO-KHAMRAH-100")).toMatchObject({ openMl: 63, reservedMl: 30 });
    expect(pool("DEMO-SAUVAGE-EDP-100")).toMatchObject({ openMl: 8, reservedMl: 0 });
    expect(pool("DEMO-AVENTUS-100")).toMatchObject({ openMl: 0, reservedMl: 0, stock: 1 });
    expect(pool("DEMO-DIRHAM-100")).toMatchObject({ openMl: 40, reservedMl: 20 });
  });

  it("writes a dated history by demo staff, calls on web orders, and flags the duplicate pair", async () => {
    const orders = await prisma.order.findMany({
      include: { statusEvents: { orderBy: { createdAt: "asc" } }, callAttempts: true },
    });
    const now = Date.now();
    for (const o of orders) {
      expect(o.statusEvents.at(-1)?.toStatus, o.number).toBe(o.status);
      expect(o.createdAt.getTime()).toBeLessThan(now);
      expect(o.createdAt.getTime()).toBeGreaterThan(now - 31 * 86_400_000);
      for (const e of o.statusEvents)
        expect(e.createdAt.getTime()).toBeGreaterThanOrEqual(o.createdAt.getTime());
      if (o.source === "BOUTIQUE") expect(o.sellerId).not.toBeNull();
    }
    expect(orders.filter((o) => o.isFlaggedDuplicate)).toHaveLength(1);
    expect(orders.flatMap((o) => o.callAttempts).length).toBeGreaterThan(5);
    const staff = new Set(
      (await prisma.user.findMany({ where: { username: { startsWith: "demo." } } })).map(
        (u) => u.id,
      ),
    );
    for (const e of orders.flatMap((o) => o.statusEvents))
      if (e.userId) expect(staff).toContain(e.userId);
    expect(orders.filter((o) => o.status === "ANNULEE").every((o) => o.cancelReason)).toBe(true);
    expect(
      orders
        .filter((o) => o.status === "EXPEDIEE" || o.status === "LIVREE")
        .filter((o) => o.source === "WEB")
        .every((o) => o.carrierName && o.trackingNumber),
    ).toBe(true);
    expect(demoSuffix(7)).toBe("-990007");
  });
});
