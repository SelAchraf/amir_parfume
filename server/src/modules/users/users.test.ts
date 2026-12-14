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

  it("a new password set from the edit form works, unlocks, signs out and stays out of the audit log", async () => {
    const admin = await loginAs(app, "ADMIN");
    const v = await loginAs(app, "VENDEUR");
    const { username } = await prisma.user.update({ where: { id: v.userId }, data: { lockedUntil: new Date(Date.now() + 600_000) } });
    const password = "nouveau-passe-2026";
    await admin.patch(`/api/v1/admin/users/${v.userId}`, { password: "court1" }).expect(400);
    const res = await admin.patch(`/api/v1/admin/users/${v.userId}`, { name: "Karim", password }).expect(200);
    expect(res.body).not.toHaveProperty("passwordHash");
    await v.get("/api/v1/auth/me").expect(401);
    await request(app).post("/api/v1/auth/login").send({ username, password: PASSWORD }).expect(401);
    await request(app).post("/api/v1/auth/login").send({ username, password }).expect(200);
    const logs = await prisma.auditLog.findMany({ where: { entityId: v.userId, userId: admin.userId } });
    expect(logs.map((l) => l.action).sort()).toEqual(["user.reset_password", "user.update"]);
    expect(JSON.stringify(logs)).not.toMatch(/nouveau-passe|argon2|passwordHash/);
  });

  it("refuses to set your own password without the current one", async () => {
    const s = await loginAs(app, "SUPER_ADMIN");
    const res = await s.patch(`/api/v1/admin/users/${s.userId}`, { password: "nouveau-passe-2026" }).expect(400);
    expect(res.body.error.code).toBe("SELF_CHANGE");
    await s.get("/api/v1/auth/me").expect(200);
  });

  it("creates an account with username, full name, optional email and phone (normalized)", async () => {
    const admin = await loginAs(app, "ADMIN");
    const res = await admin
      .post("/api/v1/admin/users", { username: "Sara.K", name: "Sara Kaci", email: "Sara@Test.dz", phone: "0661 23 45 67", role: "VENDEUR", password: "long-enough-pass-1" })
      .expect(201);
    expect(res.body).toMatchObject({ username: "sara.k", name: "Sara Kaci", email: "sara@test.dz", phone: "+213661234567" });
    expect(res.body).not.toHaveProperty("passwordHash");
    await request(app).post("/api/v1/auth/login").send({ username: "sara.k", password: "long-enough-pass-1" }).expect(200);
    // Email and phone are optional.
    await admin.post("/api/v1/admin/users", { username: "nadir", name: "Nadir", role: "VENDEUR", password: "long-enough-pass-1" }).expect(201);
  });

  it("rejects a taken username, a taken email, a bad username and a non-mobile phone", async () => {
    const admin = await loginAs(app, "ADMIN");
    const base = { name: "X", role: "VENDEUR", password: "long-enough-pass-1" };
    await admin.post("/api/v1/admin/users", { ...base, username: "taken", email: "a@test.dz" }).expect(201);
    await admin.post("/api/v1/admin/users", { ...base, username: "taken" }).expect(409);
    await admin.post("/api/v1/admin/users", { ...base, username: "other", email: "a@test.dz" }).expect(409);
    await admin.post("/api/v1/admin/users", { ...base, username: "a b" }).expect(400);
    await admin.post("/api/v1/admin/users", { ...base, username: "fixe", phone: "021 23 45 67" }).expect(400);
  });

  it("renaming a username signs the user out; clearing email/phone works", async () => {
    const admin = await loginAs(app, "SUPER_ADMIN");
    const v = await loginAs(app, "VENDEUR");
    await admin.patch(`/api/v1/admin/users/${v.userId}`, { username: "nouveau.nom", email: "", phone: "" }).expect(200);
    await v.get("/api/v1/auth/me").expect(401);
    expect(await prisma.user.findUniqueOrThrow({ where: { id: v.userId } })).toMatchObject({ username: "nouveau.nom", email: null, phone: null });
  });

  it("lets anyone edit their own name, email and phone, but not their username or role", async () => {
    const v = await loginAs(app, "VENDEUR");
    const res = await v.patch("/api/v1/auth/profile", { name: "Yacine M.", phone: "0770 11 22 33", email: "yacine@test.dz" }).expect(200);
    expect(res.body).toMatchObject({ name: "Yacine M.", phone: "+213770112233", email: "yacine@test.dz", role: "VENDEUR" });
    const before = await prisma.user.findUniqueOrThrow({ where: { id: v.userId } });
    await v.patch("/api/v1/auth/profile", { role: "ADMIN" }).expect(400);
    const refused = await v.patch("/api/v1/auth/profile", { username: "boss" }).expect(403);
    expect(refused.body.error.code).toBe("USERNAME_SUPER_ADMIN");
    expect(await prisma.user.findUniqueOrThrow({ where: { id: v.userId } })).toMatchObject({ role: "VENDEUR", username: before.username });
    // Sending the unchanged username (the form does) is not a rename.
    await v.patch("/api/v1/auth/profile", { username: before.username, name: "Yacine" }).expect(200);
    await v.agent.patch("/api/v1/auth/profile").send({ name: "Sans CSRF" }).expect(403);
  });

  it("only a super-admin changes a login name, an admin's or a vendeur's", async () => {
    const admin = await loginAs(app, "ADMIN");
    const v = await createUser("VENDEUR");
    const other = await createUser("ADMIN");
    for (const target of [v, other]) {
      const res = await admin.patch(`/api/v1/admin/users/${target.id}`, { username: "renomme" }).expect(403);
      expect(res.body.error.code).toBe("USERNAME_SUPER_ADMIN");
    }
    // The admin still edits everything else, and may resend the current username unchanged.
    await admin.patch(`/api/v1/admin/users/${v.id}`, { username: v.username, name: "Karim" }).expect(200);
    const s = await loginAs(app, "SUPER_ADMIN");
    await s.patch(`/api/v1/admin/users/${v.id}`, { username: "karim.v" }).expect(200);
    await s.patch(`/api/v1/admin/users/${other.id}`, { username: "nadia.a" }).expect(200);
    expect(await prisma.user.findUniqueOrThrow({ where: { id: v.id } })).toMatchObject({ username: "karim.v" });
  });

  it("a super-admin renames themself from Mon compte: this session stays, the others end", async () => {
    const s = await loginAs(app, "SUPER_ADMIN");
    const user = await prisma.user.findUniqueOrThrow({ where: { id: s.userId } });
    const otherDevice = await request(app).post("/api/v1/auth/login").send({ username: user.username, password: PASSWORD }).expect(200);
    const res = await s.patch("/api/v1/auth/profile", { username: "patron" }).expect(200);
    expect(res.body).toMatchObject({ username: "patron" });
    await s.get("/api/v1/auth/me").expect(200);
    await request(app).get("/api/v1/auth/me").set("Cookie", otherDevice.get("Set-Cookie") ?? []).expect(401);
    await request(app).post("/api/v1/auth/login").send({ username: "patron", password: PASSWORD }).expect(200);
    // A taken name is refused.
    const taken = await createUser("VENDEUR");
    await s.patch("/api/v1/auth/profile", { username: taken.username }).expect(409);
  });

  it("writes user changes to the audit log", async () => {
    const admin = await loginAs(app, "ADMIN");
    const v = await createUser("VENDEUR");
    await admin.patch(`/api/v1/admin/users/${v.id}`, { name: "Karim" }).expect(200);
    const log = await admin.get(`/api/v1/admin/audit?entity=User&entityId=${v.id}`).expect(200);
    expect(log.body.items[0]).toMatchObject({ action: "user.update", diff: { name: ["VENDEUR", "Karim"] } });
  });
});

describe("only the super-admin resets an admin's credentials (security audit S11)", () => {
  it("refuses an admin resetting another admin's password or 2FA", async () => {
    const s = await loginAs(app, "ADMIN");
    const other = await createUser("ADMIN");
    const res = await s.patch(`/api/v1/admin/users/${other.id}`, { password: "another-long-password-77" }).expect(403);
    expect(res.body.error.code).toBe("CREDENTIALS_SUPER_ADMIN");
    await s.post(`/api/v1/admin/users/${other.id}/reset-2fa`, {}).expect(403);
    // Other edits of a fellow admin stay allowed.
    await s.patch(`/api/v1/admin/users/${other.id}`, { name: "Renamed" }).expect(200);
  });

  it("still lets an admin reset a vendeur, and the super-admin reset an admin", async () => {
    const admin = await loginAs(app, "ADMIN");
    const vendeur = await createUser("VENDEUR");
    await admin.patch(`/api/v1/admin/users/${vendeur.id}`, { password: "another-long-password-77" }).expect(200);
    await admin.post(`/api/v1/admin/users/${vendeur.id}/reset-2fa`, {}).expect(204);
    const sup = await loginAs(app, "SUPER_ADMIN");
    const other = await createUser("ADMIN");
    await sup.patch(`/api/v1/admin/users/${other.id}`, { password: "another-long-password-77" }).expect(200);
    await sup.post(`/api/v1/admin/users/${other.id}/reset-2fa`, {}).expect(204);
  });
});
