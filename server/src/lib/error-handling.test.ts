import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import { Prisma } from "../generated/prisma/client.js";
import { createApp } from "../app.js";
import { errorHandler, resetOutageLog } from "../middleware/error-handler.js";
import { requestId } from "../middleware/request-id.js";
import { loginAs, type Session } from "../test/admin-session.js";
import { resetDb } from "../test/db.js";
import { toAppError } from "./error-map.js";
import { coded } from "./errors.js";
import { logger } from "./logger.js";
import { prisma } from "./prisma.js";

/** Error-handling audit (D-094): one shape, the right status, nothing internal in the body, one log line per 5xx. */

const known = (code: string, meta?: Record<string, unknown>) =>
  new Prisma.PrismaClientKnownRequestError("\nInvalid `prisma.x()` invocation: SELECT secret FROM users", { code, clientVersion: "7", meta });
const adapter = (cause: Record<string, unknown>, code = "P2010") => known(code, { driverAdapterError: { name: "DriverAdapterError", cause } });

describe("toAppError: what each failure becomes", () => {
  it.each([
    ["P2025 (record gone)", known("P2025", { modelName: "Attribute" }), 404, "NOT_FOUND"],
    ["P2003 (still referenced)", known("P2003"), 409, "IN_USE"],
    ["CHECK violation through a model query (P2039)", adapter({ originalCode: "23514", kind: "postgres" }, "P2039"), 409, "CONSTRAINT"],
    ["CHECK violation through raw SQL", adapter({ originalCode: "23514", kind: "postgres" }), 409, "CONSTRAINT"],
    ["unknown unique index", known("P2002", { target: ["foo"] }), 409, "CONFLICT"],
    ["database refused", adapter({ kind: "DatabaseNotReachable", host: "127.0.0.1", port: 5432 }), 503, "UNAVAILABLE"],
    ["statement timeout", adapter({ originalCode: "57014", kind: "postgres" }), 503, "UNAVAILABLE"],
    ["pool connect timeout (plain Error from pg)", new Error("Connection terminated due to connection timeout"), 503, "UNAVAILABLE"],
    ["P1001", known("P1001"), 503, "UNAVAILABLE"],
    ["bad JSON", Object.assign(new SyntaxError("Unexpected token"), { status: 400, type: "entity.parse.failed" }), 400, "BAD_JSON"],
    ["too large", Object.assign(new Error("too large"), { status: 413, type: "entity.too.large" }), 413, "TOO_LARGE"],
    ["bad charset", Object.assign(new Error("charset"), { status: 415, type: "charset.unsupported" }), 415, "UNSUPPORTED_TYPE"],
    ["anything else", new Error("password=hunter2"), 500, "INTERNAL"],
    ["a thrown string", "boom", 500, "INTERNAL"],
  ])("%s → %i %s", (_label, err, status, code) => {
    const e = toAppError(err);
    expect([e.status, e.code]).toEqual([status, code]);
    expect(e.message).not.toMatch(/SELECT|prisma|hunter2|secret/);
  });

  it("names the clashing field of a known unique index, never its value", () => {
    const e = toAppError(adapter({ originalCode: "23505", kind: "UniqueConstraintViolation", constraint: { index: "users_email_key" } }, "P2002"));
    expect(e.status).toBe(409);
    expect(e.code).toBe("EMAIL_TAKEN");
    expect(e.details).toEqual([{ path: "body.email", code: "EMAIL_TAKEN", message: expect.any(String) }]);
    expect(JSON.stringify(e)).not.toContain("@");
  });

  it("leaves an AppError as it is", () => {
    const own = coded(409, "ORDER_STALE", "x");
    expect(toAppError(own)).toBe(own);
  });
});

describe("the error handler", () => {
  const boom = express();
  boom.use(requestId);
  boom.get("/x/:phone", () => {
    throw new Error("SELECT * FROM orders WHERE phone = '+213661234567'");
  });
  boom.get("/down", () => {
    throw adapter({ kind: "DatabaseNotReachable" });
  });
  boom.get("/stale", () => {
    throw coded(409, "ORDER_STALE", "La commande a été modifiée entre-temps.");
  });
  const brands = express.Router();
  brands.get("/:id/:file", () => {
    throw new Error("boom");
  });
  const v1 = express.Router();
  v1.use("/brands", brands);
  boom.use("/api/v1", v1);
  boom.use(errorHandler);

  let log: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    resetOutageLog();
    log = vi.spyOn(logger, "error").mockImplementation(() => undefined);
  });
  afterEach(() => log.mockRestore());

  it("hides an unknown failure: generic 500, request id in body and header, nothing internal", async () => {
    const res = await request(boom).get("/x/0661234567").expect(500);
    expect(res.body).toEqual({ error: { code: "INTERNAL", message: "Une erreur est survenue", requestId: expect.any(String) } });
    expect(res.headers["x-request-id"]).toBe(res.body.error.requestId);
    expect(res.text).not.toMatch(/SELECT|213661234567|stack/);
  });

  it("logs a 5xx once, with the route pattern (never the raw path, which may hold a phone), method, status and code", async () => {
    const res = await request(boom).get("/x/0661234567").expect(500);
    expect(log).toHaveBeenCalledTimes(1);
    const [ctx] = log.mock.calls[0] as [Record<string, unknown>];
    expect(ctx).toMatchObject({ requestId: res.body.error.requestId, method: "GET", route: "/x/:x", status: 500, code: "INTERNAL", userId: null });
    expect(JSON.stringify({ ...ctx, err: undefined })).not.toContain("0661234567");
  });

  it("logs the whole path of a route in a nested router, values masked (server audit B9)", async () => {
    await request(boom).get("/api/v1/brands/cmj2abc123def456/logo.png").expect(500);
    const [ctx] = log.mock.calls[0] as [Record<string, unknown>];
    expect(ctx.route).toBe("/api/v1/brands/:x/logo.png");
  });

  it("does not log refusals (4xx)", async () => {
    await request(boom).get("/stale").expect(409);
    expect(log).not.toHaveBeenCalled();
  });

  it("answers 503 with Retry-After while the database is down, logging one line per 10 s with a count", async () => {
    for (let i = 0; i < 5; i++) {
      const res = await request(boom).get("/down").expect(503);
      expect(res.body.error.code).toBe("UNAVAILABLE");
      expect(res.headers["retry-after"]).toBe("5");
    }
    expect(log).toHaveBeenCalledTimes(1);
  });

  it("keeps a well-formed X-Request-Id (nginx, web) and replaces anything else", async () => {
    expect((await request(boom).get("/stale").set("X-Request-Id", "abcd1234-ef56").expect(409)).body.error.requestId).toBe("abcd1234-ef56");
    const forged = await request(boom).get("/stale").set("X-Request-Id", "<script>").expect(409);
    expect(forged.body.error.requestId).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe("through the real app", () => {
  const app = createApp();
  let s: Session;
  beforeEach(async () => {
    await resetDb();
    s = await loginAs(app, "ADMIN");
  });

  it("parser errors keep their status and get their own code, in the one shape", async () => {
    const bad = await request(app).post("/api/v1/store/checkout/quote").set("Content-Type", "application/json").send("{\"items\":[").expect(400);
    expect(bad.body.error.code).toBe("BAD_JSON");
    const big = await request(app).post("/api/v1/store/checkout/quote").set("Content-Type", "application/json").send(JSON.stringify({ x: "a".repeat(120_000) })).expect(413);
    expect(big.body.error.code).toBe("TOO_LARGE");
  });

  it("refused fields come as `fields` (and `details`, for one release) with French text, not Zod's English", async () => {
    const res = await request(app).get("/api/v1/store/products/%00").expect(400);
    expect(res.body.error.fields).toEqual(res.body.error.details);
    expect(res.body.error.fields[0]).toMatchObject({ path: "params.slug", code: "FORMAT", message: "Format invalide" });
    expect(res.text).not.toMatch(/Invalid|pattern|\^\[/);
  });

  it("deleting something already gone is a 404, not a 500", async () => {
    expect((await s.del("/api/v1/admin/catalog/attributes/doesnotexist123").expect(404)).body.error.code).toBe("NOT_FOUND");
    expect((await s.del("/api/v1/admin/catalog/attributes/values/doesnotexist123").expect(404)).body.error.code).toBe("NOT_FOUND");
  });

  it("two creates racing for one generated slug: one wins, the others get 409, never 500", async () => {
    const tries = await Promise.all(
      Array.from({ length: 6 }, () => s.post("/api/v1/admin/catalog/attributes", { nameFr: "Sillage", nameAr: "الفوحان", type: "SINGLE" })),
    );
    expect(tries.map((r) => r.status).filter((st) => st >= 500)).toEqual([]);
    expect(tries.some((r) => r.status === 201)).toBe(true);
  });

  it("a change and its audit row are one transaction: if the audit fails, the change and its redirect roll back", async () => {
    const cat = (await s.post("/api/v1/admin/catalog/categories", { nameFr: "Orientaux", nameAr: "شرقي" }).expect(201)).body;
    // A trigger refuses this one audit action, standing in for any failure after the change itself.
    await prisma.$executeRawUnsafe(`CREATE OR REPLACE FUNCTION refuse_audit() RETURNS trigger AS $$ BEGIN IF NEW.action = 'category.update' THEN RAISE EXCEPTION 'audit refused'; END IF; RETURN NEW; END $$ LANGUAGE plpgsql`);
    await prisma.$executeRawUnsafe(`CREATE TRIGGER refuse_audit BEFORE INSERT ON "audit_logs" FOR EACH ROW EXECUTE FUNCTION refuse_audit()`);
    const log = vi.spyOn(logger, "error").mockImplementation(() => undefined);
    try {
      await s.patch(`/api/v1/admin/catalog/categories/${cat.id}`, { nameFr: "Ambrés", slug: "ambres" }).expect(500);
    } finally {
      log.mockRestore();
      await prisma.$executeRawUnsafe(`DROP TRIGGER refuse_audit ON "audit_logs"`);
      await prisma.$executeRawUnsafe(`DROP FUNCTION refuse_audit()`);
    }
    expect(await prisma.category.findUniqueOrThrow({ where: { id: cat.id } })).toMatchObject({ nameFr: "Orientaux", slug: cat.slug });
    expect(await prisma.slugRedirect.count()).toBe(0);
  });
});
