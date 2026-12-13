import { afterEach, describe, expect, it, vi } from "vitest";
import { api, apiError, HttpError, isUnavailable } from "./api";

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

describe("one failure shape (D-094)", () => {
  it("an HTML 502 from nginx is a 502 with no body, never a SyntaxError", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>502 Bad Gateway</html>", { status: 502 })));
    const err = await api.get("/x").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(HttpError);
    expect(apiError(err)).toMatchObject({ status: 502, kind: "http", retryable: true });
    expect(isUnavailable(apiError(err))).toBe(true);
  });

  it("reads code, fields (or the older details), request id and Retry-After", async () => {
    const body = { error: { code: "VALIDATION", message: "x", details: [{ path: "body.phone", code: "PHONE_INVALID", message: "y" }], requestId: "req-12345678" } };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 400 })));
    const f = apiError(await api.post("/store/orders", {}).catch((e: unknown) => e));
    expect(f).toMatchObject({ status: 400, code: "VALIDATION", requestId: "req-12345678", retryable: false });
    expect(f.fields?.[0]?.code).toBe("PHONE_INVALID");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 429, headers: { "Retry-After": "12", "X-Request-Id": "hdr-12345678" } })));
    const busy = await api.get("/x").catch((e: unknown) => e);
    expect(busy).toMatchObject({ status: 429, retryAfter: 12, requestId: "hdr-12345678" });
    expect(apiError(busy)).toMatchObject({ retryable: true, requestId: "hdr-12345678" });
  });

  it("tells a timeout, an offline device and a dropped connection apart", async () => {
    const timeout = Object.assign(new Error("t"), { name: "TimeoutError" });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(timeout));
    expect(apiError(await api.get("/x").catch((e: unknown) => e)).kind).toBe("timeout");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    expect(apiError(await api.get("/x").catch((e: unknown) => e)).kind).toBe("network");
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    expect(apiError(await api.get("/x").catch((e: unknown) => e))).toMatchObject({ kind: "offline", status: 0, retryable: true });
    online.mockRestore();
  });

  it("a refusal is not « unavailable »", () => {
    expect(isUnavailable(apiError(new HttpError(409, null)))).toBe(false);
    expect(isUnavailable(apiError(new HttpError(500, null)))).toBe(true);
  });
});
