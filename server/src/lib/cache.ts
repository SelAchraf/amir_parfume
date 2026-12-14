/**
 * Short-TTL in-memory cache for public reads (catalog index, settings, delivery rates).
 * Any successful admin write clears it (see routes.ts), so edits show up immediately.
 */
type Entry = { value: unknown; expires: number };
const store = new Map<string, Entry>();
const inflight = new Map<string, Promise<unknown>>();

export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = store.get(key);
  if (hit && hit.expires > Date.now()) return hit.value as T;
  // Concurrent misses share one load.
  const pending = inflight.get(key);
  if (pending) return pending as Promise<T>;
  const p: Promise<T> = load()
    .then((value) => {
      // Cleared while loading (server audit B7): the caller gets its answer, but old data is never kept.
      if (inflight.get(key) === p) store.set(key, { value, expires: Date.now() + ttlMs });
      return value;
    })
    .finally(() => {
      if (inflight.get(key) === p) inflight.delete(key);
    });
  inflight.set(key, p);
  return p;
}

export function invalidateCache() {
  store.clear();
  // A load in flight now holds old data: the next reader starts a fresh one.
  inflight.clear();
}
