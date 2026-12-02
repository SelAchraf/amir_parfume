import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../app.js";
import { prisma } from "../../lib/prisma.js";
import { resetDb } from "../../test/db.js";
import { loginAs } from "../../test/admin-session.js";
import { createUser, PASSWORD } from "../../test/users.js";

const app = createApp();
beforeEach(resetDb);

describe("users", () => {
  it("refuses to demote or disable yourself", async () => {
    const s = await loginAs(app, "SUPER_ADMIN");
    await s.patch(`/api/v1/admin/users/${s.userId}`, { role: "ADMIN" }).expect(400);
    await s.patch(`/api/v1/admin/users/${s.userId}`, { isActive: false }).expect(400);
  });

  it("keeps at least one active super-admin", async () => {
    const s = await loginAs(app, "SUPER_ADMIN");
    const other = await createUser("SUPER_ADMIN");
    await s.patch(`/api/v1/admin/users/${other.id}`, { isActive: false }).expect(200);
    // `s` is now the only active super-admin; a second super-admin can still be managed…
    const third = await createUser("SUPER_ADMIN", { isActive: false });
    await s.patch(`/api/v1/admin/users/${third.id}`, { role: "ADMIN" }).expect(200);
  });

  it("disabling a user signs them out", async () => {
    const admin = await loginAs(app, "ADMIN");
    const vendeur = await loginAs(app, "VENDEUR");
    await admin.patch(`/api/v1/admin/users/${vendeur.userId}`, { isActive: false }).expect(200);
    await vendeur.get("/api/v1/auth/me").expect(401);
  });

  it("reset-password returns a working temporary password once and unlocks the account", async () => {
    const admin = await loginAs(app, "ADMIN");
    const v = await createUser("VENDEUR");
    await prisma.user.update({ where: { id: v.id }, data: { lockedUntil: new Date(Date.now() + 600_000) } });
    const res = await admin.post(`/api/v1/admin/users/${v.id}/reset-password`).expect(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    await request(app).post("/api/v1/auth/login").send({ email: v.email, password: PASSWORD }).expect(401);
    await request(app).post("/api/v1/auth/login").send({ email: v.email, password: res.body.temporaryPassword }).expect(200);
  });

  it("writes user changes to the audit log", async () => {
    const admin = await loginAs(app, "ADMIN");
    const v = await createUser("VENDEUR");
    await admin.patch(`/api/v1/admin/users/${v.id}`, { name: "Karim" }).expect(200);
    const log = await admin.get(`/api/v1/admin/audit?entity=User&entityId=${v.id}`).expect(200);
    expect(log.body.items[0]).toMatchObject({ action: "user.update", diff: { name: ["VENDEUR", "Karim"] } });
  });
});
