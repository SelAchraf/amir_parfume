import { redirect } from "react-router";
import type { ListQuery, Paged } from "~/types/admin";

/** Rows per page in every paged admin table (orders, products, stock, activity, brands, notes, blocked numbers). */
export const ADMIN_PAGE_SIZE = 20;

/** `q` and `page` from a list page's URL, made safe for the API (bad page → 1). */
export function listQuery(request: Request, pageSize = ADMIN_PAGE_SIZE): ListQuery {
  const url = new URL(request.url);
  const page = Math.trunc(Number(url.searchParams.get("page")));
  return { q: url.searchParams.get("q")?.trim() || undefined, page: page >= 1 && page <= 10_000 ? page : 1, pageSize };
}

/**
 * A page past the end (the last row of the last page was deleted, or an old link):
 * a redirect to the last page that exists, keeping `q`. Throw it from the loader.
 */
export function pastLastPage(request: Request, list: Paged<unknown>): Response | null {
  if (list.items.length > 0 || list.page <= 1) return null;
  const url = new URL(request.url);
  if (list.pages > 1) url.searchParams.set("page", String(list.pages));
  else url.searchParams.delete("page");
  return redirect(url.pathname + url.search);
}

/**
 * The page buttons of a pager: the first and last pages, the current one with `siblings`
 * on each side, and `"gap"` (…) where pages are skipped. Never more than 2 × siblings + 5 slots,
 * and a gap never stands for a single page (that page is shown instead).
 */
export function pageItems(page: number, pages: number, siblings = 1): (number | "gap")[] {
  const slots = 2 * siblings + 5;
  const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  if (pages <= slots) return range(1, pages);
  const start = Math.max(3, Math.min(page - siblings, pages - 2 * siblings - 2));
  const end = Math.min(pages - 2, Math.max(page + siblings, 2 * siblings + 3));
  // Next to the first and last page, a single skipped page is shown rather than hidden behind a gap.
  const head = start > 3 ? ["gap" as const] : [2];
  const tail = end < pages - 2 ? ["gap" as const] : [pages - 1];
  return [1, ...head, ...range(start, end), ...tail, pages];
}
