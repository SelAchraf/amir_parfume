import { frenchSpaces } from "~/lib/format";

/** A French dictionary with `frenchSpaces` applied to every string, once when it is loaded (« Besoin d’aide ? » never breaks before « ? »). */
export function frenchDict<T>(value: T): T {
  if (typeof value === "string") return frenchSpaces(value) as T;
  if (Array.isArray(value)) return value.map(frenchDict) as T;
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, frenchDict(v)])) as T;
  return value;
}
