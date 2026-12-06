import { Router } from "express";
import { healthRouter } from "./modules/health/health.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { auditRouter, usersRouter } from "./modules/users/users.routes.js";
import { attributesRouter, brandsRouter, categoriesRouter, notesRouter } from "./modules/catalog/taxonomy.routes.js";
import { productImagesRouter, productsRouter } from "./modules/catalog/products.routes.js";
import { pendingImagesRouter } from "./modules/catalog/pending-images.js";
import { loadSession, requireSession } from "./middleware/auth.js";
import { adminLimiter } from "./middleware/rate-limit.js";
import { requireSameOrigin } from "./middleware/origin.js";
import { storeRouter } from "./modules/store/store.routes.js";
import { invalidateCache } from "./lib/cache.js";
import { blacklistRouter, ordersRouter } from "./modules/orders/orders.routes.js";
import { stockRouter } from "./modules/inventory/inventory.routes.js";
import { deliveryRouter } from "./modules/delivery/delivery.routes.js";
import { settingsRouter } from "./modules/settings/settings.routes.js";
import { pagesRouter } from "./modules/pages/pages.routes.js";
import { posRouter } from "./modules/pos/pos.routes.js";
import { dashboardRouter } from "./modules/dashboard/dashboard.routes.js";

/**
 * Admin API: every route below /admin requires a session (+ CSRF on writes) and declares
 * its own permission with requirePermission(). A test walks this router and fails on any
 * route without a permission guard (deny by default, SECURITY.md).
 */
export function adminRouter(): Router {
  const r = Router();
  r.use("/users", usersRouter);
  r.use("/audit", auditRouter);
  r.use("/catalog/categories", categoriesRouter);
  r.use("/catalog/brands", brandsRouter);
  r.use("/catalog/attributes", attributesRouter);
  r.use("/catalog/notes", notesRouter);
  r.use("/catalog/products", productsRouter);
  r.use("/catalog/images", productImagesRouter);
  r.use("/catalog/uploads", pendingImagesRouter);
  r.use("/orders", ordersRouter);
  r.use("/blacklist", blacklistRouter);
  r.use("/stock", stockRouter);
  r.use("/delivery", deliveryRouter);
  r.use("/settings", settingsRouter);
  r.use("/pages", pagesRouter);
  r.use("/pos", posRouter);
  r.use("/dashboard", dashboardRouter);
  return r;
}

export function apiRouter(): Router {
  const r = Router();
  r.use(requireSameOrigin);
  r.use("/health", healthRouter);
  r.use("/store", storeRouter);
  r.use(loadSession);
  r.use("/auth", authRouter);
  // Any successful admin write refreshes the public cache (catalog, settings, delivery…).
  r.use("/admin", (req, res, next) => {
    if (req.method !== "GET") res.on("finish", () => res.statusCode < 400 && invalidateCache());
    next();
  });
  r.use("/admin", adminLimiter, requireSession, adminRouter());
  return r;
}
