#!/usr/bin/env node
/**
 * Accessibility walk (accessibility audit P1, D-102): runs axe (WCAG 2.2 A + AA) on the storefront in French
 * and Arabic, and on the admin when a login is given, at 360 and 1280 px, in a real Chrome. It covers what the
 * jsdom checks in `pnpm check` can't: colour contrast, target size, scrolling regions, the whole page.
 *
 *   BASE=http://localhost:8080 pnpm --filter client a11y:walk
 *   BASE=… ADMIN_USER=demo.nadia ADMIN_PASSWORD=… pnpm --filter client a11y:walk
 *
 * Env: BASE (site, default http://localhost:5173), ADMIN_USER / ADMIN_PASSWORD (admin walk, optional),
 * CHROME_PATH (else the installed Chrome). Against a running stack with data (dev, or a scratch stack seeded
 * with SEED_DEMO). Read only: it opens pages, presses submit on empty forms (refused before any send) and opens
 * dialogs; it never places an order or saves. Exits 1 when axe finds a violation.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium } from "playwright-core";

const BASE = (process.env.BASE ?? "http://localhost:5173").replace(/\/$/, "");
const WIDTHS = [360, 1280];
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");

const problems = [];
let states = 0;

async function audit(page, where) {
  states++;
  await page.evaluate(AXE);
  const violations = await page.evaluate(async (tags) => {
    // eslint-disable-next-line no-undef
    const r = await axe.run(document, { runOnly: { type: "tag", values: tags }, resultTypes: ["violations"] });
    return r.violations.map((v) => `${v.id} (${v.impact}) ×${v.nodes.length}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
  }, TAGS);
  for (const v of violations) problems.push(`${where}: ${v}`);
}

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
try {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  page.on("pageerror", (e) => problems.push(`${page.url()}: page error: ${e.message}`));
  const go = async (url) => {
    await page.goto(BASE + url, { waitUntil: "networkidle" });
    await page.waitForTimeout(300);
  };

  const res = await page.request.get(`${BASE}/api/v1/store/products?pageSize=1`);
  if (!res.ok()) throw new Error(`products: ${res.status()} (is the stack running at ${BASE}?)`);
  const product = (await res.json()).items?.[0]?.slug;
  const store = ["/", "/parfums", "/parfums/homme", "/decants", "/marques", "/recherche?q=oud", "/panier", "/suivi", "/favoris", "/page/faq", "/page/accessibilite", ...(product ? [`/parfum/${product}`] : [])];

  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: width < 800 ? 780 : 900 });
    for (const lang of ["fr", "ar"]) {
      const L = (path) => (lang === "ar" ? (path === "/" ? "/ar" : `/ar${path}`) : path);
      for (const path of store) {
        await go(L(path));
        await audit(page, `${L(path)} @${width}`);
      }
      // A size in the cart, then the checkout before and after an empty send (the error summary, P3).
      if (product) {
        await go(L(`/parfum/${product}`));
        const add = page.locator("main button.btn-primary").first();
        if (await add.isEnabled().catch(() => false)) {
          await add.click();
          await page.waitForTimeout(800);
          await audit(page, `${L(`/parfum/${product}`)} after adding @${width}`);
        }
      }
      await go(L("/commande"));
      await audit(page, `${L("/commande")} @${width}`);
      const send = page.locator('form button[type="submit"]').last();
      if (await send.count()) {
        await send.click();
        await page.waitForTimeout(400);
        await audit(page, `${L("/commande")} with errors @${width}`);
      }
    }
  }

  if (process.env.ADMIN_USER && process.env.ADMIN_PASSWORD) {
    await page.goto(`${BASE}/admin/connexion`);
    await page.locator('input[autocomplete="username"]').fill(process.env.ADMIN_USER);
    await page.locator('input[type="password"]').fill(process.env.ADMIN_PASSWORD);
    await page.locator('button[type="submit"]').click();
    await page.waitForURL((u) => !u.pathname.includes("connexion"), { timeout: 15_000 });
    const first = async (path) => (await (await page.request.get(`${BASE}/api/v1/admin${path}`)).json()).items?.[0]?.id;
    const [orderId, productId] = await Promise.all([first("/orders?pageSize=1"), first("/catalog/products?pageSize=1")]);
    const admin = ["", "/commandes", ...(orderId ? [`/commandes/${orderId}`] : []), "/produits", "/produits/nouveau", "/produits/importer", "/caisse", "/stock", "/livraison", "/reglages", "/categories", "/marques", "/attributs", "/notes", "/utilisateurs", "/activite", "/compte", "/numeros-bloques", "/pages"];
    for (const lang of ["fr", "ar"]) {
      await page.evaluate((l) => localStorage.setItem("admin.lang", l), lang);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: width < 800 ? 780 : 900 });
        for (const path of admin) {
          await go(`/admin${path}`);
          await audit(page, `/admin${path} (${lang}) @${width}`);
        }
        if (productId) {
          await go(`/admin/produits/${productId}`);
          await audit(page, `/admin/produits/:id (${lang}) @${width}`);
          const size = page.locator("[data-edit-size]:visible").first();
          if (await size.count()) {
            await size.click();
            await page.waitForSelector("dialog[open]", { timeout: 5000 }).catch(() => {});
            await audit(page, `/admin/produits/:id size sheet (${lang}) @${width}`);
            await page.keyboard.press("Escape");
          }
        }
      }
    }
  } else {
    console.log("Admin skipped: set ADMIN_USER and ADMIN_PASSWORD to walk the admin.");
  }
} finally {
  await browser.close();
}

console.log(`${states} states checked.`);
if (problems.length) {
  console.error(`${problems.length} problem(s):\n${problems.map((p) => `  - ${p}`).join("\n")}`);
  process.exit(1);
}
console.log("No violation found.");
