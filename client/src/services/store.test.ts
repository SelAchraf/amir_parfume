import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { store } from "./store";

// The mapping runs in loaders, on the server.
beforeEach(() => vi.stubEnv("SSR", true));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const failWith = (res: Response | Error) => vi.stubGlobal("fetch", res instanceof Error ? vi.fn().mockRejectedValue(res) : vi.fn().mockResolvedValue(res));
/** What a loader throws: react-router's `data(body, { status })`, which the router turns into the error page's response. */
type Thrown = { data: unknown; init?: { status?: number } };
const statusOf = (e: unknown) => (e as Thrown).init?.status;
const caught = (p: Promise<unknown>) => p.then(() => { throw new Error("expected a failure"); }, (e: unknown) => e);

describe("storefront loaders (D-094)", () => {
  it("an api that does not answer becomes a 503 page with the request id, not a bare 500", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    failWith(new Response(JSON.stringify({ error: { code: "UNAVAILABLE", requestId: "abcd1234-ef" } }), { status: 503 }));
    const err = await caught(store.home());
    expect(statusOf(err)).toBe(503);
    expect((err as Thrown).data).toEqual({ kind: "unavailable", requestId: "abcd1234-ef" });
    failWith(new TypeError("Failed to fetch"));
    const down = await caught(store.home());
    expect(statusOf(down)).toBe(503);
  });

  it("a rate limit becomes a « busy » 429 page", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    failWith(new Response(null, { status: 429, headers: { "Retry-After": "20" } }));
    const err = await caught(store.products({}));
    expect(statusOf(err)).toBe(429);
    expect(((err as Thrown).data as { kind: string }).kind).toBe("busy");
  });

  it("404 and 410 stay what they are", async () => {
    failWith(new Response(null, { status: 410 }));
    const err = await caught(store.product("old"));
    expect(statusOf(err)).toBe(410);
  });
});
