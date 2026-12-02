import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, createNonce, securityHeaders } from "./security-headers";

describe("security headers (web app)", () => {
  it("allows scripts only from the site and the request's nonce", () => {
    const csp = contentSecurityPolicy("abc", { https: false });
    expect(csp).toContain("script-src 'self' 'nonce-abc'");
    expect(csp).not.toMatch(/script-src[^;]*unsafe-(inline|eval)/);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    // No third-party script, pixel or analytics origin (D-012); images only from Cloudinary.
    expect(csp.match(/https:\/\/[^\s;]+/g)).toEqual(["https://res.cloudinary.com", "https://www.google.com"]);
    expect(csp).not.toContain("upgrade-insecure-requests");
  });
  it("adds HSTS and upgrades only on HTTPS", () => {
    const h = securityHeaders("n", { https: true });
    expect(h["Strict-Transport-Security"]).toBe("max-age=31536000; includeSubDomains");
    expect(h["Content-Security-Policy"]).toContain("upgrade-insecure-requests");
    expect(securityHeaders("n", { https: false })["Strict-Transport-Security"]).toBeUndefined();
    expect(h["Permissions-Policy"]).toContain("camera=()");
  });
  it("makes a fresh 128-bit nonce each time", () => {
    const a = createNonce();
    expect(atob(a)).toHaveLength(16);
    expect(createNonce()).not.toBe(a);
  });
});
