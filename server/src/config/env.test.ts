import { describe, expect, it } from "vitest";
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
  });
});
