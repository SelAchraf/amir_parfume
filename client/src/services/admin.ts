import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import type {
  AllSettings, Attribute, ListQuery, DashboardStats, AttributeValue, AuditEntry, BlacklistEntry, Brand, CallOutcome, Category, CmsPage, CmsPageRow, Commune, ImportReport, Me, Note,
  OrderDetail, OrderList, OrderStatus, Paged, PosItem, ProductDetail, ProductImage, ProductInput, StagedImage, StagedImageKind, ProductRow, Pulse, ReceiptData, Role, SaleDiscount, SaleResult,
  SalesDay, StaffUser, StockList, StockMovement, Wilaya,
} from "~/types/admin";

/** Admin API client (browser only). Sends the CSRF double-submit token on every write. */
export const adminApi = axios.create({ baseURL: "/api/v1", withCredentials: true, timeout: 20_000 });

const csrfFromCookie = () => /(?:^|;\s*)(?:__Host-)?amir_csrf=([^;]+)/.exec(document.cookie)?.[1];

adminApi.interceptors.request.use((config) => {
  if (config.method && !["get", "head", "options"].includes(config.method)) {
    const token = csrfFromCookie();
    if (token) config.headers.set("X-CSRF-Token", decodeURIComponent(token));
  }
  return config;
});

/**
 * Session lost during a write (forms audit FM24): the layout registers a sign-in dialog here. The request waits,
 * the person signs in again on the same screen, and the write is sent again: what was typed is not lost.
 */
let reauth: (() => Promise<boolean>) | null = null;
export const setReauth = (fn: (() => Promise<boolean>) | null) => { reauth = fn; };
type Retryable = InternalAxiosRequestConfig & { retried?: boolean };

adminApi.interceptors.response.use(undefined, async (err: unknown) => {
  if (!(err instanceof AxiosError) || !err.config) throw err;
  const config = err.config as Retryable;
  const write = Boolean(config.method && !["get", "head", "options"].includes(config.method));
  if (!write || config.retried || config.url?.startsWith("/auth/")) throw err;
  const code = (err.response?.data as { error?: { code?: string } } | undefined)?.error?.code;
  // Token renewed elsewhere (another tab signed in again): once more, with the cookie as it is now.
  if (err.response?.status === 403 && code === "CSRF") {
    config.retried = true;
    return adminApi(config);
  }
  if (err.response?.status === 401 && reauth) {
    config.retried = true;
    if (await reauth()) return adminApi(config);
  }
  throw err;
});

/** A refused field (D-092): stable code to translate, path such as `body.variants.1.size`, the figures for the message. */
export type FieldIssue = { path: string; code?: string; message: string; params?: Record<string, unknown> };
export type ApiError = {
  status: number; message: string; code?: string; details?: FieldIssue[];
  /** The server's reference for this request (error-handling audit, D-094): shown small so the owner can find the log line. */
  requestId?: string;
  /** No answer, a timeout, or the api restarting: the same action may simply be tried again. */
  retryable?: boolean;
};

/**
 * Normalizes any failure. `message` is the server's French text, kept as the fallback; screens show
 * `useErrorText()`, which translates `code` and each detail's code into the admin language.
 */
export function toApiError(err: unknown): ApiError {
  if (err instanceof AxiosError) {
    const status = err.response?.status ?? 0;
    const header = err.response?.headers?.["x-request-id"] as unknown;
    // An HTML page from nginx (502 during a deploy) is a string here, not an error body.
    const body = typeof err.response?.data === "object" ? (err.response.data as { error?: { message?: string; code?: string; fields?: unknown; details?: unknown; requestId?: unknown } } | null) : null;
    const requestId = typeof body?.error?.requestId === "string" ? body.error.requestId : typeof header === "string" ? header : undefined;
    if (status === 0) {
      const offline = typeof navigator !== "undefined" && navigator.onLine === false;
      const code = offline ? "OFFLINE" : err.code === "ECONNABORTED" || err.code === "ETIMEDOUT" ? "TIMEOUT" : "NETWORK";
      return { status, code, retryable: true, message: "Connexion au serveur impossible. Vérifiez la connexion et réessayez." };
    }
    const list = body?.error?.fields ?? body?.error?.details;
    const details = Array.isArray(list) ? (list as FieldIssue[]) : undefined;
    const fallback = status >= 500 ? (status === 500 ? "INTERNAL" : "UNAVAILABLE") : undefined;
    return {
      status, message: body?.error?.message ?? "Une erreur est survenue", code: body?.error?.code ?? fallback, details, requestId,
      retryable: [429, 502, 503, 504].includes(status),
    };
  }
  return { status: 0, code: "GENERIC", message: "Une erreur est survenue" };
}

const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data);

export const auth = {
  me: () => data<{ user: Me; csrfToken: string }>(adminApi.get("/auth/me")),
  login: (username: string, password: string, totp?: string) => data<{ user: Me }>(adminApi.post("/auth/login", { username, password, totp })),
  logout: () => adminApi.post("/auth/logout"),
  logoutAll: () => data<{ revoked: number }>(adminApi.post("/auth/logout-all")),
  profile: () => data<StaffUser>(adminApi.get("/auth/profile")),
  saveProfile: (body: { name: string; email: string; phone: string; username?: string }) => data<StaffUser>(adminApi.patch("/auth/profile", body)),
  changePassword: (currentPassword: string, newPassword: string) => adminApi.post("/auth/password", { currentPassword, newPassword }),
  totpSetup: (password: string) => data<{ secret: string; uri: string }>(adminApi.post("/auth/totp/setup", { password })),
  totpEnable: (code: string) => adminApi.post("/auth/totp/enable", { code }),
  totpDisable: (password: string, code: string) => adminApi.post("/auth/totp/disable", { password, code }),
};

const C = "/admin/catalog";
export const catalog = {
  categories: () => data<{ items: Category[] }>(adminApi.get(`${C}/categories`)).then((r) => r.items),
  /** Images picked in a create form before the first save (D-059): uploaded now, attached by the create request. */
  stageImages: (kind: StagedImageKind, files: File[]) => data<{ items: StagedImage[] }>(adminApi.post(`${C}/uploads`, form(files), { params: { kind } })).then((r) => r.items),
  /** Best effort: a pending image the form no longer needs (the server sweeps the rest after 24 h). */
  discardStaged: (id: string) => adminApi.delete(`${C}/uploads/${id}`).then(() => undefined, () => undefined),

  saveCategory: (body: Partial<Category> & { imageId?: string }, id?: string) =>
    data<Category>(id ? adminApi.patch(`${C}/categories/${id}`, body) : adminApi.post(`${C}/categories`, body)),
  deleteCategory: (id: string) => adminApi.delete(`${C}/categories/${id}`),
  uploadCategoryImage: (id: string, file: File) => data<Category>(adminApi.post(`${C}/categories/${id}/image`, form([file]))),

  /** Every brand, for dropdowns. The brands table uses `brandsPage`. */
  brands: () => data<{ items: Brand[] }>(adminApi.get(`${C}/brands`)).then((r) => r.items),
  brandsPage: (params: ListQuery) => data<Paged<Brand>>(adminApi.get(`${C}/brands`, { params })),
  saveBrand: (body: Partial<Brand> & { imageId?: string }, id?: string) => data<Brand>(id ? adminApi.patch(`${C}/brands/${id}`, body) : adminApi.post(`${C}/brands`, body)),
  deleteBrand: (id: string) => adminApi.delete(`${C}/brands/${id}`),
  uploadBrandLogo: (id: string, file: File) => data<Brand>(adminApi.post(`${C}/brands/${id}/logo`, form([file]))),

  attributes: () => data<{ items: Attribute[] }>(adminApi.get(`${C}/attributes`)).then((r) => r.items),
  saveAttribute: (body: Partial<Attribute>, id?: string) =>
    data<Attribute>(id ? adminApi.patch(`${C}/attributes/${id}`, body) : adminApi.post(`${C}/attributes`, body)),
  deleteAttribute: (id: string) => adminApi.delete(`${C}/attributes/${id}`),
  saveValue: (attributeId: string, body: Partial<AttributeValue>, id?: string) =>
    data<AttributeValue>(id ? adminApi.patch(`${C}/attributes/values/${id}`, body) : adminApi.post(`${C}/attributes/${attributeId}/values`, body)),
  deleteValue: (id: string) => adminApi.delete(`${C}/attributes/values/${id}`),

  /** Every note, for the product pyramid. The notes table uses `notesPage`. */
  notes: () => data<{ items: Note[] }>(adminApi.get(`${C}/notes`)).then((r) => r.items),
  notesPage: (params: ListQuery) => data<Paged<Note>>(adminApi.get(`${C}/notes`, { params })),
  saveNote: (body: Partial<Note> & { imageId?: string }, id?: string) => data<Note>(id ? adminApi.patch(`${C}/notes/${id}`, body) : adminApi.post(`${C}/notes`, body)),
  deleteNote: (id: string) => adminApi.delete(`${C}/notes/${id}`),
  uploadNoteImage: (id: string, file: File) => data<Note>(adminApi.post(`${C}/notes/${id}/image`, form([file]))),
  removeNoteImage: (id: string) => data<Note>(adminApi.delete(`${C}/notes/${id}/image`)),

  products: (params: Record<string, string | number | undefined>) => data<Paged<ProductRow>>(adminApi.get(`${C}/products`, { params })),
  product: (id: string) => data<ProductDetail>(adminApi.get(`${C}/products/${id}`)),
  saveProduct: (body: ProductInput & { images?: { id: string; altFr: string | null; altAr: string | null }[]; expectedUpdatedAt?: string }, id?: string) =>
    data<ProductDetail>(id ? adminApi.put(`${C}/products/${id}`, body) : adminApi.post(`${C}/products`, body)),
  deleteProduct: (id: string) => adminApi.delete(`${C}/products/${id}`),
  bulk: (ids: string[], action: string) => data<{ updated: number }>(adminApi.post(`${C}/products/bulk`, { ids, action })),
  uploadImages: (id: string, files: File[]) => data<{ items: ProductImage[] }>(adminApi.post(`${C}/products/${id}/images`, form(files))),
  orderImages: (id: string, ids: string[]) => data<{ items: ProductImage[] }>(adminApi.put(`${C}/products/${id}/images/order`, { ids })),
  saveImageAlt: (imageId: string, body: { altFr: string | null; altAr: string | null }) => data<ProductImage>(adminApi.patch(`${C}/images/${imageId}`, body)),
  deleteImage: (imageId: string) => adminApi.delete(`${C}/images/${imageId}`),
};

export const users = {
  list: () => data<{ items: StaffUser[] }>(adminApi.get("/admin/users")).then((r) => r.items),
  create: (body: { username: string; name: string; email: string; phone: string; role: Role; password: string }) => data<StaffUser>(adminApi.post("/admin/users", body)),
  update: (id: string, body: Partial<Pick<StaffUser, "username" | "name" | "email" | "phone" | "role" | "isActive">> & { password?: string }) => data<StaffUser>(adminApi.patch(`/admin/users/${id}`, body)),
  resetTotp: (id: string) => adminApi.post(`/admin/users/${id}/reset-2fa`),
  audit: (params: Record<string, string | number | undefined>) => data<Paged<AuditEntry>>(adminApi.get("/admin/audit", { params })),
};

type Params = Record<string, string | number | undefined>;

export const orders = {
  list: (params: Params) => data<OrderList>(adminApi.get("/admin/orders", { params })),
  pulse: () => data<Pulse>(adminApi.get("/admin/orders/pulse")),
  get: (id: string) => data<OrderDetail>(adminApi.get(`/admin/orders/${id}`)),
  setStatus: (id: string, body: { status: OrderStatus; note?: string; cancelReason?: string; carrierName?: string; trackingNumber?: string }) =>
    data<OrderDetail>(adminApi.post(`/admin/orders/${id}/status`, body)),
  logCall: (id: string, body: { outcome: CallOutcome; note?: string; callbackAt?: string; cancelReason?: string }) =>
    data<OrderDetail>(adminApi.post(`/admin/orders/${id}/calls`, body)),
  update: (id: string, body: Record<string, unknown>) => data<OrderDetail>(adminApi.patch(`/admin/orders/${id}`, body)),
  setItems: (id: string, items: { variantId: string; qty: number }[]) => data<OrderDetail>(adminApi.put(`/admin/orders/${id}/items`, { items })),
  /** Same filters as the list (D-066). `csv-lines`: one row per order line. */
  exportUrl: (params: Params, format: "xlsx" | "csv" | "csv-lines" = "xlsx") => {
    const q = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => Boolean(e[1])).map(([k, v]) => [k, String(v)]));
    if (format === "csv-lines") q.set("lines", "true");
    return `/api/v1/admin/orders/export.${format === "xlsx" ? "xlsx" : "csv"}${q.size ? `?${q}` : ""}`;
  },
};

/** Most recent orders one export holds (server EXPORT_LIMIT, D-066). */
export const ORDER_EXPORT_LIMIT = 5000;

export const blacklist = {
  list: (params: ListQuery) => data<Paged<BlacklistEntry>>(adminApi.get("/admin/blacklist", { params })),
  add: (phone: string, reason: string) => data<BlacklistEntry>(adminApi.post("/admin/blacklist", { phone, reason })),
  remove: (phone: string) => adminApi.delete(`/admin/blacklist/${encodeURIComponent(phone)}`),
};

export const stock = {
  list: (params: Params) => data<StockList>(adminApi.get("/admin/stock", { params })),
  movements: (params: Params) => data<Paged<StockMovement>>(adminApi.get("/admin/stock/movements", { params })),
  adjust: (body: { variantId: string; reason: "RECEPTION" | "RETOUR" | "CASSE"; quantity: number; note?: string } | { variantId: string; reason: "INVENTAIRE"; counted: number; note?: string }) =>
    data<{ stock: number; reserved: number; available: number; delta: number }>(adminApi.post("/admin/stock/adjust", body)),
  setThreshold: (id: string, lowStockThreshold: number) => adminApi.patch(`/admin/stock/${id}`, { lowStockThreshold }),
  /** D-082: one full bottle off the shelf, its ml into the décant pool. */
  openBottle: (variantId: string) => data<{ ml: number; stock: number; openMl: number; reservedMl: number }>(adminApi.post("/admin/stock/open-bottle", { variantId })),
  /** D-082: ml lost (CASSE) or measured (INVENTAIRE) in an opened bottle. */
  adjustOpenMl: (body: { variantId: string; reason: "CASSE"; ml: number; note?: string } | { variantId: string; reason: "INVENTAIRE"; counted: number; note?: string }) =>
    data<{ openMl: number; reservedMl: number; deltaMl: number }>(adminApi.post("/admin/stock/open-ml", body)),
  import: (file: File, dryRun: boolean) => {
    const fd = new FormData();
    fd.append("file", file);
    return data<ImportReport>(adminApi.post(`/admin/stock/import?dryRun=${dryRun}`, fd, { timeout: 120_000 }));
  },
  /** The file sent back with an « erreur » column and the lines to fix tinted (D-093). */
  importReport: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return data<Blob>(adminApi.post("/admin/stock/import/report", fd, { responseType: "blob", timeout: 120_000 }));
  },
  /** The xlsx import model, built by the server from the live brands and categories (D-062). */
  template: () => data<Blob>(adminApi.get("/admin/stock/import/template", { responseType: "blob", timeout: 60_000 })),
};

export const delivery = {
  list: () => data<{ items: Wilaya[]; ratesNeedReview: boolean }>(adminApi.get("/admin/delivery")),
  update: (code: number, body: Partial<Pick<Wilaya, "homeFeeDa" | "deskFeeDa" | "homeEnabled" | "deskEnabled" | "delayMinDays" | "delayMaxDays">>) =>
    data<Wilaya>(adminApi.patch(`/admin/delivery/${code}`, body)),
  /** The whole table in one request: every row is saved, or none (D-092). */
  save: (rows: (Partial<Pick<Wilaya, "homeFeeDa" | "deskFeeDa" | "homeEnabled" | "deskEnabled" | "delayMinDays" | "delayMaxDays">> & { code: number })[]) =>
    data<{ updated: number }>(adminApi.put("/admin/delivery", { rows })),
  bulk: (body: { codes: number[]; set?: Record<string, number | boolean>; adjust?: { homeDa?: number; deskDa?: number } }) =>
    data<{ updated: number }>(adminApi.post("/admin/delivery/bulk", body)),
  /** Public endpoints, shared with checkout (readable by every role). */
  rates: () => data<{ items: Omit<Wilaya, "_count">[] }>(adminApi.get("/store/delivery")).then((r) => r.items),
  communes: (code: number) => data<{ items: Commune[] }>(adminApi.get(`/store/delivery/${code}/communes`)).then((r) => r.items),
};

export const settings = {
  all: () => data<AllSettings>(adminApi.get("/admin/settings")),
  save: <K extends keyof AllSettings>(key: K, value: NonNullable<AllSettings[K]>) => data<NonNullable<AllSettings[K]>>(adminApi.put(`/admin/settings/${key}`, value)),
  /** Public store info (used by print documents, readable by every role). */
  publicStore: () => data<{ store: AllSettings["store"] }>(adminApi.get("/store/settings")).then((r) => r.store),
};

export const pages = {
  list: () => data<{ items: CmsPageRow[] }>(adminApi.get("/admin/pages")).then((r) => r.items),
  get: (id: string) => data<CmsPage>(adminApi.get(`/admin/pages/${id}`)),
  save: (body: Omit<CmsPage, "id" | "updatedAt" | "system" | "needsReview" | "slug"> & { slug?: string }, id?: string) =>
    data<CmsPage>(id ? adminApi.put(`/admin/pages/${id}`, body) : adminApi.post("/admin/pages", body)),
  remove: (id: string) => adminApi.delete(`/admin/pages/${id}`),
};

export const pos = {
  lookup: (code: string) => data<PosItem>(adminApi.get("/admin/pos/lookup", { params: { code } })),
  search: (q: string) => data<{ items: PosItem[] }>(adminApi.get("/admin/pos/search", { params: { q } })).then((r) => r.items),
  sell: (body: { items: { variantId: string; qty: number }[]; customerName?: string; phone?: string; note?: string; discount?: SaleDiscount; idempotencyKey?: string }) =>
    data<SaleResult>(adminApi.post("/admin/pos/sales", body)),
  sales: (params: { day?: string; seller?: "me" | "all" }) => data<SalesDay>(adminApi.get("/admin/pos/sales", { params })),
  receipt: (id: string) => data<ReceiptData>(adminApi.get(`/admin/pos/sales/${id}/receipt`)),
};

export const dashboard = {
  stats: (params: { from?: string; to?: string }) => data<DashboardStats>(adminApi.get("/admin/dashboard/stats", { params })),
};

function form(files: File[]) {
  const fd = new FormData();
  for (const f of files) fd.append("images", f);
  return fd;
}
