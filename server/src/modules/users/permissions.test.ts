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
    ["upload a note image", (s) => s.post("/api/v1/admin/catalog/notes/none/image"), { SUPER_ADMIN: 400, ADMIN: 400, VENDEUR: 403 }],
    ["remove a note image", (s) => s.del("/api/v1/admin/catalog/notes/none/image"), { SUPER_ADMIN: 404, ADMIN: 404, VENDEUR: 403 }],
    ["upload an image before the first save", (s) => s.post("/api/v1/admin/catalog/uploads?kind=product"), { SUPER_ADMIN: 400, ADMIN: 400, VENDEUR: 403 }],
    ["discard a pending image", (s) => s.del("/api/v1/admin/catalog/uploads/none"), { SUPER_ADMIN: 404, ADMIN: 404, VENDEUR: 403 }],
    ["create a category with an unknown image", (s) => s.post("/api/v1/admin/catalog/categories", { nameFr: "C", nameAr: "ق", imageId: "none" }), { SUPER_ADMIN: 400, ADMIN: 400, VENDEUR: 403 }],
    ["create a brand with an unknown logo", (s) => s.post("/api/v1/admin/catalog/brands", { name: "B", imageId: "none" }), { SUPER_ADMIN: 400, ADMIN: 400, VENDEUR: 403 }],
    ["create a note with an unknown image", (s) => s.post("/api/v1/admin/catalog/notes", { nameFr: "N", nameAr: "ن", imageId: "none" }), { SUPER_ADMIN: 400, ADMIN: 400, VENDEUR: 403 }],
    ["list attributes with product counts", (s) => s.get("/api/v1/admin/catalog/attributes"), { SUPER_ADMIN: 200, ADMIN: 200, VENDEUR: 200 }],
    // Phase 5
    ["list orders", (s) => s.get("/api/v1/admin/orders"), { SUPER_ADMIN: 200, ADMIN: 200, VENDEUR: 200 }],
    ["new-order pulse", (s) => s.get("/api/v1/admin/orders/pulse"), { SUPER_ADMIN: 200, ADMIN: 200, VENDEUR: 200 }],
    ["log a call", (s) => s.post("/api/v1/admin/orders/none/calls", { outcome: "PAS_DE_REPONSE" }), { SUPER_ADMIN: 404, ADMIN: 404, VENDEUR: 404 }],
    ["change a status", (s) => s.post("/api/v1/admin/orders/none/status", { status: "CONFIRMEE" }), { SUPER_ADMIN: 404, ADMIN: 404, VENDEUR: 404 }],
    ["edit order details", (s) => s.patch("/api/v1/admin/orders/none", { deliveryFeeDa: 0 }), { SUPER_ADMIN: 404, ADMIN: 404, VENDEUR: 403 }],
    ["edit order items", (s) => s.put("/api/v1/admin/orders/none/items", { items: [{ variantId: "x", qty: 1 }] }), { SUPER_ADMIN: 404, ADMIN: 404, VENDEUR: 403 }],
    ["export orders CSV", (s) => s.get("/api/v1/admin/orders/export.csv"), { SUPER_ADMIN: 200, ADMIN: 200, VENDEUR: 403 }],
    ["export orders CSV, one row per line", (s) => s.get("/api/v1/admin/orders/export.csv?lines=true"), { SUPER_ADMIN: 200, ADMIN: 200, VENDEUR: 403 }],
    ["export orders XLSX (D-066)", (s) => s.get("/api/v1/admin/orders/export.xlsx"), { SUPER_ADMIN: 200, ADMIN: 200, VENDEUR: 403 }],
    ["read blacklist", (s) => s.get("/api/v1/admin/blacklist"), { SUPER_ADMIN: 200, ADMIN: 200, VENDEUR: 403 }],
    ["read stock", (s) => s.get("/api/v1/admin/stock"), { SUPER_ADMIN: 200, ADMIN: 200, VENDEUR: 200 }],
    ["read stock movements", (s) => s.get("/api/v1/admin/stock/movements"), { SUPER_ADMIN: 200, ADMIN: 200, VENDEUR: 200 }],
    ["adjust stock", (s) => s.post("/api/v1/admin/stock/adjust", { variantId: "none", reason: "RECEPTION", quantity: 1 }), { SUPER_ADMIN: 404, ADMIN: 404, VENDEUR: 403 }],
    ["list opened bottles (D-082)", (s) => s.get("/api/v1/admin/stock?filter=decants"), { SUPER_ADMIN: 200, ADMIN: 200, VENDEUR: 200 }],
    ["read a bottle's pool history (D-082)", (s) => s.get("/api/v1/admin/stock/movements?poolOf=none"), { SUPER_ADMIN: 200, ADMIN: 200, VENDEUR: 200 }],
    ["open a bottle for décants (D-082)", (s) => s.post("/api/v1/admin/stock/open-bottle", { variantId: "none" }), { SUPER_ADMIN: 404, ADMIN: 404, VENDEUR: 403 }],
    ["adjust an opened bottle's ml (D-082)", (s) => s.post("/api/v1/admin/stock/open-ml", { variantId: "none", reason: "CASSE", ml: 1 }), { SUPER_ADMIN: 404, ADMIN: 404, VENDEUR: 403 }],
    ["set a low-stock threshold", (s) => s.patch("/api/v1/admin/stock/none", { lowStockThreshold: 1 }), { SUPER_ADMIN: 404, ADMIN: 404, VENDEUR: 403 }],
    ["import products CSV", (s) => s.post("/api/v1/admin/stock/import"), { SUPER_ADMIN: 400, ADMIN: 400, VENDEUR: 403 }],
    ["import error report (xlsx)", (s) => s.post("/api/v1/admin/stock/import/report"), { SUPER_ADMIN: 400, ADMIN: 400, VENDEUR: 403 }],
    ["download the import model (xlsx)", (s) => s.get("/api/v1/admin/stock/import/template"), { SUPER_ADMIN: 200, ADMIN: 200, VENDEUR: 403 }],
    ["read delivery fees", (s) => s.get("/api/v1/admin/delivery"), { SUPER_ADMIN: 200, ADMIN: 200, VENDEUR: 403 }],
    ["bulk-edit delivery fees", (s) => s.post("/api/v1/admin/delivery/bulk", { codes: [99] }), { SUPER_ADMIN: 400, ADMIN: 400, VENDEUR: 403 }],
    ["save the delivery fee table", (s) => s.put("/api/v1/admin/delivery", { rows: [] }), { SUPER_ADMIN: 400, ADMIN: 400, VENDEUR: 403 }],
    ["read settings", (s) => s.get("/api/v1/admin/settings"), { SUPER_ADMIN: 200, ADMIN: 200, VENDEUR: 403 }],
    ["write settings", (s) => s.put("/api/v1/admin/settings/pos", { receiptWidthMm: 58 }), { SUPER_ADMIN: 200, ADMIN: 200, VENDEUR: 403 }],
    ["list CMS pages", (s) => s.get("/api/v1/admin/pages"), { SUPER_ADMIN: 200, ADMIN: 200, VENDEUR: 403 }],
    ["delete a CMS page", (s) => s.del("/api/v1/admin/pages/none"), { SUPER_ADMIN: 404, ADMIN: 404, VENDEUR: 403 }],
    // Phase 6: every role uses the till
    ["POS scan lookup", (s) => s.get("/api/v1/admin/pos/lookup?code=none"), { SUPER_ADMIN: 404, ADMIN: 404, VENDEUR: 404 }],
    ["POS search", (s) => s.get("/api/v1/admin/pos/search?q=xx"), { SUPER_ADMIN: 200, ADMIN: 200, VENDEUR: 200 }],
    ["POS sale", (s) => s.post("/api/v1/admin/pos/sales", { items: [] }), { SUPER_ADMIN: 400, ADMIN: 400, VENDEUR: 400 }],
    // D-058: every role that sells may give a discount (the unknown item makes it a 409 LINE_UNAVAILABLE after the permission check).
    ["POS sale with a discount", (s) => s.post("/api/v1/admin/pos/sales", { items: [{ variantId: "none", qty: 1 }], discount: { type: "PERCENT", value: 10 } }), { SUPER_ADMIN: 409, ADMIN: 409, VENDEUR: 409 }],
    ["POS sales of the day", (s) => s.get("/api/v1/admin/pos/sales"), { SUPER_ADMIN: 200, ADMIN: 200, VENDEUR: 200 }],
    ["POS receipt", (s) => s.get("/api/v1/admin/pos/sales/none/receipt"), { SUPER_ADMIN: 404, ADMIN: 404, VENDEUR: 404 }],
    // Phase 7: every role has a dashboard (a vendeur's is scoped to their own sales); the activity log is admin-only
    ["sales statistics", (s) => s.get("/api/v1/admin/dashboard/stats"), { SUPER_ADMIN: 200, ADMIN: 200, VENDEUR: 200 }],
    ["filtered activity log", (s) => s.get("/api/v1/admin/audit?action=order.&from=2026-01-01"), { SUPER_ADMIN: 200, ADMIN: 200, VENDEUR: 403 }],
    // Phase 8: turning off someone else's 2FA is a user-management action
    ["reset a user's 2FA", (s) => s.post("/api/v1/admin/users/none/reset-2fa"), { SUPER_ADMIN: 404, ADMIN: 404, VENDEUR: 403 }],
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
    await sessions.ADMIN.patch(`/api/v1/admin/users/${boss.id}`, { password: "long-enough-pass-1" }).expect(403);
    await sessions.ADMIN.post(`/api/v1/admin/users/${boss.id}/reset-2fa`).expect(403);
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
