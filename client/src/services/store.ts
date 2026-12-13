import { data, redirect } from "react-router";
import { api, HttpError } from "./api";
import type { Locale } from "~/lib/i18n";
import { localizePath } from "~/lib/paths";
import type { Brand, Category, Commune, Home, Listing, Nav, Page, Product, Quote, Settings, Tracked, Wilaya } from "~/types/store";

/**
 * Store API for loaders. Maps API outcomes to HTTP semantics the browser and crawlers see:
 * 301 → redirect (moved slug), 404 → not found, 410 → gone.
 */
async function get<T>(url: string, params?: Record<string, string | number | undefined>): Promise<T> {
  try {
    return await api.get<T>(`/store${url}`, params);
  } catch (err) {
    if (err instanceof HttpError) {
      if (err.status === 404 || err.status === 410) throw data(null, { status: err.status });
      if (err.status === 301) throw new MovedTo((err.body as { movedTo: string }).movedTo);
    }
    throw err;
  }
}

export class MovedTo extends Error {
  constructor(public readonly slug: string) {
    super("moved");
  }
}

/** Throws a 301 to the same route with the new slug. */
export async function followMoves<T>(load: () => Promise<T>, toPath: (slug: string) => string, locale: Locale): Promise<T> {
  try {
    return await load();
  } catch (err) {
    if (err instanceof MovedTo) throw redirect(localizePath(toPath(err.slug), locale), 301);
    throw err;
  }
}

export const store = {
  settings: () => get<Settings>("/settings"),
  nav: () => get<Nav>("/nav"),
  home: () => get<Home>("/home"),
  products: (params: Record<string, string | number | undefined>) => get<Listing>("/products", params),
  product: (slug: string) => get<Product>(`/products/${encodeURIComponent(slug)}`),
  category: (slug: string) => get<Category>(`/categories/${encodeURIComponent(slug)}`),
  brands: () => get<{ items: Brand[] }>("/brands"),
  brand: (slug: string) => get<Brand>(`/brands/${encodeURIComponent(slug)}`),
  page: (slug: string) => get<Page>(`/pages/${encodeURIComponent(slug)}`),
  delivery: () => get<{ items: Wilaya[] }>("/delivery"),
  communes: (code: number) => get<{ items: Commune[] }>(`/delivery/${code}/communes`),
  quote: (body: { items: { variantId: string; qty: number }[]; wilayaCode?: number; deliveryMode?: "HOME" | "DESK" }) =>
    api.post<Quote>("/store/checkout/quote", body),
  order: (body: unknown) => api.post<{ id: string; number: string; totalDa: number }>("/store/orders", body),
  track: (number: string, phone: string) => api.post<Tracked>("/store/orders/track", { number, phone }),
};

/** A refused field, as the server sends it (D-092): a stable code to translate, the field path, figures for the message. */
export type ApiIssue = { path: string; code?: string; message: string; params?: Record<string, unknown> };

export function apiMessage(err: unknown): { status: number; code?: string; message?: string; details?: ApiIssue[] } {
  if (err instanceof HttpError) {
    const body = err.body as { error?: { code?: string; message?: string; details?: ApiIssue[] } } | null;
    return { status: err.status, code: body?.error?.code, message: body?.error?.message, details: body?.error?.details };
  }
  return { status: 0 };
}
