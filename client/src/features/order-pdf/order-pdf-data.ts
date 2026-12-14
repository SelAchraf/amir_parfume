import type { Locale } from "~/lib/i18n";
import { formatDA } from "~/lib/format";
import { frenchDict } from "~/lib/i18n/french";
import { localizePath } from "~/lib/paths";
import { formatAlgerianMobile } from "~/lib/phone";
import { normalizeAlgerianMobile } from "@shared/rules.js";
import type { Settings, Tracked } from "~/types/store";
import { deliveryDays, makeT } from "~/lib/i18n/translate";
import fr from "./fr.json";
import ar from "./ar.json";

/** The PDF's own words travel with the PDF code (loaded on demand), not in every page's dictionary. */
export const PDF_STRINGS = { fr: frenchDict(fr), ar };

type T = (key: string, opts?: Record<string, unknown>) => string;
type Row = [label: string, value: string];

/** Everything the PDF prints, already in the reader's language. Amounts come from the server as they are. */
export type OrderPdfData = {
  locale: Locale;
  rtl: boolean;
  fileName: string;
  title: string;
  number: Row;
  date: Row;
  shop: { name: string; lines: string[] };
  /** Name, phone and address from this tab; null when the tab does not hold them (tracking page, another device). */
  customer: { title: string; rows: Row[] } | null;
  delivery: { title: string; rows: Row[] };
  items: { head: [string, string, string, string, string]; rows: [string, string, string, string, string][] };
  totals: { rows: Row[]; total: Row; payment: string };
  status: { title: string; rows: Row[] };
  contact: { title: string; rows: Row[] };
  footnote: string;
};

export type OrderPdfInput = {
  order: Tracked;
  shop: Settings["store"];
  /** From sessionStorage of the tab that placed the order. */
  customer: { name?: string; phone?: string; address?: string } | null;
  locale: Locale;
  t: T;
  /** Site origin, e.g. https://amirparfume.dz, for the tracking address. */
  origin: string;
};

export const pdfFileName = (number: string) => `amir-parfume-${number}.pdf`;

/** Date and time in Algiers, the shop's clock, whatever the reader's device says. */
export function algiersDateTime(iso: string, locale: Locale) {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-DZ" : "fr-FR", {
    dateStyle: "long", timeStyle: "short", hourCycle: "h23", timeZone: "Africa/Algiers", numberingSystem: "latn",
  }).format(new Date(iso));
}

export function buildOrderPdfData({ order, shop, customer, locale, t: pageT, origin }: OrderPdfInput): OrderPdfData {
  const own = makeT(PDF_STRINGS[locale]);
  const t: T = (key, opts) => (key.startsWith("pdf.") ? own(key, opts) : pageT(key, opts));
  const ar = locale === "ar";
  const price = (n: number) => formatDA(n, locale);
  const pick = (fr: string, arText: string | null | undefined) => (ar && arText ? arText : fr);
  const wilaya = order.wilaya ? pick(order.wilaya.nameFr, order.wilaya.nameAr) : null;
  const commune = order.commune ? pick(order.commune.nameFr, order.commune.nameAr) : null;
  const shopAddress = shop ? pick(shop.addressFr, shop.addressAr) : "";
  /** Any accepted spelling of a mobile prints as 0661 23 45 67. */
  const phone = (p: string) => formatAlgerianMobile(normalizeAlgerianMobile(p) ?? p);
  const shopPhone = shop?.phone ? phone(shop.phone) : "";
  const ended = order.status === "ANNULEE" || order.status === "RETOURNEE";

  const delivery: Row[] = [[t("pdf.mode"), t(`order.modes.${order.deliveryMode}`)]];
  if (wilaya) delivery.push([t("pdf.wilaya"), wilaya]);
  if (commune) delivery.push([t("pdf.commune"), commune]);
  if (order.deliveryMode === "PICKUP" && shopAddress) delivery.push([t("pdf.address"), shopAddress]);
  if (order.wilaya && order.status !== "LIVREE" && !ended) {
    delivery.push([t("pdf.delay"), deliveryDays(t, order.wilaya.delayMinDays, order.wilaya.delayMaxDays)]);
  }

  let customerBlock: OrderPdfData["customer"] = null;
  const name = customer?.name?.trim();
  if (name) {
    const rows: Row[] = [[t("pdf.name"), name]];
    if (customer?.phone) rows.push([t("pdf.phone"), phone(customer.phone)]);
    const address = customer?.address?.trim();
    if (order.deliveryMode === "HOME" && address) rows.push([t("pdf.address"), address]);
    customerBlock = { title: t("pdf.customer"), rows };
  }

  const totals: Row[] = [
    [t("pdf.subtotal"), price(order.subtotalDa)],
    [t("pdf.deliveryFee"), price(order.deliveryFeeDa)],
  ];
  if (order.discountDa > 0) totals.push([t("pdf.discount"), price(-order.discountDa)]);

  const last = order.statusEvents.at(-1);
  const statusLabel = t(`status.${order.status}`);
  const trackUrl = `${origin}${localizePath("/suivi", locale)}`;

  const contact: Row[] = [];
  if (shopPhone) contact.push([t("pdf.phone"), shopPhone]);
  if (shop?.whatsapp && phone(shop.whatsapp) !== shopPhone) contact.push([t("pdf.whatsapp"), phone(shop.whatsapp)]);
  if (shop?.email) contact.push([t("pdf.email"), shop.email]);
  if (shopAddress) contact.push([t("pdf.address"), shopAddress]);

  return {
    locale,
    rtl: ar,
    fileName: pdfFileName(order.number),
    title: t("pdf.title"),
    number: [t("confirm.number"), order.number],
    date: [t("pdf.date"), algiersDateTime(order.createdAt, locale)],
    shop: { name: shop ? pick(shop.name, shop.nameAr) : "Amir Parfume", lines: [shopAddress, shopPhone].filter(Boolean) },
    customer: customerBlock,
    delivery: { title: t("pdf.delivery"), rows: delivery },
    items: {
      head: [t("pdf.product"), t("pdf.variant"), t("pdf.qty"), t("pdf.unit"), t("pdf.line")],
      rows: order.items.map((it) => [it.productNameSnapshot, it.decant ? `${it.variantLabelSnapshot} (${t("pdf.decant")})` : it.variantLabelSnapshot, String(it.qty), price(it.unitPriceDa), price(it.lineTotalDa)]),
    },
    totals: { rows: totals, total: [t("pdf.total"), price(order.totalDa)], payment: t("pdf.payment") },
    status: {
      title: t("track.status"),
      rows: [
        [t("pdf.status"), last ? t("pdf.statusAt", { status: statusLabel, date: algiersDateTime(last.createdAt, locale) }) : statusLabel],
        [t("pdf.track"), t("pdf.trackHow", { url: trackUrl, number: order.number })],
      ],
    },
    contact: { title: t("pdf.contact"), rows: contact },
    footnote: t("pdf.notInvoice"),
  };
}
