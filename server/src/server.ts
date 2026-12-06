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
const hourly = () => void sweepSessions().then(releaseStaleOrders).then(sweepUploads);
const sweep = setInterval(hourly, 60 * 60 * 1000);
sweep.unref();

function shutdown(signal: string) {
  logger.info({ signal }, "shutting down");
  clearInterval(sweep);
  server.close(() => void prisma.$disconnect().finally(() => process.exit(0)));
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
