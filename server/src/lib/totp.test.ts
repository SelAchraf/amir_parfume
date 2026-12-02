import { describe, expect, it } from "vitest";
import { base32Decode, base32Encode, hotp, openKey, otpauthUri, sealKey, STEP_S, verifyTotp } from "./totp.js";

// RFC 6238 Appendix B: seed "12345678901234567890" (SHA-1), 8 digits.
const SEED = Buffer.from("12345678901234567890");
const VECTORS: [number, string][] = [
  [59, "94287082"],
  [1111111109, "07081804"],
  [1111111111, "14050471"],
  [1234567890, "89005924"],
  [2000000000, "69279037"],
  [20000000000, "65353130"],
];

describe("totp", () => {
  it("matches the RFC 6238 SHA-1 vectors", () => {
    for (const [t, code] of VECTORS) expect(hotp(SEED, Math.floor(t / STEP_S), 8)).toBe(code);
  });

  it("matches the RFC 4226 HOTP vectors (6 digits)", () => {
    const expected = ["755224", "287082", "359152", "969429", "338314", "254676", "287922", "162583", "399871", "520489"];
    expected.forEach((code, i) => expect(hotp(SEED, i)).toBe(code));
  });

  it("round-trips base32 (RFC 4648 vectors)", () => {
    expect(base32Encode(Buffer.from("foobar"))).toBe("MZXW6YTBOI");
    expect(base32Decode("MZXW6YTBOI======").toString()).toBe("foobar");
    expect(base32Decode("mzxw 6ytb oi").toString()).toBe("foobar");
    expect(() => base32Decode("MZ1")).toThrow();
  });

  it("accepts one step of drift either side, refuses replays and malformed codes", () => {
    const now = 1_700_000_000_000;
    const step = Math.floor(now / 1000 / STEP_S);
    expect(verifyTotp(SEED, hotp(SEED, step), { now })).toBe(step);
    expect(verifyTotp(SEED, hotp(SEED, step - 1), { now })).toBe(step - 1);
    expect(verifyTotp(SEED, hotp(SEED, step + 1), { now })).toBe(step + 1);
    expect(verifyTotp(SEED, hotp(SEED, step - 2), { now })).toBeNull();
    expect(verifyTotp(SEED, hotp(SEED, step), { now, lastStep: step })).toBeNull();
    expect(verifyTotp(SEED, "12345", { now })).toBeNull();
    expect(verifyTotp(SEED, "abcdef", { now })).toBeNull();
  });

  it("seals the key so the stored value is neither the key nor reusable after tampering", () => {
    const sealed = sealKey(SEED);
    expect(sealed).not.toContain(base32Encode(SEED));
    expect(openKey(sealed).equals(SEED)).toBe(true);
    expect(sealKey(SEED)).not.toBe(sealed); // fresh IV each time
    const parts = sealed.split(".");
    const body = Buffer.from(parts[3] ?? "", "base64url");
    body[0] = (body[0] ?? 0) ^ 1;
    expect(() => openKey([parts[0], parts[1], parts[2], body.toString("base64url")].join("."))).toThrow();
  });

  it("builds an otpauth URI authenticator apps understand", () => {
    const uri = otpauthUri(SEED, "karim.b");
    expect(uri).toMatch(/^otpauth:\/\/totp\/Amir%20Parfume%3Akarim\.b\?/);
    expect(new URL(uri).searchParams.get("secret")).toBe(base32Encode(SEED));
  });
});
