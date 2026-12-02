export type Role = "SUPER_ADMIN" | "ADMIN" | "VENDEUR";
export type Permission =
  | "dashboard:read" | "dashboard:read_own" | "pos:use" | "orders:read" | "orders:confirm" | "orders:write"
  | "catalog:read" | "catalog:write" | "stock:read" | "stock:write" | "delivery:write" | "settings:write"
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
  imageUrl: string | null; sort: number; isActive: boolean; _count?: { products: number };
};
export type Brand = Seo & {
  id: string; slug: string; name: string; country: string | null; descriptionFr: string | null; descriptionAr: string | null;
  logoUrl: string | null; sort: number; isActive: boolean; _count?: { products: number };
};
export type AttributeValue = { id: string; attributeId: string; slug: string; labelFr: string; labelAr: string; sort: number; _count?: { products: number } };
export type Attribute = { id: string; slug: string; nameFr: string; nameAr: string; type: "SINGLE" | "MULTI"; isFilterable: boolean; sort: number; values: AttributeValue[] };
export type Note = { id: string; slug: string; nameFr: string; nameAr: string; _count?: { products: number } };

export type ProductImage = { id: string; url: string; width: number; height: number; altFr: string | null; altAr: string | null; sort: number };
export type Variant = {
  id: string; sku: string; concentration: Concentration | null; size: number; sizeUnit: SizeUnit; priceDa: number; compareAtDa: number | null;
  stock: number; reserved: number; lowStockThreshold: number; isActive: boolean; barcodes: { id: string; code: string }[];
};
export type ProductDetail = Seo & {
  id: string; slug: string; nameFr: string; nameAr: string | null; gender: Gender; status: ProductStatus;
  categoryId: string; brandId: string; descriptionFr: string | null; descriptionAr: string | null;
  inspiredByName: string | null; inspiredByProductId: string | null; isNew: boolean; isBestSeller: boolean; isFeatured: boolean;
  images: ProductImage[]; variants: Variant[];
  notes: { layer: NoteLayer; sort: number; note: Note }[];
  attributes: { attributeValue: AttributeValue }[];
};
export type ProductRow = {
  id: string; slug: string; nameFr: string; gender: Gender; status: ProductStatus; isNew: boolean; isBestSeller: boolean; isFeatured: boolean; updatedAt: string;
  brand: { name: string }; category: { nameFr: string }; images: { url: string }[];
  variants: Pick<Variant, "id" | "size" | "sizeUnit" | "concentration" | "priceDa" | "compareAtDa" | "stock" | "reserved" | "lowStockThreshold" | "isActive">[];
};
export type Paged<T> = { items: T[]; page: number; pageSize: number; total: number; pages: number };

export type StaffUser = { id: string; username: string; name: string; email: string | null; phone: string | null; role: Role; isActive: boolean; lastLoginAt: string | null; lockedUntil: string | null; createdAt: string };
export type AuditEntry = { id: string; action: string; entity: string; entityId: string | null; diff: unknown; createdAt: string; user: { name: string } | null };

export type VariantInput = {
  id?: string; sku?: string; concentration: Concentration | null; size: number; sizeUnit: SizeUnit; priceDa: number; compareAtDa: number | null;
  stock: number; lowStockThreshold: number; isActive: boolean; barcodes: string[];
};
export type ProductInput = Seo & {
  slug?: string; nameFr: string; nameAr: string | null; gender: Gender; status: ProductStatus; categoryId: string; brandId: string;
  descriptionFr: string | null; descriptionAr: string | null; inspiredByName: string | null; inspiredByProductId: string | null;
  isNew: boolean; isBestSeller: boolean; isFeatured: boolean; variants: VariantInput[];
  notes: Record<NoteLayer, string[]>; attributeValueIds: string[];
};
