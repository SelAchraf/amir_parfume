import { describe, expect, it } from "vitest";
import { clientIp } from "./client-ip.js";

const KEY = "k".repeat(40);
const req = (headers: Record<string, string>, ip = "10.0.0.5") => ({
  ip,
  get: (name: string) => headers[name.toLowerCase()],
});

describe("clientIp", () => {
  it("uses the visitor IP named by the web process when the key matches", () => {
    expect(clientIp(req({ "x-visitor-ip": "41.200.1.7", "x-internal-key": KEY }), KEY)).toBe("41.200.1.7");
    expect(clientIp(req({ "x-visitor-ip": "2001:db8::1", "x-internal-key": KEY }), KEY)).toBe("2001:db8::1");
  });

  it("ignores the header without the right key", () => {
    expect(clientIp(req({ "x-visitor-ip": "41.200.1.7" }), KEY)).toBe("10.0.0.5");
    expect(clientIp(req({ "x-visitor-ip": "41.200.1.7", "x-internal-key": "wrong" }), KEY)).toBe("10.0.0.5");
  });

  it("ignores it when no key is configured", () => {
    expect(clientIp(req({ "x-visitor-ip": "41.200.1.7", "x-internal-key": KEY }), undefined)).toBe("10.0.0.5");
  });

  it("ignores a value that is not an IP", () => {
    expect(clientIp(req({ "x-visitor-ip": "41.200.1.7, 1.1.1.1", "x-internal-key": KEY }), KEY)).toBe("10.0.0.5");
    expect(clientIp(req({ "x-visitor-ip": "localhost", "x-internal-key": KEY }), KEY)).toBe("10.0.0.5");
  });
});
