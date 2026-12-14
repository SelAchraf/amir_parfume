import { afterEach, expect, it, vi } from "vitest";
import { HttpError } from "~/services/api";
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

// Security audit S6: a hand-edited query string (?sort=evil, ?page=-1) gives the listing without the refused filters, never a 500.
it("drops the filters the api refuses and keeps the rest", async () => {
  const refused = new HttpError(400, { error: { code: "BAD_REQUEST", fields: [{ path: "query.sort", message: "x" }, { path: "query.page", message: "x" }] } });
  const listing = { items: [], total: 0 } as unknown as Listing;
  const products = vi.spyOn(store, "products").mockRejectedValueOnce(refused).mockResolvedValueOnce(listing);
  const url = new URL("http://x/parfums/femme?q=oud&inStock=1&sort=evil&page=-1");
  const res = await loader({ request: new Request(url), url, params: { gender: "femme" } } as unknown as Parameters<typeof loader>[0]);
  expect(products).toHaveBeenLastCalledWith({ pageSize: 24, gender: "FEMME", q: "oud", inStock: "1" });
  expect(res.listing).toBe(listing);
  expect(res.filtered).toBe(true);
});

it("falls back to the bare scope when the refusal names no filter, and lets other errors through", async () => {
  const listing = { items: [], total: 0 } as unknown as Listing;
  const products = vi.spyOn(store, "products").mockRejectedValueOnce(new HttpError(400, null)).mockResolvedValueOnce(listing);
  const url = new URL("http://x/decants?priceMin=abc&q=oud");
  expect((await loader({ request: new Request(url), url, params: {} } as unknown as Parameters<typeof loader>[0])).listing).toBe(listing);
  expect(products).toHaveBeenLastCalledWith({ pageSize: 24, decant: "1" });
  products.mockReset().mockRejectedValue(new HttpError(503, null));
  await expect(loader({ request: new Request(url), url, params: {} } as unknown as Parameters<typeof loader>[0])).rejects.toBeInstanceOf(HttpError);
  expect(products).toHaveBeenCalledTimes(1);
});

// Found by the step-4 re-run: on /parfums, gender comes from the address like any filter, and pageSize is the loader's own.
it("drops a refused gender typed in the address, and never takes pageSize from it", async () => {
  const listing = { items: [], total: 0 } as unknown as Listing;
  const refused = new HttpError(400, { error: { fields: [{ path: "query.gender", message: "x" }] } });
  const products = vi.spyOn(store, "products").mockRejectedValueOnce(refused).mockResolvedValueOnce(listing);
  const url = new URL("http://x/parfums?gender=x&pageSize=500&inStock=1");
  const res = await loader({ request: new Request(url), url, params: {} } as unknown as Parameters<typeof loader>[0]);
  expect(products.mock.calls[0]?.[0]).toEqual({ pageSize: 24, gender: "x", inStock: "1" });
  expect(products).toHaveBeenLastCalledWith({ pageSize: 24, inStock: "1" });
  expect(res.listing).toBe(listing);
});

