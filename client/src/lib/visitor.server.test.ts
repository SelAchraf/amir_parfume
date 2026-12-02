// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { api, setServerHeaders } from "~/services/api";
import { requestMiddleware, visitorHeaders, visitorIpFrom, withVisitor } from "./visitor.server";

const KEY = "k".repeat(40);
afterEach(() => {
  vi.unstubAllGlobals();
  setServerHeaders(() => ({}));
});

describe("visitor IP for SSR api calls (D-050)", () => {
  it("reads X-Real-IP and rejects anything that is not one IP", () => {
    expect(visitorIpFrom(new Headers({ "x-real-ip": "41.200.1.7" }))).toBe("41.200.1.7");
    expect(visitorIpFrom(new Headers({ "x-real-ip": "1.1.1.1, 2.2.2.2" }))).toBeUndefined();
    expect(visitorIpFrom(new Headers({ "x-forwarded-for": "41.200.1.7" }))).toBeUndefined();
  });

  it("sends the visitor and the key only when both are known", () => {
    withVisitor("41.200.1.7", () => {
      expect(visitorHeaders(KEY)).toEqual({ "X-Visitor-IP": "41.200.1.7", "X-Internal-Key": KEY });
      expect(visitorHeaders(undefined)).toEqual({});
    });
    withVisitor(undefined, () => expect(visitorHeaders(KEY)).toEqual({}));
    expect(visitorHeaders(KEY)).toEqual({});
  });

  it("keeps each request's visitor through the loaders' fetch calls", async () => {
    const f = vi.fn().mockImplementation(() => Promise.resolve(new Response("{}")));
    vi.stubGlobal("fetch", f);
    setServerHeaders(() => visitorHeaders(KEY));
    const run = (ip: string) =>
      requestMiddleware(
        { request: new Request("http://web/", { headers: { "x-real-ip": ip } }), params: {}, context: {} as never, url: new URL("http://web/"), pattern: "/" } as never,
        async () => {
          await new Promise((r) => setTimeout(r, 5));
          await api.get("/store/home");
          return new Response("ok");
        },
      );
    await Promise.all([run("41.200.1.7"), run("105.100.2.9")]);
    const sent = f.mock.calls.map((c) => (c[1] as RequestInit).headers as Record<string, string>);
    expect(sent.map((h) => h["X-Visitor-IP"]).sort()).toEqual(["105.100.2.9", "41.200.1.7"]);
    expect(sent.every((h) => h["X-Internal-Key"] === KEY)).toBe(true);
  });
});
