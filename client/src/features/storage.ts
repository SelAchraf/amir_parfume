/** localStorage that never throws (private mode, blocked storage, SSR). */
export const storage = {
  get<T>(key: string, fallback: T): T {
    if (typeof window === "undefined") return fallback;
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  },
  /**
   * A stored list, keeping only the entries `ok` accepts. Anything else (an object, a string, a line saved by an
   * older version) is dropped instead of breaking every page that renders it (error-handling audit E4).
   */
  list<T>(key: string, ok: (x: unknown) => x is T): T[] {
    const v = storage.get<unknown>(key, []);
    return Array.isArray(v) ? v.filter(ok) : [];
  },
  set(key: string, value: unknown) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // storage unavailable: the cart simply lives for this visit
    }
  },
};
