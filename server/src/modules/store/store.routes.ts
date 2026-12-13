import { Router, type RequestHandler, type Response } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { env } from "../../config/env.js";
import { clientIp } from "../../lib/client-ip.js";
import { tooMany } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { validate } from "../../middleware/validate.js";
import * as catalog from "./catalog.service.js";
import * as checkout from "./checkout.service.js";
import { listingQuery, orderSchema, quoteSchema, slugParam, trackQuery, wilayaParam } from "./store.schema.js";

/** Keyed on the shopper, not on the web server that renders for them (D-050). */
const limiter = (windowMs: number, limit: number) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator: (req) => ipKeyGenerator(clientIp(req) ?? "unknown"),
    skip: () => env.NODE_ENV === "test",
    handler: (_q, _r, next) => next(tooMany()),
  });

const browseLimit = limiter(60_000, 300);
/** Per visitor IP: high enough for many phones behind one carrier IP (CGNAT); the per-phone limit (3 / h) stays (D-092). */
const orderLimit = limiter(60 * 60_000, 20);
const trackLimit = limiter(15 * 60_000, 10);

/** Public, short-lived caching; Express adds a weak ETag to JSON bodies for revalidation. */
const publicCache: RequestHandler = (_req, res, next) => {
  res.set("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
  next();
};

/** A slug that moved answers 301 with the new slug (the web app turns it into an HTTP 301). */
async function withMoved(res: Response, load: () => Promise<unknown>) {
  try {
    res.json(await load());
  } catch (err) {
    if (err instanceof catalog.MovedError) {
      res.status(301).set("Cache-Control", "public, max-age=300").json({ movedTo: err.slug });
      return;
    }
    throw err;
  }
}

const ATTR_KEYS = new Set(Object.keys(listingQuery.shape));

export const storeRouter = Router();
storeRouter.use(browseLimit);

storeRouter.get("/settings", publicCache, async (_req, res) => {
  res.json(await catalog.publicSettings());
});

storeRouter.get("/home", publicCache, async (_req, res) => {
  res.json(await catalog.home());
});

storeRouter.get("/nav", publicCache, async (_req, res) => {
  const [categories, brands, attributes] = await Promise.all([catalog.publicCategories(), catalog.publicBrands(), catalog.publicAttributes()]);
  res.json({ categories, brands: brands.filter((b) => b.count > 0), attributes });
});

storeRouter.get("/products", publicCache, validate({ query: listingQuery }), async (req, res) => {
  const q = req.query as unknown as Record<string, unknown> & ReturnType<typeof listingQuery.parse>;
  const attrs: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(q)) {
    if (!ATTR_KEYS.has(k) && typeof v === "string" && /^[a-z0-9-]{1,40}$/.test(k)) attrs[k] = v.split(",").filter(Boolean).slice(0, 20);
  }
  res.json(
    await catalog.listing({
      q: q.q, gender: q.gender, category: q.category, brand: q.brand, concentration: q.concentration, size: q.size,
      priceMin: q.priceMin, priceMax: q.priceMax, inStock: Boolean(q.inStock), promo: Boolean(q.promo), decant: Boolean(q.decant),
      attrs, sort: q.sort, page: q.page, pageSize: q.pageSize,
    }),
  );
});

storeRouter.get("/products/:slug", publicCache, validate({ params: slugParam }), (req, res) => withMoved(res, () => catalog.product(String(req.params.slug))));
storeRouter.get("/categories/:slug", publicCache, validate({ params: slugParam }), (req, res) => withMoved(res, () => catalog.category(String(req.params.slug))));
storeRouter.get("/brands", publicCache, async (_req, res) => {
  res.json({ items: (await catalog.publicBrands()).filter((b) => b.count > 0) });
});
storeRouter.get("/brands/:slug", publicCache, validate({ params: slugParam }), (req, res) => withMoved(res, () => catalog.brand(String(req.params.slug))));
storeRouter.get("/pages/:slug", publicCache, validate({ params: slugParam }), (req, res) => withMoved(res, () => catalog.page(String(req.params.slug))));

storeRouter.get("/sitemap", publicCache, async (_req, res) => {
  res.json(await catalog.sitemapEntries());
});
storeRouter.get("/delivery", publicCache, async (_req, res) => {
  res.json({ items: await catalog.deliveryRates() });
});
storeRouter.get("/delivery/:code/communes", publicCache, validate({ params: wilayaParam }), async (req, res) => {
  res.json({ items: await catalog.communes(Number(req.params.code)) });
});

storeRouter.post("/checkout/quote", validate({ body: quoteSchema }), async (req, res) => {
  const { items, wilayaCode, deliveryMode } = req.body as ReturnType<typeof quoteSchema.parse>;
  res.set("Cache-Control", "no-store").json(await checkout.quote(prisma, items, wilayaCode, deliveryMode));
});

storeRouter.post("/orders", orderLimit, validate({ body: orderSchema }), async (req, res) => {
  const order = await checkout.placeOrder(req.body, clientIp(req));
  res.status(201).set("Cache-Control", "no-store").json(order);
});

/** POST so the phone never sits in a URL, and so never in access logs (SECURITY.md, A09). */
storeRouter.post("/orders/track", trackLimit, validate({ body: trackQuery }), async (req, res) => {
  const { number, phone } = req.body as { number: string; phone: string };
  res.set("Cache-Control", "no-store").json(await checkout.track(number, phone));
});
