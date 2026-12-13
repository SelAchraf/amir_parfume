import { afterEach, describe, expect, it } from "vitest";
import { forgetKey, keyFor, newKey } from "./attempt-key";

afterEach(() => sessionStorage.clear());

describe("one key per attempt (audit E1, E2)", () => {
  it("is the shape the server accepts", () => {
    expect(newKey()).toMatch(/^[A-Za-z0-9-]{16,64}$/);
  });

  it("stays the same while the payload does, changes with it, and is forgotten after success", () => {
    const a = keyFor(sessionStorage, "k", { items: [1], phone: "x" });
    expect(keyFor(sessionStorage, "k", { items: [1], phone: "x" })).toBe(a);
    const b = keyFor(sessionStorage, "k", { items: [2], phone: "x" });
    expect(b).not.toBe(a);
    forgetKey(sessionStorage, "k");
    expect(keyFor(sessionStorage, "k", { items: [2], phone: "x" })).not.toBe(b);
  });

  it("survives unreadable storage and works without storage", () => {
    sessionStorage.setItem("k", "{not json");
    const a = keyFor(sessionStorage, "k", { n: 1 });
    expect(a).toMatch(/^[A-Za-z0-9-]{16,64}$/);
    const m = keyFor(null, "m", { n: 1 });
    expect(keyFor(null, "m", { n: 1 })).toBe(m);
  });
});
