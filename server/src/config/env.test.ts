import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { parseEnv } from "./env.js";

const base = {
  DATABASE_URL: "postgresql://u:p@localhost:5432/db",
  CORS_ORIGINS: "http://localhost:5173, https://amir.example",
  PUBLIC_SITE_URL: "https://amir.example",
  SESSION_SECRET: "x".repeat(40),
};

describe("parseEnv", () => {
  it("parses a valid environment with defaults", () => {
    const env = parseEnv(base);
    expect(env.PORT).toBe(4000);
    expect(env.NODE_ENV).toBe("development");
    expect(env.CORS_ORIGINS).toEqual(["http://localhost:5173", "https://amir.example"]);
  });
  it("lists every invalid variable", () => {
    expect(() => parseEnv({ ...base, SESSION_SECRET: "short", DATABASE_URL: "mysql://x" })).toThrow(
      /SESSION_SECRET[\s\S]*DATABASE_URL|DATABASE_URL[\s\S]*SESSION_SECRET/,
    );
  });
  it("rejects a non-URL origin", () => {
    expect(() => parseEnv({ ...base, CORS_ORIGINS: "not a url" })).toThrow(/CORS_ORIGINS/);
  });  // Security audit S5: a production api never listens on every interface by accident, nor loses the visitor IP from SSR.
  it("requires HOST and INTERNAL_API_KEY in production", () => {
    expect(() => parseEnv({ ...base, NODE_ENV: "production" })).toThrow(/HOST[\s\S]*INTERNAL_API_KEY/);
    expect(() => parseEnv({ ...base, NODE_ENV: "production", HOST: "127.0.0.1" })).toThrow(/INTERNAL_API_KEY/);
    const env = parseEnv({ ...base, NODE_ENV: "production", HOST: "127.0.0.1", INTERNAL_API_KEY: "k".repeat(64) });
    expect(env.HOST).toBe("127.0.0.1");
    // Development and tests keep both optional.
    expect(() => parseEnv(base)).not.toThrow();
  });
});

// Security audit S1: the committed example once held a live Cloudinary secret. Secrets in it stay empty or placeholders.
describe(".env.example", () => {
  const SECRETS = ["SESSION_SECRET", "INTERNAL_API_KEY", "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET", "CLOUDINARY_URL", "SUPERADMIN_PASSWORD", "SEED_DEMO_PASSWORD"];
  const lines = readFileSync(new URL("../../.env.example", import.meta.url), "utf8").split(/\r?\n/);
  const active = new Map(lines.filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]));

  it.each(SECRETS)("%s holds no real value", (key) => {
    const value = active.get(key) ?? "";
    expect(value === "" || value.startsWith("change-me"), `${key}=${value.slice(0, 4)}…`).toBe(true);
  });
  it("holds no credentialed Cloudinary URL, even in a comment", () => {
    expect(lines.filter((l) => /cloudinary:\/\/[^<\s:]+:[^<\s@]+@/.test(l))).toEqual([]);
  });
});
