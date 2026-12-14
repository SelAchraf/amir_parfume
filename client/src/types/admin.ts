export type Role = "SUPER_ADMIN" | "ADMIN" | "VENDEUR";
export type Permission =
  | "dashboard:read" | "dashboard:read_own" | "pos:use" | "pos:discount" | "orders:read" | "orders:confirm" | "orders:write"
  | "catalog:read" | "catalog:write" | "stock:read" | "stock:write" | "stock:open" | "delivery:write" | "settings:write"
  | "pages:write" | "users:read" | "users:write" | "audit:read";

export type Me = { id: string; username: string; name: string; role: Role; permissions: Permission[] };

export type Gender = "HOMME" | "FEMME" | "MIXTE";
export type ProductStatus = "DRAFT" | "ACTIVE" | "ARCHIVED";
export type Concentration = "EXTRAIT" | "PARFUM" | "EDP" | "EDT" | "EDC" | "HUILE" | "BRUME";
export type SizeUnit = "ML" | "G";
export type NoteLayer = "TOP" | "HEART" | "BASE";

export type Seo = { seoTitleFr: string | null; seoTitleAr: string | null; seoDescFr: string | null; seoDescAr: string | null };

export type Category = Seo & {
  id: string; slug: string; nameFr: string; nameAr: string; descriptionFr: string | null; descriptionAr: string | null;
  imageUrl: string | null; sort: number; isActive: boolean;
  /** Its products may carry « Inspiré de » (D-061): Inspirés, Orientaux. */
  allowsInspiredBy: boolean;
  _count?: { products: number };
};
export type Brand = Seo & {
  id: string; slug: string; name: string; nameAr: string | null; country: string | null; descriptionFr: string | null; descriptionAr: string | null;
  logoUrl: string | null; sort: number; isActive: boolean; _count?: { products: number };
  /** The brand page's own title and description (SEO audit G16); empty uses the generated ones. */
  seoTitleFr?: string | null; seoTitleAr?: string | null; seoDescFr?: string | null; seoDescAr?: string | null;
};
export type AttributeValue = { id: string; attributeId: string; slug: string; labelFr: string; labelAr: string; sort: number; _count?: { products: number } };
export type Attribute = { id: string; slug: string; nameFr: string; nameAr: string; type: "SINGLE" | "MULTI"; isFilterable: boolean; sort: number; values: AttributeValue[]; /** Distinct products using any of its values (admin list). */ productCount?: number };
export type Note = { id: string; slug: string; nameFr: string; nameAr: string; imageUrl?: string | null; _count?: { products: number } };

/** An image uploaded from a create form, waiting for the first save (D-059). */
export type StagedImageKind = "product" | "category" | "brand" | "note";
export type StagedImage = { id: string; url: string; width: number; height: number };
export type ProductImage = { id: string; url: string; width: number; height: number; altFr: string | null; altAr: string | null; sort: number };
export type Variant = {
  id: string; sku: string; concentration: Concentration | null; size: number; sizeUnit: SizeUnit; priceDa: number; compareAtDa: number | null;
  stock: number; reserved: number; lowStockThreshold: number; isActive: boolean; barcodes: { id: string; code: string }[];
  /** D-082: the full bottle a décant is poured from; a bottle's opened ml and the ml orders hold. */
  decantSourceId: string | null; openMl: number; reservedMl: number;
};
export type ProductDetail = Seo & {
  id: string; slug: string; nameFr: string; nameAr: string | null; gender: Gender; status: ProductStatus;
  categoryId: string; brandId: string; descriptionFr: string | null; descriptionAr: string | null;
  inspiredByName: string | null; inspiredByProductId: string | null; isNew: boolean; isBestSeller: boolean; isFeatured: boolean;
  /** Sent back on save: the server refuses it if someone saved in between (PRODUCT_STALE, D-094). */
  updatedAt: string;
  images: ProductImage[]; variants: Variant[];
  notes: { layer: NoteLayer; sort: number; note: Note }[];
  attributes: { attributeValue: AttributeValue }[];
};
export type ProductRow = {
  id: string; slug: string; nameFr: string; nameAr: string | null; gender: Gender; status: ProductStatus; isNew: boolean; isBestSeller: boolean; isFeatured: boolean; updatedAt: string;
  /** What the Arabic site shows in French (i18n audit P3). */
  arabicGaps: ("name" | "description")[];
  brand: { name: string }; category: { nameFr: string; nameAr: string }; images: { url: string }[];
  variants: (Pick<Variant, "id" | "size" | "sizeUnit" | "concentration" | "priceDa" | "compareAtDa" | "stock" | "reserved" | "lowStockThreshold" | "isActive"> & {
    /** Sellable now: stock − reserved, or the opened bottle's share for a décant (D-082). */
    available: number; decant: boolean;
  })[];
};
export type Paged<T> = { items: T[]; page: number; pageSize: number; total: number; pages: number };
/** One page of an admin table: optional search, page number, page size. */
export type ListQuery = { q?: string; page: number; pageSize: number };

export type StaffUser = { id: string; username: string; name: string; email: string | null; phone: string | null; role: Role; isActive: boolean; lastLoginAt: string | null; lockedUntil: string | null; totpEnabledAt: string | null; createdAt: string };
export type AuditEntry = { id: string; action: string; entity: string; entityId: string | null; diff: unknown; createdAt: string; user: { name: string; username: string } | null };

export type SalesSplit = { count: number; amountDa: number };
export type DashboardStats = {
  period: { from: string; to: string; days: number; granularity: "day" | "month" };
  scope: "all" | "me";
  realised: { amountDa: number; count: number; units: number; averageDa: number; web: SalesSplit | null; boutique: SalesSplit; previousAmountDa: number; previousCount: number };
  series: { key: string; webDa: number; boutiqueDa: number; count: number }[];
  topProducts: { productId: string | null; name: string; units: number; amountDa: number }[];
  web: {
    received: number; receivedDa: number; byStatus: Record<OrderStatus, number>; confirmationRate: number | null; deliveryRate: number | null;
    wilayas: { code: number; name: string; nameAr: string | null; orders: number; cancelled: number; delivered: number; returned: number; deliveredDa: number; returnRate: number | null }[];
  } | null;
  pipeline: SalesSplit | null;
  sellers: { name: string | null; count: number; amountDa: number }[] | null;
};

export type VariantInput = {
  id?: string; sku?: string; concentration: Concentration | null; size: number; sizeUnit: SizeUnit; priceDa: number; compareAtDa: number | null;
  stock: number; lowStockThreshold: number; isActive: boolean; barcodes: string[];
  /** D-082: a décant's bottle, by id when saved, by its line index when added in the same save. */
  decantSourceId: string | null; decantSourceIndex: number | null;
};
export type ProductInput = Seo & {
  slug?: string; nameFr: string; nameAr: string | null; gender: Gender; status: ProductStatus; categoryId: string; brandId: string;
  descriptionFr: string | null; descriptionAr: string | null; inspiredByName: string | null; inspiredByProductId: string | null;
  isNew: boolean; isBestSeller: boolean; isFeatured: boolean; variants: VariantInput[];
  notes: Record<NoteLayer, string[]>; attributeValueIds: string[];
};

// ───────────── Phase 5: orders, stock, delivery, settings, pages ─────────────
export type OrderStatus = "NOUVELLE" | "CONFIRMEE" | "PREPAREE" | "EXPEDIEE" | "LIVREE" | "RETOURNEE" | "ANNULEE";
export type CallOutcome = "PAS_DE_REPONSE" | "RAPPELER" | "CONFIRMEE" | "ANNULEE" | "FAUX_NUMERO";
export type DeliveryMode = "HOME" | "DESK" | "PICKUP";
export type StockReason = "RECEPTION" | "CASSE" | "INVENTAIRE" | "RETOUR" | "VENTE_WEB" | "VENTE_BOUTIQUE" | "RESERVATION" | "LIBERATION" | "OUVERTURE_FLACON";

export type OrderRow = {
  id: string; number: string; createdAt: string; source: "WEB" | "BOUTIQUE"; status: OrderStatus; customerName: string; phone: string;
  deliveryMode: DeliveryMode; totalDa: number; isFlaggedDuplicate: boolean; wilaya: { code: number; nameFr: string; nameAr: string } | null;
  commune: { nameFr: string; nameAr: string } | null; itemCount: number; calls: number; nextCallAt: string | null;
};
export type OrderList = Paged<OrderRow> & { statusCounts: Partial<Record<OrderStatus, number>> };

export type CallAttempt = { id?: string; outcome: CallOutcome; note: string | null; createdAt: string; callbackAt: string | null; agent: { name: string } | null };
export type PhoneHistory = { total: number; delivered: number; returned: number; cancelled: number };

export type OrderItem = {
  id: string; variantId: string | null; productNameSnapshot: string; variantLabelSnapshot: string; unitPriceDa: number; qty: number; lineTotalDa: number;
  variant: { id: string; sku: string; stock: number; reserved: number; available: number; decant: boolean; isActive: boolean; priceDa: number; product: { id: string; nameFr: string; images: { url: string }[] }; barcodes: { code: string }[] } | null;
};
export type OrderDetail = {
  id: string; number: string; source: "WEB" | "BOUTIQUE"; status: OrderStatus; customerName: string; phone: string; phoneNormalized: string; phoneDisplay: string;
  wilayaCode: number | null; communeId: number | null; address: string | null; deliveryMode: DeliveryMode; note: string | null;
  subtotalDa: number; deliveryFeeDa: number; discountDa: number; totalDa: number; paymentMethod: "COD" | "CASH";
  carrierName: string | null; trackingNumber: string | null; isFlaggedDuplicate: boolean; cancelReason: string | null;
  createdAt: string; updatedAt: string; confirmedAt: string | null; shippedAt: string | null; deliveredAt: string | null;
  wilaya: { code: number; nameFr: string; nameAr: string; homeFeeDa: number; deskFeeDa: number } | null;
  commune: { id: number; nameFr: string; nameAr: string; postCode: string | null } | null;
  seller: { name: string } | null;
  items: OrderItem[];
  statusEvents: { id: string; fromStatus: OrderStatus | null; toStatus: OrderStatus; note: string | null; createdAt: string; user: { name: string } | null }[];
  callAttempts: (CallAttempt & { id: string })[];
  next: OrderStatus[];
  otherOrders: { id: string; number: string; status: OrderStatus; createdAt: string; totalDa: number }[];
  blacklist: { reason: string | null; createdAt: string } | null;
  /** The number's other orders by outcome (D-057). */
  phoneHistory: PhoneHistory;
  /** Set while a « Nouvelle » order waits for a planned callback. */
  nextCallAt: string | null;
};
export type Pulse = { toConfirm: number; latest: { id: string; number: string; createdAt: string } | null };
export type BlacklistEntry = { phoneNormalized: string; phoneDisplay: string; reason: string | null; createdAt: string; createdBy: { name: string } | null };

export type StockRow = {
  id: string; sku: string; label: string; size: number; sizeUnit: SizeUnit; priceDa: number; stock: number; reserved: number; available: number;
  lowStockThreshold: number; isActive: boolean; low: boolean; barcodes: { code: string }[];
  product: { id: string; nameFr: string; nameAr: string | null; status: ProductStatus; brand: { name: string }; images: { url: string }[] };
  /** D-082, on a décant: the bottle it is poured from and that bottle's pool. */
  decantOf: { id: string; label: string; openMl: number; reservedMl: number } | null;
  /** D-082, on a bottle with décants: its opened ml and how many of each décant they make. */
  pool: { openMl: number; reservedMl: number; low: boolean; decants: { id: string; label: string; size: number; isActive: boolean; available: number }[] } | null;
};
export type StockList = Paged<StockRow> & { counts: { all: number; low: number; out: number; decants: number; lowPools: number; units: number; reserved: number } };
export type StockMovement = {
  /** D-082: ml moved in a bottle's décant pool; `delta` then counts décants (0 for the pool itself). */
  id: string; delta: number; quantityMl: number | null; reason: StockReason; note: string | null; createdAt: string; user: { name: string } | null;
  order: { id: string; number: string } | null; variant: { sku: string; label: string; decant: boolean; product: { nameFr: string; nameAr: string | null; brand: { name: string } } };
};
export type ImportReport = {
  /** Rows with a value, the model's example rows excluded; `examples` counts those skipped untouched. */
  rows: number; examples: number; committed: boolean; created: number;
  products: { brand: string; name: string; lines: number[]; variants: number; action: "create" | "skip" }[];
  errors: { line: number; message: string }[];
};

export type Wilaya = {
  code: number; nameFr: string; nameAr: string; homeFeeDa: number; deskFeeDa: number; homeEnabled: boolean; deskEnabled: boolean;
  delayMinDays: number; delayMaxDays: number; _count: { communes: number; orders: number };
};
export type Commune = { id: number; nameFr: string; nameAr: string; postCode: string | null };

export type DayHours = { day: number; open?: string; close?: string; allDay?: boolean; closed?: boolean };
export type StoreSettings = {
  name: string; nameAr: string; taglineAr?: string | null; addressFr: string; addressAr: string; mapsUrl: string; geo: { lat: number; lng: number };
  phone: string; whatsapp: string; email: string | null; legal?: { rc?: string | null; nif?: string | null; nis?: string | null; ai?: string | null };
};
export type AllSettings = {
  store: StoreSettings | null; hours: DayHours[] | null; socials: { instagram?: string; tiktok?: string; facebook?: string } | null;
  announcement: { enabled: boolean; fr: string; ar: string } | null;
  orders: { autoReleaseUnconfirmedDays: number; duplicateWindowMinutes: number; numberPrefix?: string } | null;
  pos: { receiptWidthMm: 58 | 80 } | null;
};

export type CmsPageRow = { id: string; slug: string; titleFr: string; titleAr: string; isPublished: boolean; needsReview: boolean; updatedAt: string; system: boolean };
export type CmsPage = CmsPageRow & Seo & { bodyFr: string; bodyAr: string };

// ───────────── Phase 6: POS ─────────────
export type PosItem = { variantId: string; sku: string; label: string; name: string; priceDa: number; available: number; decant: boolean; freeMl: number | null; image: string | null; online: boolean; barcode: string | null };
export type SaleDiscount = { type: "AMOUNT" | "PERCENT"; value: number };
export type SaleResult = { id: string; number: string; subtotalDa: number; discountDa: number; totalDa: number };
export type SalesDay = {
  day: string; scope: "me" | "all"; totals: { count: number; totalDa: number; units: number };
  items: { id: string; number: string; createdAt: string; status: OrderStatus; subtotalDa: number; discountDa: number; totalDa: number; customerName: string; seller: { name: string } | null; items: { qty: number; productNameSnapshot: string; variantLabelSnapshot: string }[] }[];
};
export type ReceiptData = {
  sale: {
    id: string; number: string; source: "BOUTIQUE"; status: OrderStatus; createdAt: string; customerName: string; subtotalDa: number; discountDa: number; totalDa: number;
    seller: { name: string } | null; items: { id: string; qty: number; unitPriceDa: number; lineTotalDa: number; productNameSnapshot: string; variantLabelSnapshot: string }[];
  };
  store: { name: string; nameAr: string | null; addressFr: string | null; phone: string | null; legal: { rc?: string | null; nif?: string | null; nis?: string | null; ai?: string | null } | null };
  receiptWidthMm: 58 | 80;
};
