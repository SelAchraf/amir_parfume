import { Router } from "express";
import { prisma } from "../../lib/prisma.js";

export const healthRouter = Router();

/** Answers within about 2 s whatever the database does (a hung database used to hang the check too, audit E5). */
const HEALTH_DB_MS = 2_000;

healthRouter.get("/", async (_req, res) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<"down">((resolve) => {
    timer = setTimeout(() => resolve("down"), HEALTH_DB_MS);
  });
  const ping = prisma.$queryRaw`SELECT 1`.then(() => "up" as const, () => "down" as const);
  const db = await Promise.race([ping, timeout]);
  clearTimeout(timer);
  res
    .status(db === "up" ? 200 : 503)
    .set("Cache-Control", "no-store")
    .json({ status: db === "up" ? "ok" : "degraded", db });
});
