import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";
import { env } from "../config/env.js";

/**
 * TOTP (RFC 6238: HMAC-SHA1, 6 digits, 30 s steps) for optional staff 2FA (D-049).
 * No dependency: the algorithm is a few lines over node:crypto and is tested against the RFC vectors.
 */
export const STEP_S = 30;
const DIGITS = 6;
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s: string): Buffer {
  const clean = s.toUpperCase().replace(/[\s=-]/g, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = ALPHABET.indexOf(ch);
    if (idx < 0) throw new Error("invalid base32");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** RFC 4226 HOTP. `algo` other than sha1 is only for the RFC 6238 test vectors. */
export function hotp(key: Buffer, counter: number, digits = DIGITS, algo: "sha1" | "sha256" | "sha512" = "sha1"): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = createHmac(algo, key).update(msg).digest();
  const offset = (h[h.length - 1] ?? 0) & 0xf;
  const bin = h.readUInt32BE(offset) & 0x7fffffff;
  return String(bin % 10 ** digits).padStart(digits, "0");
}

export const stepAt = (ms: number) => Math.floor(ms / 1000 / STEP_S);

/**
 * Checks `code` at the current step and one step either side (clock drift).
 * Returns the matching step, or null. A step at or before `lastStep` is refused (replay).
 */
export function verifyTotp(key: Buffer, code: string, opts: { now?: number; lastStep?: number | null } = {}): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const current = stepAt(opts.now ?? Date.now());
  for (const step of [current, current - 1, current + 1]) {
    if (opts.lastStep != null && step <= opts.lastStep) continue;
    if (timingSafeCode(hotp(key, step), code)) return step;
  }
  return null;
}

const timingSafeCode = (a: string, b: string) => {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.min(a.length, b.length); i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
};

export const newTotpKey = () => randomBytes(20); // 160 bits, as RFC 4226 recommends

export function otpauthUri(key: Buffer, account: string, issuer = "Amir Parfume") {
  const label = encodeURIComponent(`${issuer}:${account}`);
  const params = new URLSearchParams({ secret: base32Encode(key), issuer, algorithm: "SHA1", digits: String(DIGITS), period: String(STEP_S) });
  return `otpauth://totp/${label}?${params.toString()}`;
}

/*
 * At rest the key is AES-256-GCM encrypted with a key derived from SESSION_SECRET, so a database
 * dump alone does not yield working codes. Rotating SESSION_SECRET therefore disables every
 * enrolled authenticator: staff re-enrol, the owner uses `user:recover` (DEPLOYMENT.md).
 */
const aesKey = () => createHash("sha256").update(`totp-at-rest:${env.SESSION_SECRET}`).digest();

export function sealKey(key: Buffer): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", aesKey(), iv);
  const body = Buffer.concat([c.update(key), c.final()]);
  return `v1.${iv.toString("base64url")}.${c.getAuthTag().toString("base64url")}.${body.toString("base64url")}`;
}

export function openKey(sealed: string): Buffer {
  const [v, iv, tag, body] = sealed.split(".");
  if (v !== "v1" || !iv || !tag || !body) throw new Error("unknown TOTP secret format");
  const d = createDecipheriv("aes-256-gcm", aesKey(), Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(body, "base64url")), d.final()]);
}
