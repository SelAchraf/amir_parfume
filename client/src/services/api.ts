/**
 * Minimal fetch client for the storefront (no axios: keeps shop pages within the JS budget).
 * Same-origin `/api/v1` in the browser (cookies stay first-party); SSR loaders reach the api
 * process directly through API_INTERNAL_URL.
 */
const BASE =
  typeof window === "undefined" ? `${process.env.API_INTERNAL_URL ?? "http://localhost:4000"}/api/v1` : "/api/v1";

/**
 * Why a call failed (error-handling audit, D-094). `http`: the api (or nginx in front of it) answered with an
 * error status; the others never got an answer: `offline` (the device says so), `timeout` (10 s), `network`
 * (refused, reset, DNS: the shop or the connection is down).
 */
export type FailureKind = "http" | "offline" | "timeout" | "network";

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly body: unknown,
    public readonly kind: FailureKind = "http",
    public readonly requestId?: string,
    public readonly retryAfter?: number,
  ) {
    super(`HTTP ${status}${kind === "http" ? "" : ` (${kind})`}`);
  }
}

/** A refused field, as the server sends it (D-092): a stable code to translate, the field path, figures for the message. */
export type ApiIssue = { path: string; code?: string; message: string; params?: Record<string, unknown> };

/** Any failure in one shape, for every page (D-094). `retryable`: sending the same request again may work. */
export type ApiFailure = { status: number; kind: FailureKind; code?: string; message?: string; fields?: ApiIssue[]; requestId?: string; retryable: boolean };

export function apiError(err: unknown): ApiFailure {
  if (!(err instanceof HttpError)) return { status: 0, kind: "network", retryable: true };
  const e = (err.body as { error?: { code?: string; message?: string; fields?: ApiIssue[]; details?: ApiIssue[]; requestId?: string } } | null)?.error;
  const transient = err.kind !== "http" || err.status === 429 || err.status === 502 || err.status === 503 || err.status === 504;
  return {
    status: err.status, kind: err.kind, code: e?.code, message: e?.message, fields: e?.fields ?? e?.details,
    requestId: e?.requestId ?? err.requestId, retryable: transient,
  };
}

/** The shop (or the connection) is down rather than refusing this request: no answer, or a gateway error. */
export const isUnavailable = (f: Pick<ApiFailure, "status" | "kind">) => f.kind !== "http" || f.status >= 500;

type Query = Record<string, string | number | undefined>;

/** Extra headers on server-side calls (the visitor's IP, D-050; the request id, D-094); set once by the server entry. */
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

const TIMEOUT_MS = 10_000;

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
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    const kind: FailureKind =
      (err as { name?: string } | null)?.name === "TimeoutError" ? "timeout"
      : typeof navigator !== "undefined" && navigator.onLine === false ? "offline"
      : "network";
    throw new HttpError(0, null, kind);
  }
  const text = await res.text();
  // nginx answers a stopped api with an HTML 502: never let that become a SyntaxError (audit E10).
  let body: unknown;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!res.ok) {
    const after = Number(res.headers.get("retry-after"));
    throw new HttpError(res.status, body, "http", res.headers.get("x-request-id") ?? undefined, Number.isFinite(after) && after > 0 ? after : undefined);
  }
  return body as T;
}

export const api = {
  get: <T>(path: string, query?: Query) => request<T>("GET", path, { query }),
  post: <T>(path: string, body: unknown) => request<T>("POST", path, { body }),
};
