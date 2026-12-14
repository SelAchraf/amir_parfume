import { describe, expect, it } from "vitest";
import { cached, invalidateCache } from "./cache.js";

describe("cached (server audit B7)", () => {
  it("never keeps a value whose load started before the cache was cleared", async () => {
    let release: (v: string) => void = () => undefined;
    const slow = cached("k", 60_000, () => new Promise<string>((ok) => (release = ok)));
    invalidateCache(); // an admin write lands while the old data is still loading
    release("old");
    expect(await slow).toBe("old"); // the caller that asked still gets an answer
    expect(await cached("k", 60_000, async () => "new")).toBe("new");
  });

  it("shares one load between concurrent misses and keeps it for the TTL", async () => {
    invalidateCache();
    let loads = 0;
    const load = async () => ++loads;
    expect(await Promise.all([cached("n", 60_000, load), cached("n", 60_000, load)])).toEqual([1, 1]);
    expect(await cached("n", 60_000, load)).toBe(1);
  });
});
