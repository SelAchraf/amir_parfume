/**
 * Idempotency keys (error-handling audit E1, E2, D-094). One key per attempt: sending the same thing again (a
 * retry after a lost answer, a double tap, a reload) reuses it, so the server answers with what it already made;
 * changing what is sent starts a new attempt with a new key.
 */
export function newKey(): string {
  const c = globalThis.crypto;
  if (typeof c?.randomUUID === "function") return c.randomUUID();
  const b = c.getRandomValues(new Uint8Array(16));
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("").replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");
}

type Stored = { key: string; sig: string };
/** Where storage is blocked, the attempt is still remembered for as long as the page stays open. */
const memory = new Map<string, Stored>();

/** The key for sending `payload` now: the stored one if the payload is the same as last time, else a new one, stored. */
export function keyFor(store: Storage | null, name: string, payload: unknown): string {
  const sig = JSON.stringify(payload);
  try {
    const prev = (JSON.parse(store?.getItem(name) ?? "null") as Stored | null) ?? memory.get(name);
    if (prev && prev.sig === sig && typeof prev.key === "string") return prev.key;
  } catch {
    // unreadable: start a new attempt
  }
  const key = newKey();
  memory.set(name, { key, sig });
  try {
    store?.setItem(name, JSON.stringify({ key, sig } satisfies Stored));
  } catch {
    // storage blocked: the key still protects retries within this page
  }
  return key;
}

/** The attempt went through: the next one is a new order or sale. */
export function forgetKey(store: Storage | null, name: string) {
  memory.delete(name);
  try {
    store?.removeItem(name);
  } catch {
    // nothing kept
  }
}

/** sessionStorage / localStorage, or null where the browser blocks them (in-app browsers, private mode). */
export const safeStorage = (kind: "session" | "local"): Storage | null => {
  try {
    return kind === "session" ? window.sessionStorage : window.localStorage;
  } catch {
    return null;
  }
};
