import { afterEach, describe, expect, it, vi } from "vitest";
import { data } from "react-router";
import { failureOf, isChunkError, reloadOnce, retryable } from "./failure";

const thrown = (fn: () => never) => {
  try { fn(); } catch (e) { return e; }
  return null;
};
// react-router's `data()` makes a DataWithResponseInit; loaders throw it and the router turns it into an ErrorResponse.
const response = (status: number, body: unknown) => {
  const d = data(body, { status }) as unknown as { data: unknown; init: { status: number } };
  return { status: d.init.status, statusText: "", internal: false, data: d.data };
};

afterEach(() => sessionStorage.clear());

describe("what an error page says (D-094)", () => {
  it("names each kind", () => {
    expect(failureOf(response(404, null)).kind).toBe("notFound");
    expect(failureOf(response(410, null)).kind).toBe("gone");
    expect(failureOf(response(429, { kind: "busy" })).kind).toBe("busy");
    expect(failureOf(response(503, { kind: "unavailable", requestId: "r-1234567" }))).toEqual({ kind: "unavailable", requestId: "r-1234567" });
    expect(failureOf(new TypeError("Failed to fetch")).kind).toBe("unavailable");
    expect(failureOf(new Error("render bug")).kind).toBe("error");
    expect(thrown(() => { throw new Error("x"); })).toBeInstanceOf(Error);
  });

  it("offers a retry only where one can help", () => {
    expect(retryable("notFound")).toBe(false);
    expect(retryable("unavailable")).toBe(true);
  });

  it("reloads once for a chunk gone after a deploy, never in a loop", () => {
    const reload = vi.fn();
    vi.spyOn(window, "location", "get").mockReturnValue({ ...window.location, reload } as Location);
    expect(isChunkError(new TypeError("Failed to fetch dynamically imported module: /assets/x.js"))).toBe(true);
    expect(isChunkError(new Error("other"))).toBe(false);
    expect(reloadOnce()).toBe(true);
    expect(reloadOnce()).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
    vi.restoreAllMocks();
  });
});
