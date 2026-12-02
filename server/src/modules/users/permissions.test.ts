import { beforeAll, describe, expect, it } from "vitest";
import type { Router } from "express";
import { createApp } from "../../app.js";
import { adminRouter } from "../../routes.js";
import { PERMISSION_GUARD } from "../../middleware/auth.js";
import { resetDb } from "../../test/db.js";
import { loginAs, type Session } from "../../test/admin-session.js";
import { createUser } from "../../test/users.js";

type Layer = { route?: { path: string; methods: Record<string, boolean>; stack: { handle: unknown }[] }; handle: unknown; name?: string };

function collect(router: Router, prefix = ""): { path: string; method: string; guarded: boolean }[] {
  const out: { path: string; method: string; guarded: boolean }[] = [];
  for (const layer of (router as unknown as { stack: Layer[] }).stack) {
    if (layer.route) {
      const guarded = layer.route.stack.some((s) => typeof s.handle === "function" && PERMISSION_GUARD in (s.handle as object));
      for (const m of Object.keys(layer.route.methods)) out.push({ path: prefix + layer.route.path, method: m.toUpperCase(), guarded });
    } else if (layer.name === "router" && typeof layer.handle === "function") {
      out.push(...collect(layer.handle as Router, prefix + "/*"));
    }
  }
  return out;
}

describe("deny by default", () => {
  it("every admin route declares a permission", () => {
    const routes = collect(adminRouter());
    expect(routes.length).toBeGreaterThan(20);
    const unguarded = routes.filter((r) => !r.guarded);
    expect(unguarded, JSON.stringify(unguarded)).toEqual([]);
  });
});

describe("role matrix (D-015)", () => {
  const app = createApp();
  let sessions: Record<"SUPER_ADMIN" | "ADMIN" | "VENDEUR", Session>;

  beforeAll(async () => {
    await resetDb();
    sessions = {
      SUPER_ADMIN: await loginAs(app, "SUPER_ADMIN"),
      ADMIN: await loginAs(app, "ADMIN"),
      VENDEUR: await loginAs(app, "VENDEUR"),
    };
  });

  const cases: [string, (s: Session) => Promise<{ status: number }>, Record<string, number>][] = [
    ["read products", (s) => s.get("/api/v1/admin/catalog/products"), { SUPER_ADMIN: 200, ADMIN: 200, VENDEUR: 200 }],
    ["create a note", (s) => s.post("/api/v1/admin/catalog/notes", { nameFr: "N", nameAr: "ن" }), { SUPER_ADMIN: 201, ADMIN: 201, VENDEUR: 403 }],
    ["bulk-edit products", (s) => s.post("/api/v1/admin/catalog/products/bulk", { ids: ["x"], action: "draft" }), { SUPER_ADMIN: 200, ADMIN: 200, VENDEUR: 403 }],
    ["list users", (s) => s.get("/api/v1/admin/users"), { SUPER_ADMIN: 200, ADMIN: 200, VENDEUR: 403 }],
    ["read audit log", (s) => s.get("/api/v1/admin/audit"), { SUPER_ADMIN: 200, ADMIN: 200, VENDEUR: 403 }],
    ["upload an image", (s) => s.post("/api/v1/admin/catalog/products/none/images"), { SUPER_ADMIN: 400, ADMIN: 400, VENDEUR: 403 }],
  ];

  for (const [label, call, expected] of cases) {
    for (const role of ["SUPER_ADMIN", "ADMIN", "VENDEUR"] as const) {
      it(`${role} → ${label}: ${expected[role]}`, async () => {
        const res = await call(sessions[role]);
        expect(res.status).toBe(expected[role]);
      });
    }
  }

  it("ADMIN cannot create or edit a SUPER_ADMIN", async () => {
    await sessions.ADMIN.post("/api/v1/admin/users", { username: "boss2", name: "X", role: "SUPER_ADMIN", password: "long-enough-pass-1" }).expect(403);
    const boss = await createUser("SUPER_ADMIN");
    await sessions.ADMIN.patch(`/api/v1/admin/users/${boss.id}`, { isActive: false }).expect(403);
    await sessions.ADMIN.post(`/api/v1/admin/users/${boss.id}/reset-password`).expect(403);
  });

  it("ADMIN can create a VENDEUR; SUPER_ADMIN can create an ADMIN", async () => {
    await sessions.ADMIN.post("/api/v1/admin/users", { username: "vendeur1", name: "V", role: "VENDEUR", password: "long-enough-pass-1" }).expect(201);
    await sessions.SUPER_ADMIN.post("/api/v1/admin/users", { username: "admin1", name: "A", role: "ADMIN", password: "long-enough-pass-1" }).expect(201);
  });

  it("unauthenticated admin calls get 401", async () => {
    const { default: request } = await import("supertest");
    await request(app).get("/api/v1/admin/catalog/products").expect(401);
  });
});
