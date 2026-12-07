import { describe, expect, it } from "vitest";
import { parseEnv } from "../config/env.js";
import { cloudinarySettings, isMovableSeedPicture, missingCloudinaryParts } from "./cloudinary-config.js";

const base = {
  DATABASE_URL: "postgresql://u:p@localhost:5432/db",
  CORS_ORIGINS: "http://localhost:5173",
  PUBLIC_SITE_URL: "http://localhost:5173",
  SESSION_SECRET: "x".repeat(40),
};
const parts = { CLOUDINARY_CLOUD_NAME: "shop", CLOUDINARY_API_KEY: "123", CLOUDINARY_API_SECRET: "s3cr3t" };

describe("Cloudinary settings (D-070)", () => {
  it("reads the three variables and the folder", () => {
    expect(cloudinarySettings({ ...parts, CLOUDINARY_FOLDER: " /my_shop/ " })).toEqual({
      cloudName: "shop",
      apiKey: "123",
      apiSecret: "s3cr3t",
      folder: "my_shop",
    });
  });

  it("defaults the folder to amir_parfume", () => {
    expect(cloudinarySettings(parts)?.folder).toBe("amir_parfume");
    expect(cloudinarySettings({ ...parts, CLOUDINARY_FOLDER: "" })?.folder).toBe("amir_parfume");
  });

  it("still accepts the older CLOUDINARY_URL", () => {
    expect(cloudinarySettings({ CLOUDINARY_URL: "cloudinary://123:s3cr3t@shop" })).toEqual({
      cloudName: "shop",
      apiKey: "123",
      apiSecret: "s3cr3t",
      folder: "amir_parfume",
    });
  });

  it("is off when nothing, or only part of the account, is set", () => {
    expect(cloudinarySettings({})).toBeNull();
    expect(cloudinarySettings({ CLOUDINARY_CLOUD_NAME: "shop" })).toBeNull();
    expect(missingCloudinaryParts({ CLOUDINARY_CLOUD_NAME: "shop", CLOUDINARY_API_KEY: " " })).toEqual([
      "CLOUDINARY_API_KEY",
      "CLOUDINARY_API_SECRET",
    ]);
    expect(missingCloudinaryParts(parts)).toEqual([]);
  });

  it("rejects a half-filled account, a bad folder or a malformed URL at startup", () => {
    expect(() => parseEnv({ ...base, CLOUDINARY_CLOUD_NAME: "shop" })).toThrow(/CLOUDINARY_API_KEY/);
    expect(() => parseEnv({ ...base, ...parts, CLOUDINARY_FOLDER: "amir parfume" })).toThrow(/CLOUDINARY_FOLDER/);
    expect(() => parseEnv({ ...base, CLOUDINARY_URL: "CLOUDINARY_URL=cloudinary://a:b@c" })).toThrow(/CLOUDINARY_URL/);
    expect(parseEnv({ ...base, ...parts, CLOUDINARY_FOLDER: "amir_parfume" }).CLOUDINARY_FOLDER).toBe("amir_parfume");
    expect(() => parseEnv({ ...base, CLOUDINARY_URL: "", CLOUDINARY_FOLDER: "" })).not.toThrow();
  });

  it("moves seed pictures from another folder, never staff uploads", () => {
    expect(isMovableSeedPicture("amir/seed/notes/oud", "amir_parfume")).toBe(true);
    expect(isMovableSeedPicture("old_root/seed/brands/dior", "amir_parfume")).toBe(true);
    expect(isMovableSeedPicture("amir_parfume/seed/notes/oud", "amir_parfume")).toBe(false);
    expect(isMovableSeedPicture("amir/brands/abc123", "amir_parfume")).toBe(false);
    expect(isMovableSeedPicture("amir_parfume/products/42/xyz", "amir_parfume")).toBe(false);
  });
});
