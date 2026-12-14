import { describe, expect, it } from "vitest";
import fr from "~/lib/i18n/locales/fr.json";
import ar from "~/lib/i18n/locales/ar.json";
import { createI18n } from "~/lib/i18n";
import type { Settings, Tracked } from "~/types/store";
import { buildOrderPdfData, pdfFileName, PDF_STRINGS } from "./order-pdf-data";
import { unusedKeys } from "~/lib/i18n/key-usage.test-util";

const shop: NonNullable<Settings["store"]> = {
  name: "Amir Parfume", nameAr: "أمير بارفيوم", addressFr: "Cité 200 logements, Mohammadia, Alger", addressAr: "حي 200 مسكن، المحمدية، الجزائر",
  geo: { lat: 36.73, lng: 3.14 }, mapsUrl: "https://maps.example", phone: "+213555123456", whatsapp: "+213555123456", email: null,
};

const order = (over: Partial<Tracked> = {}): Tracked => ({
  number: "AP-2026-000123", status: "NOUVELLE", createdAt: "2026-12-09T09:30:00.000Z", deliveryMode: "HOME", carrierName: null, trackingNumber: null,
  subtotalDa: 13800, deliveryFeeDa: 400, discountDa: 0, totalDa: 14200,
  wilaya: { nameFr: "Alger", nameAr: "الجزائر", delayMinDays: 1, delayMaxDays: 2 },
  commune: { nameFr: "Bir Mourad Raïs", nameAr: "بئر مراد رايس" },
  items: [
    { image: null, productNameSnapshot: "Lattafa Khamrah", variantLabelSnapshot: "EDP 100 ml", unitPriceDa: 6900, qty: 2, lineTotalDa: 13800 },
  ],
  statusEvents: [{ toStatus: "NOUVELLE", createdAt: "2026-12-09T09:30:00.000Z" }],
  ...over,
});

// What the confirmation and tracking pages pass: their i18next translator (plural forms included).
const pageT = (locale: "fr" | "ar") => {
  const t = createI18n(locale, locale === "fr" ? fr : ar).t;
  return (key: string, opts?: Record<string, unknown>) => String(t(key, opts ?? {}));
};
const customer = { name: "Amina B.", phone: "0661234567", address: "12 rue des Oliviers" };
const build = (locale: "fr" | "ar", over: Partial<Parameters<typeof buildOrderPdfData>[0]> = {}) =>
  buildOrderPdfData({ order: order(), shop, customer, locale, t: pageT(locale), origin: "https://amirparfume.dz", ...over });

const flat = (rows: [string, string][]) => Object.fromEntries(rows);

describe("buildOrderPdfData", () => {
  it("French: header, customer, delivery, items and totals from the server's amounts", () => {
    const d = build("fr");
    expect(d.rtl).toBe(false);
    expect(d.fileName).toBe("amir-parfume-AP-2026-000123.pdf");
    expect(d.title).toBe("Récapitulatif de commande");
    expect(d.title).not.toMatch(/facture/i);
    expect(d.number).toEqual(["Numéro de commande", "AP-2026-000123"]);
    // 09:30 UTC is 10:30 in Algiers.
    expect(d.date[1]).toContain("9 décembre 2026");
    expect(d.date[1]).toContain("10:30");
    expect(d.shop).toEqual({ name: "Amir Parfume", lines: ["Cité 200 logements, Mohammadia, Alger", "0555 12 34 56"] });
    expect(flat(d.customer?.rows ?? [])).toEqual({ Nom: "Amina B.", Téléphone: "0661 23 45 67", Adresse: "12 rue des Oliviers" });
    expect(flat(d.delivery.rows)).toEqual({ Mode: "À domicile", Wilaya: "Alger", Commune: "Bir Mourad Raïs", "Délai estimé": "1 à 2 jours" });
    expect(d.items.head).toEqual(["Produit", "Format", "Qté", "Prix unitaire", "Total"]);
    expect(d.items.rows).toEqual([["Lattafa Khamrah", "EDP 100 ml", "2", "6\u202f900\u00a0DA", "13\u202f800\u00a0DA"]]);
    expect(d.totals.total).toEqual(["Total à payer", "14\u202f200\u00a0DA"]);
    expect(d.totals.payment).toBe("Paiement en espèces à la livraison.");
    expect(d.status.rows[1]?.[1]).toBe("Sur https://amirparfume.dz/suivi, avec le numéro AP-2026-000123 et votre téléphone.");
    expect(d.footnote).toBe("Ce récapitulatif n’est pas une facture.");
  });

  it("no discount line when the discount is 0, a negative one when there is a discount", () => {
    expect(build("fr").totals.rows.map(([l]) => l)).toEqual(["Sous-total", "Frais de livraison"]);
    const d = build("fr", { order: order({ discountDa: 1000, totalDa: 13200 }) });
    expect(d.totals.rows.at(-1)).toEqual(["Remise", "−1\u202f000\u00a0DA"]);
    expect(d.totals.total[1]).toBe("13\u202f200\u00a0DA");
  });

  it("Arabic: right to left, Arabic labels, place names and currency", () => {
    const d = build("ar");
    expect(d.rtl).toBe(true);
    expect(d.title).toBe("ملخص الطلب");
    expect(d.shop.name).toBe("أمير بارفيوم");
    expect(d.shop.lines[0]).toBe("حي 200 مسكن، المحمدية، الجزائر");
    expect(flat(d.delivery.rows)).toEqual({ الطريقة: "إلى المنزل", الولاية: "الجزائر", البلدية: "بئر مراد رايس", "المدة المتوقعة": "من يوم إلى يومين" });
    expect(d.items.rows[0]?.slice(3)).toEqual(["6\u202f900\u00a0دج", "13\u202f800\u00a0دج"]);
    expect(d.totals.payment).toBe("الدفع نقداً عند الاستلام.");
    expect(d.status.rows[1]?.[1]).toContain("https://amirparfume.dz/ar/suivi");
    expect(d.date[1]).toMatch(/2026/);
    expect(d.date[1]).not.toMatch(/[٠-٩]/);
  });

  it("leaves the customer block out when the tab does not hold the name (tracking page, another device)", () => {
    expect(build("fr", { customer: null }).customer).toBeNull();
    expect(build("ar", { customer: { phone: "0661 23 45 67" } }).customer).toBeNull();
  });

  it("stop-desk and shop pickup print no street address; pickup gives the shop's", () => {
    const desk = build("fr", { order: order({ deliveryMode: "DESK" }) });
    expect(flat(desk.customer?.rows ?? [])).not.toHaveProperty("Adresse");
    expect(flat(desk.delivery.rows).Mode).toBe("Stop-desk, au bureau du transporteur");
    const pickup = build("fr", { order: order({ deliveryMode: "PICKUP", wilaya: null, commune: null }) });
    expect(flat(pickup.delivery.rows)).toEqual({ Mode: "Retrait à la boutique", Adresse: shop.addressFr });
  });

  it("no delivery window once the order is delivered or cancelled", () => {
    for (const status of ["LIVREE", "ANNULEE", "RETOURNEE"] as const) {
      expect(flat(build("fr", { order: order({ status }) }).delivery.rows)).not.toHaveProperty("Délai estimé");
    }
  });

  it("says « décant » on a décant line, in the PDF's language (UX audit 2026-12)", () => {
    const items = [{ image: null, decant: true, productNameSnapshot: "Lattafa Khamrah", variantLabelSnapshot: "EDP 5 ml", unitPriceDa: 700, qty: 1, lineTotalDa: 700 }];
    expect(build("fr", { order: order({ items }) }).items.rows[0]?.[1]).toBe("EDP 5 ml (décant)");
    expect(build("ar", { order: order({ items }) }).items.rows[0]?.[1]).toBe("EDP 5 ml (عينة)");
    expect(build("fr").items.rows[0]?.[1]).toBe("EDP 100 ml");
  });

  it("file name follows the order number", () => {
    expect(pdfFileName("AP-2026-000777")).toBe("amir-parfume-AP-2026-000777.pdf");
  });

  it("has the same PDF words in French and Arabic", () => {
    const keys = (o: object): string[] => Object.entries(o).flatMap(([k, v]) => (typeof v === "object" && v ? keys(v).map((s) => `${k}.${s}`) : [k])).sort();
    expect(keys(PDF_STRINGS.ar)).toEqual(keys(PDF_STRINGS.fr));
    expect(Object.values(PDF_STRINGS.ar.pdf).every((v) => v.trim().length > 0)).toBe(true);
  });

  it("has no PDF word the code never uses", () => {
    expect(unusedKeys(PDF_STRINGS.fr)).toEqual([]);
  });
});
