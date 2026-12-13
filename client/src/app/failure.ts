import { Component, type ReactNode } from "react";
import { isRouteErrorResponse } from "react-router";

/** What an error page says (D-094): each kind has its own words and its own way forward. */
export type FailureKind = "notFound" | "gone" | "busy" | "unavailable" | "offline" | "error";

export function failureOf(error: unknown): { kind: FailureKind; requestId?: string } {
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  if (isRouteErrorResponse(error)) {
    const requestId = (error.data as { requestId?: string } | null)?.requestId;
    const kind: FailureKind =
      error.status === 404 ? "notFound" : error.status === 410 ? "gone" : error.status === 429 ? "busy"
      : offline ? "offline" : error.status >= 500 ? "unavailable" : "error";
    return { kind, requestId };
  }
  // A client navigation whose data request never got an answer.
  if (offline) return { kind: "offline" };
  if (error instanceof TypeError && /fetch|network|load failed/i.test(error.message)) return { kind: "unavailable" };
  return { kind: "error" };
}

/**
 * `headers` of the routes with an error boundary: a loader's failure brings its own headers (Retry-After on a 503
 * or 429, D-094), which React Router hands only to the boundary that renders. Server-only (not in the browser bundle).
 */
export function passErrorHeaders({ parentHeaders, errorHeaders }: { parentHeaders: Headers; errorHeaders?: Headers }) {
  const out = new Headers(parentHeaders);
  errorHeaders?.forEach((value, key) => out.set(key, value));
  return out;
}

/** Kinds where trying again can work. */
export const retryable = (kind: FailureKind) => kind !== "notFound" && kind !== "gone";

const RELOADED = "amir.reloadedAt";

/**
 * After a deploy, an open tab may ask for a chunk the server no longer has. Reload once to get the new build;
 * never loop: a second failure within a minute shows the error page instead (audit E11).
 */
export function reloadOnce(): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOADED) ?? 0);
    if (Date.now() - last < 60_000) return false;
    sessionStorage.setItem(RELOADED, String(Date.now()));
  } catch {
    return false; // without storage we cannot tell a loop from a first try
  }
  window.location.reload();
  return true;
}

/** A dynamic import() that failed (a chunk gone after a deploy, or the network dropped while loading it). */
export const isChunkError = (err: unknown) =>
  err instanceof Error && /dynamically imported module|Importing a module script failed|error loading dynamically|Failed to fetch dynamically|preload/i.test(err.message);

/**
 * Keeps a widget's render crash inside the widget (D-094): the page around it (price, add to cart, the till)
 * stays usable. Lives here, without JSX, so it adds no chunk of its own to storefront pages (JS budget).
 */
export class Contain extends Component<{ children: ReactNode; fallback?: ReactNode; name: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error(`[${this.props.name}]`, error);
  }
  render() {
    return this.state.failed ? (this.props.fallback ?? null) : this.props.children;
  }
}
