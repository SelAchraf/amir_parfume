/**
 * Idempotent seed. Reads prisma/seeds/*.json.
 * - Reference data (wilaya and commune names, attributes, notes) is refreshed on every run.
 * - Anything the owner edits in the admin (fees, categories, brands, pages, settings) is created once
 *   and never overwritten by a later seed.
 * - Demo products, demo staff (demo.*) and demo orders only when SEED_DEMO=true, never in production
 *   (D-026, D-065). Demo accounts take SEED_DEMO_PASSWORD.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { prisma } from "../src/lib/prisma.js";
import { hashPassword } from "../src/lib/password.js";
import type { Concentration, Gender, NoteLayer, Prisma, SizeUnit } from "../src/generated/prisma/client.js";
import { mlOf } from "../src/lib/decant.js";
import { cloudinarySettings, isSeedPicture } from "../src/lib/cloudinary-config.js";
import { seedImage } from "./lib/seed-images.js";
import { demoConfig, seedDemoOrders, seedDemoUsers, type SeedEnv } from "./lib/demo-seed.js";

const read = <T>(name: string): T =>
  JSON.parse(readFileSync(resolve(import.meta.dirname, "seeds", name), "utf8")) as T;

type WilayaSeed = {
  code: number;
  zone: string;
  nameFr: string;
  nameAr: string;
  homeFeeDa: number;
  deskFeeDa: number;
  homeEnabled: boolean;
  deskEnabled: boolean;
  delayMinDays: number;
  delayMaxDays: number;
};
type CommuneSeed = {
  id: number;
  wilayaCode: number;
  nameFr: string;
  nameAr: string;
  postCode: string | null;
  dairaFr: string | null;
  dairaAr: string | null;
};
type CategorySeed = {
  slug: string;
  nameFr: string;
  nameAr: string;
  descriptionFr: string;
  descriptionAr: string;
  sort: number;
  image: string;
  /** D-061: Inspirés and Orientaux. Absent = false. */
  allowsInspiredBy?: boolean;
  /** The rayon page's title and description (SEO audit §4.1, D-099); set on new databases only. */
  seoTitleFr?: string;
  seoTitleAr?: string;
  seoDescFr?: string;
  seoDescAr?: string;
};
/** `logo` / `image`: path under client/public, filled by `images:fetch` (D-068). */
type BrandSeed = { slug: string; name: string; nameAr?: string; country: string; sort: number; logo?: string };
type AttributeSeed = {
  slug: string;
  nameFr: string;
  nameAr: string;
  type: "SINGLE" | "MULTI";
  isFilterable: boolean;
  sort: number;
  values: { slug: string; labelFr: string; labelAr: string }[];
};
type NoteSeed = { slug: string; nameFr: string; nameAr: string; image?: string };
type PageSeed = {
  slug: string;
  titleFr: string;
  titleAr: string;
  bodyFr: string;
  bodyAr: string;
  isPublished: boolean;
  needsReview: boolean;
};
type VariantSeed = {
  sku: string;
  concentration: Concentration | null;
  size: number;
  sizeUnit: SizeUnit;
  priceDa: number;
  compareAtDa: number | null;
  stock: number;
  barcodes: string[];
  /** D-082: SKU of the full bottle (same product) this décant is poured from. A décant has no stock of its own. */
  decantOf?: string;
  /** D-082, on a full bottle: ml in its opened bottle, set the first time only (like stock). */
  openMl?: number;
};
export type ProductSeed = {
  slug: string;
  nameFr: string;
  nameAr: string | null;
  brand: string;
  category: string;
  gender: Gender;
  descriptionFr: string;
  descriptionAr: string;
  inspiredByName: string | null;
  isNew: boolean;
  isBestSeller: boolean;
  isFeatured: boolean;
  images: string[];
  /** What the photos show, when not a bottle (« pot et sa boîte »): replaces « flacon » / « القارورة » in their alt text. */
  imageAlt?: { fr: string; ar: string };
  notes: Record<NoteLayer, string[]>;
  attributes: Record<string, string[]>;
  variants: VariantSeed[];
};

async function seedSettings() {
  const settings = read<Record<string, unknown>>("settings.json");
  for (const [key, value] of Object.entries(settings)) {
    await prisma.setting.upsert({
      where: { key },
      create: { key, value: value as object },
      update: {},
    });
  }
  return Object.keys(settings).length;
}

async function seedDelivery() {
  const { wilayas } = read<{ wilayas: WilayaSeed[] }>("delivery-rates.json");
  for (const w of wilayas) {
    const { code, nameFr, nameAr, zone: _zone, ...rates } = w;
    await prisma.wilaya.upsert({
      where: { code },
      create: { code, nameFr, nameAr, ...rates },
      update: { nameFr, nameAr },
    });
  }
  const communes = read<CommuneSeed[]>("communes.json");
  for (let i = 0; i < communes.length; i += 500) {
    await prisma.commune.createMany({ data: communes.slice(i, i + 500), skipDuplicates: true });
  }
  return { wilayas: wilayas.length, communes: communes.length };
}

/**
 * A picture uploaded by staff is always kept. A local path placed by a seed is set again on every run,
 * so a changed seed file (e.g. the owner's category pictures) replaces it. With Cloudinary
 * configured, every picture placed by a seed (a local path, or a `…/seed/<kind>/` public id, including
 * the pre-D-070 `amir/seed/`) is uploaded again, which puts it in `<CLOUDINARY_FOLDER>/seed/<kind>`
 * and moves it to that Media Library folder if an earlier run left it elsewhere.
 */
export function seedPictureReplaceable(url: string | null, publicId: string | null): boolean {
  if (!url) return true;
  // A Cloudinary picture is replaced only when a seed placed it and Cloudinary is configured to re-upload.
  if (publicId) return cloudinarySettings(process.env) !== null && isSeedPicture(publicId);
  // A local path always comes from a seed (staff uploads go to Cloudinary), so a newer seed file replaces it.
  return url.startsWith("/catalog/") || url.startsWith("/perfumes/");
}

async function seedCatalogReference() {
  for (const { image, ...data } of read<CategorySeed[]>("categories.json")) {
    const row = await prisma.category.findUnique({
      where: { slug: data.slug },
      select: { imageUrl: true, imagePublicId: true },
    });
    if (!row) {
      const img = await seedImage(image, "categories");
      await prisma.category.create({ data: { ...data, imageUrl: img.url, imagePublicId: img.publicId } });
    } else if (seedPictureReplaceable(row.imageUrl, row.imagePublicId)) {
      const img = await seedImage(image, "categories");
      await prisma.category.update({
        where: { slug: data.slug },
        data: { imageUrl: img.url, imagePublicId: img.publicId },
      });
    }
  }
  for (const { logo, ...b } of read<BrandSeed[]>("brands.json")) {
    const row = await prisma.brand.upsert({ where: { slug: b.slug }, create: b, update: {} });
    // D-088: the Arabic search name arrived after the brands; fill it once, never over the owner's.
    if (b.nameAr && row.nameAr == null) await prisma.brand.update({ where: { id: row.id }, data: { nameAr: b.nameAr } });
    if (logo && seedPictureReplaceable(row.logoUrl, row.logoPublicId)) {
      const img = await seedImage(logo, "brands");
      await prisma.brand.update({
        where: { id: row.id },
        data: { logoUrl: img.url, logoPublicId: img.publicId },
      });
    }
  }
  for (const { image, ...n } of read<NoteSeed[]>("notes.json")) {
    const row = await prisma.note.upsert({
      where: { slug: n.slug },
      create: n,
      update: { nameFr: n.nameFr, nameAr: n.nameAr },
    });
    if (image && seedPictureReplaceable(row.imageUrl, row.imagePublicId)) {
      const img = await seedImage(image, "notes");
      await prisma.note.update({
        where: { id: row.id },
        data: { imageUrl: img.url, imagePublicId: img.publicId },
      });
    }
  }
  for (const a of read<AttributeSeed[]>("attributes.json")) {
    const { values, ...attr } = a;
    const row = await prisma.attribute.upsert({
      where: { slug: a.slug },
      create: attr,
      update: {},
    });
    for (const [sort, v] of values.entries()) {
      await prisma.attributeValue.upsert({
        where: { attributeId_slug: { attributeId: row.id, slug: v.slug } },
        create: { ...v, sort, attributeId: row.id },
        update: {},
      });
    }
  }
}

async function seedPages() {
  const pages = read<PageSeed[]>("pages.json");
  for (const p of pages)
    await prisma.page.upsert({ where: { slug: p.slug }, create: p, update: {} });
  return pages.length;
}

async function seedSuperAdmin(env: NodeJS.ProcessEnv) {
  const {
    SUPERADMIN_USERNAME: username,
    SUPERADMIN_EMAIL: email,
    SUPERADMIN_PASSWORD: password,
    SUPERADMIN_NAME: name = "Propriétaire",
  } = env;
  const existing = await prisma.user.count({ where: { role: "SUPER_ADMIN" } });
  if (existing > 0) return "exists";
  if (!username || !password) return "skipped (SUPERADMIN_USERNAME / SUPERADMIN_PASSWORD not set)";
  if (password.length < 12) throw new Error("SUPERADMIN_PASSWORD must be at least 12 characters");
  await prisma.user.create({
    data: {
      username: username.trim().toLowerCase(),
      name,
      email: email ? email.toLowerCase() : null,
      role: "SUPER_ADMIN",
      passwordHash: await hashPassword(password),
    },
  });
  return `created ${username}`;
}

/**
 * D-082 demo décants. A bottle's pool gets its `openMl` once, before any ml has moved (a re-seed
 * never resets it under orders or an opening done in the admin). A size that becomes a décant on a
 * database seeded before D-082 hands its open reservations to the bottle's pool (`reservedMl`) and
 * its leftover unit stock goes to 0, each with a movement, so open demo orders still balance.
 */
async function seedDecants(tx: Prisma.TransactionClient, p: ProductSeed, ids: Map<string, string>) {
  const NOTE = "Passage en décant (démo)";
  for (const v of p.variants) {
    if (v.openMl === undefined) continue;
    const id = ids.get(v.sku);
    if (!id) throw new Error(`${v.sku}: not seeded`);
    const moved = await tx.stockMovement.count({ where: { quantityMl: { not: null }, OR: [{ variantId: id }, { variant: { decantSourceId: id } }] } });
    const bottle = await tx.variant.findUniqueOrThrow({ where: { id } });
    if (moved === 0 && bottle.openMl === 0 && v.openMl > 0) {
      await tx.variant.update({ where: { id }, data: { openMl: v.openMl } });
      await tx.stockMovement.create({ data: { variantId: id, delta: 0, quantityMl: v.openMl, reason: "OUVERTURE_FLACON", note: "Flacon ouvert (démo)" } });
    }
  }
  for (const v of p.variants) {
    if (!v.decantOf) continue;
    const id = ids.get(v.sku);
    if (!id) throw new Error(`${v.sku}: not seeded`);
    const sourceId = ids.get(v.decantOf);
    if (!sourceId) throw new Error(`${v.sku}: décant of unknown ${v.decantOf}`);
    const d = await tx.variant.findUniqueOrThrow({ where: { id } });
    if (d.decantSourceId === sourceId) continue;
    if (d.reserved > 0) {
      const ml = d.reserved * mlOf(d.size);
      const ok = await tx.$executeRaw`UPDATE "variants" SET "reservedMl" = "reservedMl" + ${ml} WHERE "id" = ${sourceId} AND "openMl" - "reservedMl" >= ${ml}`;
      if (ok !== 1) throw new Error(`${v.sku}: the opened bottle cannot hold the ${ml} ml its open orders reserve`);
      await tx.stockMovement.createMany({
        data: [
          { variantId: id, delta: -d.reserved, reason: "LIBERATION", note: NOTE },
          { variantId: id, delta: d.reserved, quantityMl: ml, reason: "RESERVATION", note: NOTE },
        ],
      });
    }
    if (d.stock > 0) await tx.stockMovement.create({ data: { variantId: id, delta: -d.stock, reason: "INVENTAIRE", note: NOTE } });
    await tx.variant.update({ where: { id }, data: { decantSourceId: sourceId, stock: 0, reserved: 0 } });
  }
}

async function seedDemoProducts() {
  const { products } = read<{ products: ProductSeed[] }>("demo-products.json");
  const [categories, brands, notes, values] = await Promise.all([
    prisma.category.findMany({ select: { id: true, slug: true } }),
    prisma.brand.findMany({ select: { id: true, slug: true } }),
    prisma.note.findMany({ select: { id: true, slug: true } }),
    prisma.attributeValue.findMany({
      select: { id: true, slug: true, attribute: { select: { slug: true } } },
    }),
  ]);
  const id = (list: { id: string; slug: string }[], slug: string, kind: string) => {
    const hit = list.find((x) => x.slug === slug);
    if (!hit) throw new Error(`Unknown ${kind} "${slug}"`);
    return hit.id;
  };
  const valueId = (attr: string, slug: string) => {
    const hit = values.find((v) => v.attribute.slug === attr && v.slug === slug);
    if (!hit) throw new Error(`Unknown attribute value ${attr}/${slug}`);
    return hit.id;
  };

  for (const p of products) {
    const images = await Promise.all(p.images.map((f) => seedImage(f, "products")));
    await prisma.$transaction(async (tx) => {
      const base = {
        nameFr: p.nameFr,
        nameAr: p.nameAr,
        gender: p.gender,
        status: "ACTIVE" as const,
        categoryId: id(categories, p.category, "category"),
        brandId: id(brands, p.brand, "brand"),
        descriptionFr: p.descriptionFr,
        descriptionAr: p.descriptionAr,
        inspiredByName: p.inspiredByName,
        isNew: p.isNew,
        isBestSeller: p.isBestSeller,
        isFeatured: p.isFeatured,
      };
      const product = await tx.product.upsert({
        where: { slug: p.slug },
        create: { slug: p.slug, ...base },
        update: base,
      });

      // Demo-only children are rebuilt each run so the JSON stays the single source.
      await tx.productImage.deleteMany({ where: { productId: product.id } });
      await tx.productImage.createMany({
        data: images.map((img, sort) => ({
          productId: product.id,
          url: img.url,
          publicId: img.publicId,
          width: img.width,
          height: img.height,
          sort,
          // Bare file names are the placeholders in perfumes/; others are the brand's own photos (D-069).
          altFr: p.images[sort]?.includes("/")
            ? `${p.nameFr}, ${p.imageAlt?.fr ?? "flacon"}`
            : `${p.nameFr}, flacon (visuel provisoire)`,
          altAr: p.images[sort]?.includes("/")
            ? `${p.nameAr ?? p.nameFr}، ${p.imageAlt?.ar ?? "القارورة"}`
            : `${p.nameAr ?? p.nameFr}، صورة مؤقتة`,
        })),
      });
      await tx.productNote.deleteMany({ where: { productId: product.id } });
      await tx.productNote.createMany({
        data: (Object.entries(p.notes) as [NoteLayer, string[]][]).flatMap(([layer, slugs]) =>
          slugs.map((slug, sort) => ({
            productId: product.id,
            noteId: id(notes, slug, "note"),
            layer,
            sort,
          })),
        ),
      });
      await tx.productAttributeValue.deleteMany({ where: { productId: product.id } });
      await tx.productAttributeValue.createMany({
        data: Object.entries(p.attributes).flatMap(([attr, slugs]) =>
          slugs.map((s) => ({ productId: product.id, attributeValueId: valueId(attr, s) })),
        ),
      });

      const ids = new Map<string, string>();
      for (const [sort, v] of p.variants.entries()) {
        // Stock is set once: after that it moves only through orders and adjustments (D-029),
        // so a second seed never resets it under the demo orders. A décant has none (D-082).
        const { barcodes, stock, decantOf, openMl: _ml, ...vData } = v;
        const variant = await tx.variant.upsert({
          where: { sku: v.sku },
          create: { ...vData, stock: decantOf ? 0 : stock, productId: product.id, sort },
          update: { ...vData, sort },
        });
        ids.set(v.sku, variant.id);
        for (const code of barcodes) {
          await tx.barcode.upsert({
            where: { code },
            create: { code, variantId: variant.id },
            update: { variantId: variant.id },
          });
        }
      }
      await seedDecants(tx, p, ids);
      for (const v of p.variants) {
        if (v.decantOf) continue; // a décant's movements count décants, not stock (D-082)
        const variant = await tx.variant.findUniqueOrThrow({ where: { sku: v.sku } });
        // Opening balance: the movements of a demo variant add up to its stock (« Stock » history).
        const ledger = await tx.stockMovement.aggregate({
          where: { variantId: variant.id, reason: { notIn: ["RESERVATION", "LIBERATION"] } },
          _sum: { delta: true },
        });
        const gap = variant.stock - (ledger._sum.delta ?? 0);
        if (gap !== 0) {
          await tx.stockMovement.create({
            data: {
              variantId: variant.id,
              delta: gap,
              reason: "RECEPTION",
              note: "Stock initial (démo)",
            },
          });
        }
      }
    });
  }
  return products.length;
}

/** The whole seed; `env` is read once so tests can run it with SEED_DEMO on or off. */
export async function runSeed(env: SeedEnv & NodeJS.ProcessEnv = process.env) {
  const demo = demoConfig(env); // fails before anything is written
  const started = Date.now();
  console.warn("settings:", await seedSettings());
  console.warn("delivery:", await seedDelivery());
  await seedCatalogReference();
  console.warn("catalog reference: ok");
  console.warn("pages:", await seedPages());
  console.warn("super-admin:", await seedSuperAdmin(env));
  if (demo.enabled) {
    console.warn("demo products:", await seedDemoProducts());
    console.warn("demo users:", await seedDemoUsers(demo.password));
    console.warn("demo orders:", await seedDemoOrders());
  } else console.warn("demo data: skipped (set SEED_DEMO=true and SEED_DEMO_PASSWORD)");
  console.warn(`done in ${Date.now() - started} ms`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  runSeed()
    .catch((err: unknown) => {
      console.error(err instanceof Error ? err.message : err);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
