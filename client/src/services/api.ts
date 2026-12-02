/**
 * Minimal fetch client for the storefront (no axios: keeps shop pages within the JS budget).
 * Same-origin `/api/v1` in the browser (cookies stay first-party); SSR loaders reach the api
 * process directly through API_INTERNAL_URL.
 */
const BASE =
  typeof window === "undefined" ? `${process.env.API_INTERNAL_URL ?? "http://localhost:4000"}/api/v1` : "/api/v1";

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly body: unknown,
  ) {
    super(`HTTP ${status}`);
  }
}

type Query = Record<string, string | number | undefined>;

/** Extra headers on server-side calls (the visitor's IP, D-050); set once by the server entry. */
let serverHeaders: () => Record<string, string> = () => ({});
export function setServerHeaders(fn: () => Record<string, string>) {
  serverHeaders = fn;
}

function url(path: string, query?: Query) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined && v !== "") qs.set(k, String(v));
  const s = qs.toString();
  return `${BASE}${path}${s ? `?${s}` : ""}`;
}

async function request<T>(method: "GET" | "POST", path: string, opts: { query?: Query; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url(path, opts.query), {
      method,
      credentials: "same-origin",
      redirect: "manual",
      headers: {
        Accept: "application/json",
        ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(typeof window === "undefined" ? serverHeaders() : {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new HttpError(0, null); // network failure / timeout
  }
  const text = await res.text();
  const body: unknown = text ? JSON.parse(text) : null;
  if (!res.ok) throw new HttpError(res.status, body);
  return body as T;
}

export const api = {
  get: <T>(path: string, query?: Query) => request<T>("GET", path, { query }),
  post: <T>(path: string, body: unknown) => request<T>("POST", path, { body }),
};
