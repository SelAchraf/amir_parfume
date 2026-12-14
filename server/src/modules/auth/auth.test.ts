import { beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../../app.js";
import { prisma } from "../../lib/prisma.js";
import { resetDb } from "../../test/db.js";
import { createUser, PASSWORD } from "../../test/users.js";
import { loginAs } from "../../test/admin-session.js";
import { base32Decode, hotp, stepAt } from "../../lib/totp.js";
import { loginLimiter } from "../../middleware/rate-limit.js";
import { authRouter } from "./auth.routes.js";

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

describe("optional TOTP 2FA (D-049)", () => {
  const codeFor = (secret: string, offset = 0) => hotp(base32Decode(secret), stepAt(Date.now()) + offset);

  async function enrol() {
    const s = await loginAs(app, "SUPER_ADMIN");
    const user = await prisma.user.findUniqueOrThrow({ where: { id: s.userId } });
    await s.post("/api/v1/auth/totp/setup", { password: "wrong-password-123" }).expect(400);
    const setup = await s.post("/api/v1/auth/totp/setup", { password: PASSWORD }).expect(200);
    expect(setup.headers["cache-control"]).toBe("no-store");
    expect(setup.body.uri).toContain(`secret=${setup.body.secret}`);
    // Pending only: login still works without a code, and the secret is sealed at rest.
    const row = await prisma.user.findUniqueOrThrow({ where: { id: s.userId } });
    expect(row.totpEnabledAt).toBeNull();
    expect(row.totpSecret).toMatch(/^v1\./);
    expect(row.totpSecret).not.toContain(setup.body.secret);
    await s.post("/api/v1/auth/totp/enable", { code: "000000" === codeFor(setup.body.secret) ? "111111" : "000000" }).expect(400);
    await s.post("/api/v1/auth/totp/enable", { code: codeFor(setup.body.secret) }).expect(204);
    return { s, user, secret: setup.body.secret as string };
  }

  it("is off by default and asks for the code once enrolled", async () => {
    const { user, secret } = await enrol();
    const res = await login(user.username).expect(401);
    expect(res.body.error.code).toBe("TOTP_REQUIRED");
    expect(await prisma.session.count({ where: { userId: user.id } })).toBe(1); // only the enrolling session
    // The code from enrolment was already used: a fresh step's code is needed (replay protection).
    const next = codeFor(secret, 1);
    await request(app).post("/api/v1/auth/login").send({ username: user.username, password: PASSWORD, totp: next.replace(/^(...)/, "$1 ") }).expect(200);
    const replay = await request(app).post("/api/v1/auth/login").send({ username: user.username, password: PASSWORD, totp: next }).expect(401);
    expect(replay.body.error.code).toBe("TOTP_INVALID");
    expect(await prisma.auditLog.count({ where: { action: "auth.totp_enabled", userId: user.id } })).toBe(1);
  });

  it("counts wrong codes towards the lockout and never reveals the code step for a wrong password", async () => {
    const { user } = await enrol();
    const wrongPw = await request(app).post("/api/v1/auth/login").send({ username: user.username, password: "wrong-password-123" }).expect(401);
    expect(wrongPw.body.error.code).toBe("INVALID_CREDENTIALS");
    for (let i = 0; i < 4; i++) await request(app).post("/api/v1/auth/login").send({ username: user.username, password: PASSWORD, totp: "999999" }).expect(401);
    const row = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(row.lockedUntil?.getTime() ?? 0).toBeGreaterThan(Date.now());
  });

  it("turns off only with the password and a current code; a manager can reset it", async () => {
    const { s, user, secret } = await enrol();
    await s.post("/api/v1/auth/totp/disable", { password: PASSWORD, code: "12345" }).expect(400);
    await s.post("/api/v1/auth/totp/disable", { password: "wrong-password-123", code: codeFor(secret, 1) }).expect(400);
    await s.post("/api/v1/auth/totp/disable", { password: PASSWORD, code: codeFor(secret, 1) }).expect(204);
    await login(user.username).expect(200);

    const again = await enrol();
    const boss = await loginAs(app, "SUPER_ADMIN");
    await boss.post(`/api/v1/admin/users/${again.user.id}/reset-2fa`).expect(204);
    await login(again.user.username).expect(200);
    expect(await prisma.auditLog.count({ where: { action: "user.reset_2fa", entityId: again.user.id } })).toBe(1);
    const list = await boss.get("/api/v1/admin/users").expect(200);
    expect(list.body.items.every((u: { totpEnabledAt: unknown }) => u.totpEnabledAt === null)).toBe(true);
  });
});

describe("server audit 2026-12", () => {
  it("B3: counts wrong passwords sent at the same time, one by one", async () => {
    const u = await createUser("ADMIN");
    await Promise.all(Array.from({ length: 5 }, () => login(u.username, "wrong-password-123").expect(401)));
    await login(u.username).expect(401);
    const row = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(row.lockedUntil?.getTime() ?? 0).toBeGreaterThan(Date.now());
    expect(await prisma.auditLog.count({ where: { action: "auth.locked" } })).toBe(1);
  });

  it("B3: a lock that has expired starts a fresh count", async () => {
    const u = await createUser("ADMIN");
    await prisma.user.update({ where: { id: u.id }, data: { failedLogins: 0, lockedUntil: new Date(Date.now() - 1000) } });
    await login(u.username, "wrong-password-123").expect(401);
    expect(await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).toMatchObject({ failedLogins: 1, lockedUntil: null });
    await login(u.username).expect(200);
  });

  it("B6: the password change shares the login rate limit (the limiter itself is off in tests)", () => {
    const layer = (authRouter.stack as { route?: { path: string; stack: { handle: unknown }[] } }[]).find((l) => l.route?.path === "/password");
    expect(layer?.route?.stack.map((s) => s.handle)).toContain(loginLimiter);
  });

  it("expires a session at its absolute limit, even when it is used", async () => {
    const u = await createUser("ADMIN");
    const agent = request.agent(app);
    await agent.post("/api/v1/auth/login").send({ username: u.username, password: PASSWORD }).expect(200);
    await agent.get("/api/v1/auth/me").expect(200);
    await prisma.session.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    await agent.get("/api/v1/auth/me").expect(401);
    expect(await prisma.session.count()).toBe(0);
  });

  it("R2: the password change is audited with the IP", async () => {
    const s = await loginAs(app, "ADMIN");
    await s.post("/api/v1/auth/password", { currentPassword: PASSWORD, newPassword: "another-horse-43-battery" }).expect(204);
    const row = await prisma.auditLog.findFirstOrThrow({ where: { action: "auth.password_changed" } });
    expect(row.ip).toBeTruthy();
  });
});

describe("logout everywhere is audited (security audit S13)", () => {
  it("writes an auth.logout_all row with the number of sessions ended", async () => {
    const s = await loginAs(app, "ADMIN");
    const res = await s.post("/api/v1/auth/logout-all").expect(200);
    const row = await prisma.auditLog.findFirst({ where: { action: "auth.logout_all", userId: s.userId } });
    expect(row).toMatchObject({ entity: "User", entityId: s.userId, diff: { revoked: res.body.revoked } });
  });
});
