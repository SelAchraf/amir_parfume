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

// D-087: every listing searches within itself; `q` joins the scope and the other filters, and marks the page as filtered.
it.each([
  ["/parfums/femme?q=%20vanille%20&inStock=1", { gender: "femme" }, { gender: "FEMME", q: "vanille", inStock: "1" }],
  ["/ar/marques/lattafa?q=oud", { slug: "lattafa" }, { brand: "lattafa", q: "oud" }],
  ["/decants?q=oud&page=2", {}, { decant: "1", q: "oud", page: "2" }],
])("passes q with the scope on %s", async (href, params, expected) => {
  vi.spyOn(store, "brand").mockResolvedValue({ slug: "lattafa", name: "Lattafa" } as never);
  const products = vi.spyOn(store, "products").mockResolvedValue({ items: [], total: 0 } as unknown as Listing);
  const url = new URL(`http://x${href}`);
  const res = await loader({ request: new Request(url), url, params } as unknown as Parameters<typeof loader>[0]);
  expect(products).toHaveBeenCalledWith({ pageSize: 24, ...expected });
  expect(res.q).toBe(expected.q);
  expect(res.filtered).toBe(true);
});

it("cuts q to the server's limit and ignores an empty one", async () => {
  const products = vi.spyOn(store, "products").mockResolvedValue({ items: [], total: 0 } as unknown as Listing);
  for (const [q, sent] of [["a".repeat(120), "a".repeat(80)], ["   ", undefined]] as const) {
    const url = new URL(`http://x/parfums?q=${q}`);
    await loader({ request: new Request(url), url, params: {} } as unknown as Parameters<typeof loader>[0]);
    expect(products.mock.lastCall?.[0]).toEqual(sent ? { pageSize: 24, q: sent } : { pageSize: 24 });
  }
});
