import { data, redirect } from "react-router";
import { api, apiError, HttpError, isUnavailable, type ApiFailure } from "./api";
import { currentRequestId } from "./request-id";
import type { Locale } from "~/lib/i18n";
import { localizePath } from "~/lib/paths";
import type { Brand, Category, Commune, Home, Listing, Nav, Page, Product, Quote, Settings, Tracked, Wilaya } from "~/types/store";

/** What an error page needs to know when the api failed (D-094). Travels as the route error's data. */
export type PageFailure = { kind: "unavailable" | "busy"; requestId?: string };

/**
 * Store API for loaders. Maps API outcomes to HTTP semantics the browser and crawlers see:
 * 301 → redirect (moved slug), 404 → not found, 410 → gone; the api down, hung or failing → 503, its rate
 * limit → 429, both with Retry-After and the request id for the error page (error-handling audit E6).
 */
async function get<T>(url: string, params?: Record<string, string | number | undefined>): Promise<T> {
  try {
    return await api.get<T>(`/store${url}`, params);
  } catch (err) {
    // Loaders run on the server: the browser bundle (components calling `store` with their own catch) drops this.
    if (import.meta.env.SSR && err instanceof HttpError) {
      if (err.status === 404 || err.status === 410) throw data(null, { status: err.status });
      // A slug the api refuses (« Lattafa_Khamrah », an accent) names no page: 404, never a 500 (SEO audit G1).
      if (err.status === 400 && /^\/(products|categories|brands|pages)\/[^/]+$/.test(url)) throw data(null, { status: 404 });
      if (err.status === 301) throw new MovedTo((err.body as { movedTo: string }).movedTo);
      const f = apiError(err);
      if (err.status === 429 || isUnavailable(f)) {
        const busy = err.status === 429;
        logFailure(url, f);
        const failure: PageFailure = { kind: busy ? "busy" : "unavailable", requestId: f.requestId ?? currentRequestId() };
        throw data(failure, { status: busy ? 429 : 503, headers: { "Retry-After": String(err.retryAfter ?? (busy ? 60 : 30)) } });
      }
    }
    throw err;
  }
}

/** The web process's own log: one JSON line per failed api call, path without its query (it may hold a search). */
function logFailure(url: string, f: ApiFailure) {
  console.error(JSON.stringify({ level: "error", msg: "api call failed", requestId: f.requestId ?? currentRequestId(), path: `/store${url}`, status: f.status, kind: f.kind, code: f.code }));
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

export type { ApiIssue } from "./api";
