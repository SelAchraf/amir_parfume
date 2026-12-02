import axios, { AxiosError } from "axios";
import type {
  Attribute, AttributeValue, AuditEntry, Brand, Category, Me, Note, Paged, ProductDetail, ProductImage, ProductInput, ProductRow, Role, StaffUser,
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

export type ApiError = { status: number; message: string; details?: { path: string; message: string }[] };

/** Normalizes any failure into a French, user-facing message. */
export function toApiError(err: unknown): ApiError {
  if (err instanceof AxiosError) {
    const status = err.response?.status ?? 0;
    const body = err.response?.data as { error?: { message?: string; details?: ApiError["details"] } } | undefined;
    if (status === 0) return { status, message: "Connexion au serveur impossible. Vérifiez la connexion et réessayez." };
    return { status, message: body?.error?.message ?? "Une erreur est survenue", details: body?.error?.details };
  }
  return { status: 0, message: "Une erreur est survenue" };
}

const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data);

export const auth = {
  me: () => data<{ user: Me; csrfToken: string }>(adminApi.get("/auth/me")),
  login: (username: string, password: string) => data<{ user: Me }>(adminApi.post("/auth/login", { username, password })),
  logout: () => adminApi.post("/auth/logout"),
  logoutAll: () => data<{ revoked: number }>(adminApi.post("/auth/logout-all")),
  profile: () => data<StaffUser>(adminApi.get("/auth/profile")),
  saveProfile: (body: { name: string; email: string; phone: string }) => data<StaffUser>(adminApi.patch("/auth/profile", body)),
  changePassword: (currentPassword: string, newPassword: string) => adminApi.post("/auth/password", { currentPassword, newPassword }),
};

const C = "/admin/catalog";
export const catalog = {
  categories: () => data<{ items: Category[] }>(adminApi.get(`${C}/categories`)).then((r) => r.items),
  saveCategory: (body: Partial<Category>, id?: string) =>
    data<Category>(id ? adminApi.patch(`${C}/categories/${id}`, body) : adminApi.post(`${C}/categories`, body)),
  deleteCategory: (id: string) => adminApi.delete(`${C}/categories/${id}`),
  uploadCategoryImage: (id: string, file: File) => data<Category>(adminApi.post(`${C}/categories/${id}/image`, form([file]))),

  brands: () => data<{ items: Brand[] }>(adminApi.get(`${C}/brands`)).then((r) => r.items),
  saveBrand: (body: Partial<Brand>, id?: string) => data<Brand>(id ? adminApi.patch(`${C}/brands/${id}`, body) : adminApi.post(`${C}/brands`, body)),
  deleteBrand: (id: string) => adminApi.delete(`${C}/brands/${id}`),
  uploadBrandLogo: (id: string, file: File) => data<Brand>(adminApi.post(`${C}/brands/${id}/logo`, form([file]))),

  attributes: () => data<{ items: Attribute[] }>(adminApi.get(`${C}/attributes`)).then((r) => r.items),
  saveAttribute: (body: Partial<Attribute>, id?: string) =>
    data<Attribute>(id ? adminApi.patch(`${C}/attributes/${id}`, body) : adminApi.post(`${C}/attributes`, body)),
  deleteAttribute: (id: string) => adminApi.delete(`${C}/attributes/${id}`),
  saveValue: (attributeId: string, body: Partial<AttributeValue>, id?: string) =>
    data<AttributeValue>(id ? adminApi.patch(`${C}/attributes/values/${id}`, body) : adminApi.post(`${C}/attributes/${attributeId}/values`, body)),
  deleteValue: (id: string) => adminApi.delete(`${C}/attributes/values/${id}`),

  notes: () => data<{ items: Note[] }>(adminApi.get(`${C}/notes`)).then((r) => r.items),
  saveNote: (body: Partial<Note>, id?: string) => data<Note>(id ? adminApi.patch(`${C}/notes/${id}`, body) : adminApi.post(`${C}/notes`, body)),
  deleteNote: (id: string) => adminApi.delete(`${C}/notes/${id}`),

  products: (params: Record<string, string | number | undefined>) => data<Paged<ProductRow>>(adminApi.get(`${C}/products`, { params })),
  product: (id: string) => data<ProductDetail>(adminApi.get(`${C}/products/${id}`)),
  saveProduct: (body: ProductInput, id?: string) =>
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
  update: (id: string, body: Partial<Pick<StaffUser, "username" | "name" | "email" | "phone" | "role" | "isActive">>) => data<StaffUser>(adminApi.patch(`/admin/users/${id}`, body)),
  resetPassword: (id: string) => data<{ temporaryPassword: string }>(adminApi.post(`/admin/users/${id}/reset-password`)),
  audit: (params: Record<string, string | number | undefined>) => data<Paged<AuditEntry>>(adminApi.get("/admin/audit", { params })),
};

function form(files: File[]) {
  const fd = new FormData();
  for (const f of files) fd.append("images", f);
  return fd;
}
