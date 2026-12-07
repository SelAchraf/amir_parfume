import { afterEach, expect, it, vi } from "vitest";
import { store } from "~/services/store";
import type { Listing } from "~/types/store";
import { loader } from "./listing";

afterEach(() => void vi.restoreAllMocks());

// React Router hands loaders the raw request: `/recherche.data?q=…` when the shopper searches from inside the site.
it.each(["/recherche", "/ar/recherche"])("searches on in-app navigations to %s", async (path) => {
  const products = vi.spyOn(store, "products").mockResolvedValue({ items: [], total: 0 } as unknown as Listing);
  const args = { request: new Request(`http://x${path}.data?q=oud&_routes=a`), url: new URL(`http://x${path}?q=oud&inStock=true`), params: {} };
  const res = await loader(args as unknown as Parameters<typeof loader>[0]);
  expect(res.ctx).toEqual({ kind: "search", q: "oud" });
  expect(products).toHaveBeenCalledWith({ pageSize: 24, q: "oud", inStock: "true" });
});
