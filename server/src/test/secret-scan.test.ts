import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { findSecrets } from "./secret-scan.js";

// Built at run time, so this file never holds a credential-shaped string itself.
const fake = "Zx9" + "Qw7Er5Ty3Ui1Op0As8Df6Gh4";
const at = "@";

describe("findSecrets (security audit P4)", () => {
  it("flags credentials", () => {
    expect(findSecrets("a.md", `CLOUDINARY_URL=cloudinary://123456789012345:${fake}${at}shop`)).toHaveLength(1);
    expect(findSecrets("server/.env.example", `CLOUDINARY_API_SECRET=${fake}`)).toHaveLength(1);
    expect(findSecrets("x.sh", `SESSION_SECRET="${fake}"`)).toHaveLength(1);
    expect(findSecrets("x.ts", `"postgresql://amir:${fake}${at}db.supabase.co:5432/postgres"`)).toHaveLength(1);
    expect(findSecrets("x.ts", `postgres://amir:${fake}${at}127.0.0.1:5432/amir`)).toHaveLength(1);
    expect(findSecrets("k.txt", "-----BEGIN OPENSSH " + "PRIVATE KEY-----")).toHaveLength(1);
    expect(findSecrets("server/.env", "")).toHaveLength(1);
    expect(findSecrets("deploy/.env.api", "")).toHaveLength(1);
  });

  it("lets placeholders, test fakes and the local dev database through", () => {
    for (const line of [
      "CLOUDINARY_API_SECRET=",
      "SESSION_SECRET=change-me-to-a-long-random-string",
      "SEED_DEMO_PASSWORD=... pnpm db:seed",
      "SUPERADMIN_PASSWORD=<choose one>",
      "INTERNAL_API_KEY=$(openssl rand -hex 32)",
      `cloudinary://123:s3cr3t${at}shop`,
      `postgresql://amir:amir_dev${at}localhost:5432/amir_parfume`,
      `postgresql://u:p${at}localhost:5432/db`,
      `postgresql://amir:$PGPASS${at}127.0.0.1:5432/amir`,
      `postgresql://amir:…${at}127.0.0.1:5432/amir`,
      `postgresql://USER:PASSWORD${at}HOST:5432/DB`,
    ])
      expect(findSecrets("x.md", line), line).toEqual([]);
    expect(findSecrets("server/.env.example", "")).toEqual([]);
  });
});

// The repository is public: no tracked file may hold a credential (S1 stayed a week before step 1 found it).
it("no tracked file holds a credential", () => {
  const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
  const files = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" }).split("\0").filter(Boolean);
  const hits = files.flatMap((f) => {
    const path = `${root}/${f}`;
    let size: number;
    try {
      size = statSync(path).size;
    } catch {
      return []; // deleted in the working tree
    }
    const text = size > 2_000_000 ? "" : readFileSync(path, "utf8");
    return text.includes("\0") ? findSecrets(f, "") : findSecrets(f, text);
  });
  expect(hits).toEqual([]);
});
