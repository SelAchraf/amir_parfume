import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../app.js";
import { prisma } from "../../lib/prisma.js";
import { resetDb } from "../../test/db.js";
import { createUser, PASSWORD } from "../../test/users.js";
import { loginAs } from "../../test/admin-session.js";

const app = createApp();
beforeEach(resetDb);

const login = (username: string, password = PASSWORD) => request(app).post("/api/v1/auth/login").send({ username, password });

describe("login", () => {
  it("sets an httpOnly SameSite=Strict session cookie and a readable CSRF cookie", async () => {
    const u = await createUser("ADMIN");
    const res = await login(u.username).expect(200);
    const cookies = ([] as string[]).concat(res.headers["set-cookie"] ?? []);
    const sid = cookies.find((c) => c.startsWith("amir_sid="));
    const csrf = cookies.find((c) => c.startsWith("amir_csrf="));
    expect(sid).toMatch(/HttpOnly/i);
    expect(sid).toMatch(/SameSite=Strict/i);
    expect(csrf).not.toMatch(/HttpOnly/i);
    expect(res.body.user).toMatchObject({ username: u.username, role: "ADMIN" });
    expect(res.body.user.permissions).toContain("catalog:write");
    expect(res.body.user).not.toHaveProperty("passwordHash");
  });

  it("stores only a hash of the session token", async () => {
    const u = await createUser("ADMIN");
    const res = await login(u.username).expect(200);
    const cookie = ([] as string[]).concat(res.headers["set-cookie"] ?? []).find((c) => c.startsWith("amir_sid=")) ?? "";
    const token = /^amir_sid=([^;]+)/.exec(cookie)?.[1] ?? "";
    expect(token.length).toBeGreaterThan(20);
    const s = await prisma.session.findFirstOrThrow();
    expect(s.tokenHash).not.toBe(token);
    expect(s.tokenHash).toHaveLength(64);
  });

  it("gives the same generic error for unknown username and wrong password", async () => {
    const u = await createUser("ADMIN");
    const a = await login("nobody").expect(401);
    const b = await login(u.username, "wrong-password-123").expect(401);
    expect(a.body.error.message).toBe(b.body.error.message);
  });

  it("locks the account after 5 failures, even for the right password", async () => {
    const u = await createUser("ADMIN");
    for (let i = 0; i < 5; i++) await login(u.username, "wrong-password-123").expect(401);
    await login(u.username).expect(401);
    const row = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(row.lockedUntil?.getTime() ?? 0).toBeGreaterThan(Date.now());
    expect(await prisma.auditLog.count({ where: { action: "auth.locked" } })).toBe(1);
  });

  it("refuses a disabled account", async () => {
    const u = await createUser("VENDEUR", { isActive: false });
    await login(u.username).expect(401);
  });

  it("rotates the session on login: the previous cookie stops working", async () => {
    const u = await createUser("ADMIN");
    const agent = request.agent(app);
    await agent.post("/api/v1/auth/login").send({ username: u.username, password: PASSWORD }).expect(200);
    const first = await prisma.session.findFirstOrThrow();
    await agent.post("/api/v1/auth/login").send({ username: u.username, password: PASSWORD }).expect(200);
    expect(await prisma.session.findUnique({ where: { id: first.id } })).toBeNull();
    expect(await prisma.session.count()).toBe(1);
  });

  it("matches the username case-insensitively and trims spaces", async () => {
    const u = await createUser("ADMIN", { username: "karim.b" });
    await login("  Karim.B ").expect(200);
    expect(u.username).toBe("karim.b");
  });

  it("does not accept the email as a login", async () => {
    const u = await createUser("ADMIN");
    await prisma.user.update({ where: { id: u.id }, data: { email: "karim@test.dz" } });
    await login("karim@test.dz").expect(401);
  });

  it("refuses a login posted from a foreign origin", async () => {
    const u = await createUser("ADMIN");
    await login(u.username).set("Origin", "https://evil.example").expect(403);
  });
});

describe("session use", () => {
  it("returns the current user on /me and 401 without a session", async () => {
    const s = await loginAs(app, "VENDEUR");
    const me = await s.get("/api/v1/auth/me").expect(200);
    expect(me.body.user.permissions).toEqual(expect.arrayContaining(["pos:use", "catalog:read"]));
    expect(me.body.user.permissions).not.toContain("catalog:write");
    await request(app).get("/api/v1/auth/me").expect(401);
  });

  it("requires the CSRF header on writes", async () => {
    const s = await loginAs(app, "ADMIN");
    await s.agent.post("/api/v1/admin/catalog/notes").send({ nameFr: "Test", nameAr: "تجربة" }).expect(403);
    await s.agent.post("/api/v1/admin/catalog/notes").set("X-CSRF-Token", "wrong").send({ nameFr: "Test", nameAr: "تجربة" }).expect(403);
    await s.post("/api/v1/admin/catalog/notes", { nameFr: "Test", nameAr: "تجربة" }).expect(201);
  });

  it("logout deletes the session", async () => {
    const s = await loginAs(app, "ADMIN");
    await s.post("/api/v1/auth/logout").expect(204);
    await s.get("/api/v1/auth/me").expect(401);
    expect(await prisma.session.count()).toBe(0);
  });

  it("expires an idle session", async () => {
    const s = await loginAs(app, "ADMIN");
    await prisma.session.updateMany({ data: { lastSeenAt: new Date(Date.now() - 13 * 3600_000) } });
    await s.get("/api/v1/auth/me").expect(401);
    expect(await prisma.session.count()).toBe(0);
  });

  it("changing the password signs out other devices", async () => {
    const s1 = await loginAs(app, "ADMIN");
    const user = await prisma.user.findUniqueOrThrow({ where: { id: s1.userId } });
    const other = request.agent(app);
    await other.post("/api/v1/auth/login").send({ username: user.username, password: PASSWORD }).expect(200);
    await s1.post("/api/v1/auth/password", { currentPassword: PASSWORD, newPassword: "a-brand-new-pass-77" }).expect(204);
    await other.get("/api/v1/auth/me").expect(401);
    await s1.get("/api/v1/auth/me").expect(200);
  });
});
