import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./lib/logger.js";
import { prisma } from "./lib/prisma.js";
import { autoReleaseUnconfirmed } from "./modules/orders/orders.service.js";
import { sweepPendingImages } from "./modules/catalog/pending-images.js";

const app = createApp();
const onListen = () => logger.info({ host: env.HOST ?? "*", port: env.PORT }, "api listening");
const server = env.HOST ? app.listen(env.PORT, env.HOST, onListen) : app.listen(env.PORT, onListen);

/** Hourly sweep of expired sessions (ARCHITECTURE.md §5). */
async function sweepSessions() {
  try {
    const { count } = await prisma.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
    if (count) logger.info({ count }, "expired sessions removed");
  } catch (err) {
    logger.error({ err }, "session sweep failed");
  }
}
/** Hourly: cancel web orders left unconfirmed past the configured delay, releasing their stock (D-009). */
async function releaseStaleOrders() {
  try {
    const count = await autoReleaseUnconfirmed();
    if (count) logger.info({ count }, "unconfirmed orders released");
  } catch (err) {
    logger.error({ err }, "auto-release failed");
  }
}
/** Hourly: images uploaded from a create form that was never saved, after 24 h (D-059). */
async function sweepUploads() {
  try {
    const count = await sweepPendingImages();
    if (count) logger.info({ count }, "unattached uploads removed");
  } catch (err) {
    logger.error({ err }, "upload sweep failed");
  }
}
/** The hourly jobs in progress, so a shutdown lets them finish their transaction instead of cutting them. */
let running: Promise<void> | null = null;
const hourly = () => {
  if (running) return;
  running = sweepSessions().then(releaseStaleOrders).then(sweepUploads).finally(() => (running = null));
};
const sweep = setInterval(hourly, 60 * 60 * 1000);
sweep.unref();

/** systemd sends SIGKILL after 15 s (TimeoutStopSec): finish well before, whatever is still open. */
const SHUTDOWN_GRACE_MS = 10_000;
let stopping = false;
/** The highest code asked for: a crash during a drain still exits 1, never 0 (server audit B10). */
let exitCode = 0;

/**
 * Deploy or restart (error-handling audit E14): stop taking requests, let the ones in flight and a running
 * hourly job finish (each order is one transaction, so nothing is left half done), then close the pool.
 */
function shutdown(signal: string, code = 0) {
  exitCode = Math.max(exitCode, code);
  if (stopping) return;
  stopping = true;
  logger.info({ signal }, "shutting down");
  clearInterval(sweep);
  setTimeout(() => {
    logger.error({ signal }, "shutdown grace period over, exiting");
    process.exit(exitCode || 1);
  }, SHUTDOWN_GRACE_MS).unref();
  server.close(() => {
    void Promise.resolve(running)
      .catch(() => undefined)
      .then(() => prisma.$disconnect())
      .finally(() => process.exit(exitCode));
  });
  server.closeIdleConnections();
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

/**
 * A bug outside any request: log it once as JSON (pino writes synchronously to stdout), then exit so systemd
 * restarts a clean process (Restart=on-failure). Continuing after an uncaught exception is unsafe.
 */
process.on("uncaughtException", (err) => {
  logger.fatal({ err }, "uncaught exception");
  shutdown("uncaughtException", 1);
});
process.on("unhandledRejection", (reason) => {
  logger.fatal({ err: reason instanceof Error ? reason : new Error(String(reason)) }, "unhandled rejection");
  shutdown("unhandledRejection", 1);
});
