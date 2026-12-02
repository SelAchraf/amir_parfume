import { afterEach, describe, expect, it, vi } from "vitest";
import { api, HttpError } from "./api";

afterEach(() => vi.unstubAllGlobals());

const reply = (status: number, body: unknown) =>
  vi.fn().mockResolvedValue(new Response(body === null ? null : JSON.stringify(body), { status }));

describe("storefront fetch client", () => {
  it("builds the query string and parses JSON", async () => {
    const f = reply(200, { ok: true });
    vi.stubGlobal("fetch", f);
    expect(await api.get("/store/products", { gender: "HOMME", q: undefined, page: 2 })).toEqual({ ok: true });
    expect(String(f.mock.calls[0]?.[0])).toBe("/api/v1/store/products?gender=HOMME&page=2");
  });

  it("raises HttpError with status and body (301 moved, 404, validation)", async () => {
    vi.stubGlobal("fetch", reply(301, { movedTo: "new-slug" }));
    await expect(api.get("/store/products/old")).rejects.toMatchObject({ status: 301, body: { movedTo: "new-slug" } });
    vi.stubGlobal("fetch", reply(404, { error: { code: "NOT_FOUND" } }));
    await expect(api.get("/x")).rejects.toBeInstanceOf(HttpError);
  });

  it("maps network failures to status 0", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    await expect(api.post("/store/orders", {})).rejects.toMatchObject({ status: 0 });
  });
});
