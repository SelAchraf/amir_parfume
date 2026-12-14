export type Gender = "HOMME" | "FEMME" | "MIXTE";
export type Concentration = "EXTRAIT" | "PARFUM" | "EDP" | "EDT" | "EDC" | "HUILE" | "BRUME";
export type SizeUnit = "ML" | "G";
export type Img = { url: string; width: number; height: number; altFr: string | null; altAr: string | null };

export type Card = {
  id: string; slug: string; nameFr: string; nameAr: string | null; gender: Gender;
  brand: { slug: string; name: string }; category: { slug: string; nameFr: string; nameAr: string };
  inspiredByName: string | null; isNew: boolean; isBestSeller: boolean; images: Img[];
  concentration: Concentration | null; size: number; sizeUnit: SizeUnit;
  priceDa: number; compareAtDa: number | null; discountPercent: number | null; hasPromo: boolean; multipleSizes: boolean;
  inStock: boolean; defaultVariantId: string;
  /** D-086: a décant card (size and price of the décant); the card opens the product page on that size. */
  decant?: true;
};

export type Category = { slug: string; nameFr: string; nameAr: string; descriptionFr: string | null; descriptionAr: string | null; imageUrl: string | null; count: number; seoTitleFr: string | null; seoTitleAr: string | null; seoDescFr: string | null; seoDescAr: string | null };
export type Brand = { slug: string; name: string; nameAr?: string | null; country: string | null; descriptionFr: string | null; descriptionAr: string | null; logoUrl: string | null; count: number; seoTitleFr: string | null; seoTitleAr: string | null; seoDescFr: string | null; seoDescAr: string | null };
export type Attribute = { slug: string; nameFr: string; nameAr: string; type: "SINGLE" | "MULTI"; isFilterable: boolean; values: { slug: string; labelFr: string; labelAr: string }[] };

export type Listing = {
  items: Card[]; total: number; page: number; pages: number; pageSize: number;
  facets: {
    gender: Record<string, number>; brand: Record<string, number>; concentration: Record<string, number>; size: Record<string, number>;
    attrs: Record<string, Record<string, number>>; price: { min: number; max: number }; inStock: number; promo: number; decant: number;
  };
  /** D-088: the search found nothing as typed and shows this spelling instead (« kamrah » → « khamrah »). */
  corrected?: string | null;
};

export type ProductVariant = {
  id: string; concentration: Concentration | null; size: number; sizeUnit: SizeUnit; priceDa: number; compareAtDa: number | null; discountPercent: number | null; available: number; decant: boolean;
  /** JSON-LD only (one Offer per size, D-099): the SKU and the first real EAN-13 barcode. */
  sku?: string; gtin?: string | null;
};
export type NoteRef = { slug: string; nameFr: string; nameAr: string; imageUrl: string | null };
export type Product = {
  id: string; slug: string; nameFr: string; nameAr: string | null; gender: Gender; descriptionFr: string | null; descriptionAr: string | null;
  seoTitleFr: string | null; seoTitleAr: string | null; seoDescFr: string | null; seoDescAr: string | null; isNew: boolean; isBestSeller: boolean;
  category: { slug: string; nameFr: string; nameAr: string }; brand: { slug: string; name: string; nameAr?: string | null; country: string | null; logoUrl: string | null };
  inspiredBy: { name: string; slug: string | null } | null; images: Img[]; variants: ProductVariant[];
  notes: Record<"TOP" | "HEART" | "BASE", NoteRef[]>;
  attributes: { slug: string; nameFr: string; nameAr: string; values: { slug: string; labelFr: string; labelAr: string }[] }[];
  related: Card[]; alsoLike: Card[];
  /** SEO audit P3: the house's other perfumes, and those « inspiré de » this one (absent on an older api). */
  sameBrand?: Card[]; inspiring?: Card[];
};

export type Hours = { day: number; open?: string; close?: string; allDay?: boolean; closed?: boolean }[];
export type Settings = {
  store: { name: string; nameAr: string; taglineAr?: string; addressFr: string; addressAr: string; geo: { lat: number; lng: number }; mapsUrl: string; phone: string; whatsapp: string; email: string | null } | null;
  hours: Hours | null;
  socials: { instagram?: string; tiktok?: string; facebook?: string } | null;
  announcement: { enabled: boolean; fr: string; ar: string } | null;
};
export type Nav = { categories: Category[]; brands: Brand[]; attributes: Attribute[] };
/** `count`: perfumes in it; `notes`: up to three notes that set it apart from the others. */
export type ScentFamily = { slug: string; labelFr: string; labelAr: string; count: number; notes: { nameFr: string; nameAr: string }[] };
export type Home = {
  newest: Card[]; best: Card[]; promo: Card[];
  categories: Category[]; brands: Brand[]; families: ScentFamily[];
  /** D-086: the « Décants » section; `minPrice` is null when no perfume is sold as a décant. */
  decants: { minPrice: number | null; products: Card[] };
};
export type Wilaya = { code: number; nameFr: string; nameAr: string; homeFeeDa: number; deskFeeDa: number; homeEnabled: boolean; deskEnabled: boolean; delayMinDays: number; delayMaxDays: number };
export type Commune = { id: number; nameFr: string; nameAr: string; postCode: string | null };
export type Page = { slug: string; titleFr: string; titleAr: string; bodyFr: string; bodyAr: string; seoTitleFr: string | null; seoTitleAr: string | null; seoDescFr: string | null; seoDescAr: string | null; updatedAt: string };

export type QuoteLine =
  | { variantId: string; qty: number; unavailable: true }
  | {
      variantId: string; qty: number; unavailable: false; available: number; enough: boolean; unitPriceDa: number; compareAtDa: number | null; lineTotalDa: number;
      productSlug: string; productNameFr: string; productNameAr: string | null; brand: string; image: string | null; concentration: Concentration | null; size: number; sizeUnit: SizeUnit; label: string; decant?: boolean;
    };
export type Quote = { lines: QuoteLine[]; subtotalDa: number; discountDa: number; deliveryFeeDa: number; totalDa: number; delivery: { feeDa: number; delayMinDays: number; delayMaxDays: number; available: boolean } | null };

export type OrderStatus = "NOUVELLE" | "CONFIRMEE" | "PREPAREE" | "EXPEDIEE" | "LIVREE" | "RETOURNEE" | "ANNULEE";
export type Tracked = {
  number: string; status: OrderStatus; createdAt: string; deliveryMode: "HOME" | "DESK" | "PICKUP"; carrierName: string | null; trackingNumber: string | null;
  subtotalDa: number; deliveryFeeDa: number; discountDa: number; totalDa: number;
  wilaya: { nameFr: string; nameAr: string; delayMinDays: number; delayMaxDays: number } | null; commune: { nameFr: string; nameAr: string } | null;
  items: { image: string | null; decant?: boolean; productNameSnapshot: string; variantLabelSnapshot: string; unitPriceDa: number; qty: number; lineTotalDa: number }[];
  statusEvents: { toStatus: OrderStatus; createdAt: string }[];
};
