#!/usr/bin/env node
/**
 * FR/AR walk (i18n audit P4, D-098): opens the storefront in French and Arabic, and the admin in Arabic,
 * at 360 and 1280 px; checks what step 4 of the audit checked by hand; saves FR/AR screenshot pairs.
 *
 *   pnpm --filter client i18n:walk                      # storefront only, http://localhost:5173
 *   BASE=http://localhost:8080 ADMIN_USER=demo.nadia ADMIN_PASSWORD=… pnpm --filter client i18n:walk
 *
 * Env: BASE (site, default http://localhost:5173), ADMIN_USER / ADMIN_PASSWORD (admin walk, optional),
 * OUT (screenshots, default client/.i18n-walk, git-ignored), CHROME_PATH (else the installed Chrome).
 * Against a running stack with data (dev, or a scratch stack seeded with SEED_DEMO). Read only: it logs
 * in and opens pages, never saves. Exits 1 when a check fails.
 */
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const BASE = (process.env.BASE ?? "http://localhost:5173").replace(/\/$/, "");
const OUT = resolve(process.env.OUT ?? join(dirname(fileURLToPath(import.meta.url)), "../.i18n-walk"));
const WIDTHS = [360, 1280];

/** A dictionary key shown raw (« checkout.title ») instead of its text. */
const RAW_KEY = /\b(nav|search|trust|home|decants|listing|product|cart|checkout|confirm|track|status|wishlist|footer|error|help|delay|common|errors|orders|order|pos|stock|products|productEdit|delivery|settings|shell|dashboard|enum|import|activity|users|images|decant|call)\.[a-z][\w.]+/;
/** French interface words that must not appear in the chrome of an Arabic page (product names may be French). */
const FRENCH_UI = /\b(Panier|Commander|Livraison|Rechercher|Filtrer|Trier|Accueil|Ajouter|Enregistrer|Annuler|Supprimer|Modifier|Fermer|Commandes|Produits|Statut|Valider)\b/;

const problems = [];
const fail = (where, what) => problems.push(`${where}: ${what}`);

async function check(page, where, lang) {
  const r = await page.evaluate(() => {
    const chrome = [...document.querySelectorAll("nav, footer, header, button, label, [role=status], h1, h2, th, legend")].map((e) => e.innerText).join("\n");
    return { dir: document.documentElement.dir, lang: document.documentElement.lang, over: document.documentElement.scrollWidth - innerWidth, text: document.body.innerText, chrome };
  });
  const wantDir = lang === "ar" ? "rtl" : "ltr";
  if (r.dir !== wantDir) fail(where, `dir="${r.dir}", expected ${wantDir}`);
  if (!r.lang.startsWith(lang)) fail(where, `lang="${r.lang}"`);
  if (r.over > 0) fail(where, `${r.over} px of horizontal overflow`);
  const key = r.text.match(RAW_KEY)?.[0];
  if (key) fail(where, `raw key « ${key} »`);
  const fr = lang === "ar" && r.chrome.match(FRENCH_UI)?.[0];
  if (fr) fail(where, `French word « ${fr} » on an Arabic page`);
}

async function shoot(page, name, width) {
  mkdirSync(join(OUT, name), { recursive: true });
  await page.screenshot({ path: join(OUT, name, `${width}.png`), fullPage: width === 360 });
}

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
try {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  page.on("pageerror", (e) => fail(page.url(), `page error: ${e.message}`));

  // A product and a page that exist on this stack.
  const api = async (path) => {
    const res = await page.request.get(`${BASE}/api/v1${path}`);
    if (!res.ok()) throw new Error(`${path}: ${res.status()} (is the stack running at ${BASE}?)`);
    return res.json();
  };
  const product = (await api("/store/products?pageSize=1")).items?.[0]?.slug;
  const store = ["/", "/parfums", "/parfums/homme", "/decants", "/marques", "/panier", "/commande", "/suivi", "/favoris", "/page/livraison-retours", "/page/faq", ...(product ? [`/parfum/${product}`] : [])];

  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    for (const path of store) {
      for (const lang of ["fr", "ar"]) {
        const url = lang === "ar" ? (path === "/" ? "/ar" : `/ar${path}`) : path;
        await page.goto(BASE + url, { waitUntil: "networkidle" });
        await check(page, `${url} @${width}`, lang);
        await shoot(page, `${lang}${path.replace(/\//g, "_")}`, width);
      }
    }
  }

  // The language switch keeps the search (D-097).
  await page.goto(`${BASE}/ar/parfums?q=oud`, { waitUntil: "networkidle" });
  const switchHref = await page.locator('header a[hreflang="fr-DZ"]').first().getAttribute("href");
  if (switchHref !== "/parfums?q=oud") fail("/ar/parfums?q=oud", `language switch goes to ${switchHref}`);

  if (process.env.ADMIN_USER && process.env.ADMIN_PASSWORD) {
    await ctx.addInitScript(() => localStorage.setItem("admin.lang", "ar"));
    await page.goto(`${BASE}/admin/connexion`);
    await page.locator("input").first().fill(process.env.ADMIN_USER);
    await page.locator('input[type="password"]').fill(process.env.ADMIN_PASSWORD);
    await page.locator('button[type="submit"]').click();
    await page.waitForURL((u) => !u.pathname.includes("connexion"), { timeout: 15_000 });
    const first = async (path) => (await (await page.request.get(`${BASE}/api/v1/admin${path}`)).json()).items?.[0]?.id;
    const [orderId, productId] = await Promise.all([first("/orders?pageSize=1"), first("/catalog/products?pageSize=1")]);
    const admin = ["", "/commandes", ...(orderId ? [`/commandes/${orderId}`] : []), "/produits", ...(productId ? [`/produits/${productId}`] : []), "/caisse", "/stock", "/livraison", "/reglages", "/categories", "/marques", "/attributs", "/notes", "/utilisateurs", "/activite", "/compte", "/numeros-bloques", "/pages"];
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      for (const path of admin) {
        await page.goto(`${BASE}/admin${path}`, { waitUntil: "networkidle" });
        await check(page, `/admin${path} @${width}`, "ar");
        await shoot(page, `admin-ar${path.replace(/\/c[a-z0-9]{20,}$/, "/id").replace(/\//g, "_") || "_dashboard"}`, width);
      }
    }
  } else {
    console.log("Admin skipped: set ADMIN_USER and ADMIN_PASSWORD to walk the Arabic admin.");
  }
} finally {
  await browser.close();
}

console.log(`Screenshots: ${OUT}`);
if (problems.length) {
  console.error(`${problems.length} problem(s):\n${problems.map((p) => `  - ${p}`).join("\n")}`);
  process.exit(1);
}
console.log("No problem found.");
