import { prisma } from "../lib/prisma.js";

/** Small public catalogue: 3 active products (one promo, one out of stock), 1 draft, wilaya 16 + 1 commune. */
export async function seedStore() {
  const cat = await prisma.category.create({ data: { slug: "orientaux", nameFr: "Orientaux", nameAr: "شرقي", allowsInspiredBy: true } });
  const niche = await prisma.category.create({ data: { slug: "niche", nameFr: "Niche", nameAr: "نيش" } });
  const lattafa = await prisma.brand.create({ data: { slug: "lattafa", name: "Lattafa" } });
  const creed = await prisma.brand.create({ data: { slug: "creed", name: "Creed" } });
  const famille = await prisma.attribute.create({
    data: { slug: "famille", nameFr: "Famille", nameAr: "العائلة", type: "MULTI", values: { create: [{ slug: "ambre", labelFr: "Ambré", labelAr: "عنبري" }, { slug: "frais", labelFr: "Frais", labelAr: "منعش" }] } },
    include: { values: true },
  });
  const ambre = famille.values.find((v) => v.slug === "ambre")!;
  const frais = famille.values.find((v) => v.slug === "frais")!;
  const oud = await prisma.note.create({ data: { slug: "oud", nameFr: "Oud", nameAr: "عود" } });

  const khamrah = await prisma.product.create({
    data: {
      slug: "lattafa-khamrah", nameFr: "Khamrah", nameAr: "خمرة", gender: "MIXTE", status: "ACTIVE", categoryId: cat.id, brandId: lattafa.id, isFeatured: true, isBestSeller: true,
      variants: { create: [{ sku: "KH-100", concentration: "EDP", size: 100, priceDa: 6900, stock: 5 }, { sku: "KH-10", concentration: "EDP", size: 10, priceDa: 1200, stock: 1 }] },
      attributes: { create: [{ attributeValueId: ambre.id }] },
      notes: { create: [{ noteId: oud.id, layer: "BASE" }] },
    },
    include: { variants: true },
  });
  const asad = await prisma.product.create({
    data: {
      slug: "lattafa-asad", nameFr: "Asad", gender: "HOMME", status: "ACTIVE", categoryId: cat.id, brandId: lattafa.id, inspiredByName: "Sauvage Elixir — Dior",
      variants: { create: [{ sku: "AS-100", concentration: "EDP", size: 100, priceDa: 4800, compareAtDa: 5600, stock: 3 }] },
      attributes: { create: [{ attributeValueId: frais.id }] },
    },
    include: { variants: true },
  });
  const aventus = await prisma.product.create({
    data: {
      slug: "creed-aventus", nameFr: "Aventus", gender: "HOMME", status: "ACTIVE", categoryId: niche.id, brandId: creed.id,
      variants: { create: [{ sku: "AV-100", concentration: "EDP", size: 100, priceDa: 58000, stock: 0 }] },
      attributes: { create: [{ attributeValueId: frais.id }] },
    },
    include: { variants: true },
  });
  await prisma.product.create({
    data: { slug: "brouillon", nameFr: "Brouillon", gender: "FEMME", status: "DRAFT", categoryId: cat.id, brandId: lattafa.id, variants: { create: [{ sku: "DR-1", size: 50, priceDa: 1000, stock: 9 }] } },
  });
  await prisma.wilaya.create({ data: { code: 16, nameFr: "Alger", nameAr: "الجزائر", homeFeeDa: 400, deskFeeDa: 250, delayMinDays: 1, delayMaxDays: 2 } });
  await prisma.wilaya.create({ data: { code: 11, nameFr: "Tamanrasset", nameAr: "تمنراست", homeFeeDa: 1500, deskFeeDa: 1000, homeEnabled: false } });
  await prisma.commune.create({ data: { id: 582, wilayaCode: 16, nameFr: "Mohammadia", nameAr: "المحمدية" } });
  await prisma.commune.create({ data: { id: 900, wilayaCode: 11, nameFr: "Tamanrasset", nameAr: "تمنراست" } });
  await prisma.setting.create({ data: { key: "orders", value: { duplicateWindowMinutes: 30, numberPrefix: "AP" } } });
  await prisma.setting.create({ data: { key: "store", value: { name: "Amir Parfume" } } });
  return { khamrah, asad, aventus };
}
