#!/usr/bin/env node
/**
 * Overflow sweep (mobile and responsive audit, docs/audits/mobile-responsive-2026-12.md).
 *
 * Opens the storefront (and, with an admin login, the back office) in Chrome at every width from 320 to 2560 px,
 * in French and in Arabic, and fails when anything runs past the screen: sideways scroll of the page, or text
 * outside the window or cut by its box. Also checks the storefront at 130 % and 200 % text (Android "large font").
 *
 * Not part of `pnpm check`: it needs a running site with data. Run it against `pnpm dev` or a production build:
 *
 *   pnpm sweep:overflow                                   # http://localhost:5173, storefront only
 *   BASE_URL=http://localhost:3000 pnpm sweep:overflow
 *   SWEEP_ADMIN_USER=demo.nadia SWEEP_ADMIN_PASSWORD=… pnpm sweep:overflow   # adds the admin and the till
 *   SWEEP_PRODUCTS=slug-a,slug-b                          # product pages to include (default: the first 3 listed)
 *   SWEEP_STEP=40                                         # px between widths (default 80; the audit used 40)
 *   CHROME_PATH=/usr/bin/chromium                         # if Chrome is somewhere else
 *
 * Keep a product with a very long name in the data you sweep (the audit's M2 and M12 only show with one).
 * Uses playwright-core with the system Chrome: no browser download.
 */
import { chromium } from "playwright-core";
import { existsSync } from "node:fs";

const BASE = (process.env.BASE_URL ?? "http://localhost:5173").replace(/\/$/, "");
const STEP = Number(process.env.SWEEP_STEP ?? 80);
const CHROME =
  process.env.CHROME_PATH ?? ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((p) => existsSync(p));
if (!CHROME) {
  console.error("No Chrome found: set CHROME_PATH.");
  process.exit(2);
}

const widths = [...new Set([320, 360, 375, 390, 412, 640, 768, 820, 1024, 1280, 1366, 1440, 1920, 2560, ...Array.from({ length: Math.floor((2560 - 320) / STEP) + 1 }, (_, i) => 320 + i * STEP)])].sort((a, b) => a - b);

const STORE = ["/", "/parfums", "/marques", "/decants", "/recherche?q=parfum", "/panier", "/commande", "/suivi", "/favoris", "/page/livraison-retours", "/page/faq", "/page/contact"];
const ADMIN = ["/admin", "/admin/commandes", "/admin/produits", "/admin/produits/nouveau", "/admin/stock", "/admin/caisse", "/admin/livraison", "/admin/reglages", "/admin/utilisateurs", "/admin/marques", "/admin/attributs"];

/** Runs in the page: what runs off the screen at this width. */
function probe() {
  const W = document.documentElement.clientWidth;
  const out = [];
  const label = (el) => `${el.tagName.toLowerCase()} "${(el.innerText || el.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 40)}"`;
  if (document.documentElement.scrollWidth > W + 1) out.push(`page scrolls sideways by ${document.documentElement.scrollWidth - W}px`);
  // Screen-reader-only text (also a responsive `max-sm:sr-only`) is clipped on purpose: Tailwind's sr-only is a 1 px box with clip-path inset(50%).
  const srOnly = (el) => {
    for (let e = el; e && e !== document.body; e = e.parentElement) if (getComputedStyle(e).clipPath === "inset(50%)") return true;
    return false;
  };
  const hidden = (el) => !el.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true }) || el.closest("[aria-hidden=true], dialog:not([open])") || srOnly(el);
  const scroller = (el) => {
    for (let e = el; e && e !== document.body; e = e.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(e).overflowX)) return e;
    return null;
  };
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode()); ) {
    const el = n.parentElement;
    if (!n.data.trim() || !el || /SCRIPT|STYLE|OPTION|NOSCRIPT/.test(el.tagName) || hidden(el)) continue;
    const r = document.createRange();
    r.selectNodeContents(n);
    const rects = [...r.getClientRects()].filter((x) => x.width > 1 && x.height > 1);
    const box = scroller(el);
    for (const x of rects) {
      if (!box && (x.right > W + 1 || x.left < -1)) {
        out.push(`text off screen: ${label(el)}`);
        break;
      }
      if (box) {
        const s = getComputedStyle(box);
        const b = box.getBoundingClientRect();
        if (/hidden|clip/.test(s.overflowX) && s.textOverflow !== "ellipsis" && !/-webkit-box/.test(s.display) && (x.right > b.right + 1.5 || x.left < b.left - 1.5)) {
          out.push(`text cut by its box: ${label(el)}`);
          break;
        }
      }
    }
  }
  return [...new Set(out)];
}

const browser = await chromium.launch({ executablePath: CHROME });
const failures = [];
let checks = 0;

async function sweep(paths, { storageState, admin = false } = {}) {
  for (const lang of ["fr", "ar"]) {
    for (const w of widths) {
      const ctx = await browser.newContext({ viewport: { width: w, height: w < 1024 ? 800 : 900 }, isMobile: w < 1024, hasTouch: w < 1024, reducedMotion: "reduce", storageState });
      if (admin) await ctx.addInitScript((l) => localStorage.setItem("admin.lang", l), lang);
      const page = await ctx.newPage();
      for (const p of paths) {
        const url = BASE + (admin || lang === "fr" ? p : `/ar${p === "/" ? "" : p}`);
        await page.goto(url, { waitUntil: "networkidle" }).catch(() => {});
        await page.evaluate(() => document.fonts.ready);
        const found = await page.evaluate(probe);
        checks++;
        for (const f of found) failures.push(`${lang} ${w}px ${url.replace(BASE, "")}: ${f}`);
      }
      await ctx.close();
    }
  }
}

async function sweepTextSize() {
  for (const lang of ["fr", "ar"]) {
    for (const size of [130, 200]) {
      const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
      await ctx.addInitScript((s) => document.addEventListener("DOMContentLoaded", () => (document.documentElement.style.fontSize = `${s}%`)), size);
      const page = await ctx.newPage();
      for (const p of STORE) {
        const url = BASE + (lang === "fr" ? p : `/ar${p === "/" ? "" : p}`);
        await page.goto(url, { waitUntil: "networkidle" }).catch(() => {});
        await page.evaluate(() => document.fonts.ready);
        const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        checks++;
        if (over > 1) failures.push(`${lang} 360px text ${size}% ${p}: page scrolls sideways by ${over}px`);
      }
      await ctx.close();
    }
  }
}

async function productPaths() {
  const given = process.env.SWEEP_PRODUCTS?.split(",").filter(Boolean);
  if (given?.length) return given.map((s) => `/parfum/${s}`);
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(`${BASE}/parfums`, { waitUntil: "networkidle" });
  const hrefs = await page.$$eval("a[href^='/parfum/']", (as) => [...new Set(as.map((a) => a.getAttribute("href")))].slice(0, 3));
  await ctx.close();
  return hrefs;
}

async function adminState() {
  const user = process.env.SWEEP_ADMIN_USER;
  const password = process.env.SWEEP_ADMIN_PASSWORD;
  if (!user || !password) return null;
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(`${BASE}/admin/connexion`, { waitUntil: "networkidle" });
  await page.locator("input").first().fill(user);
  await page.locator("input[type=password]").fill(password);
  await page.locator("button[type=submit]").click();
  await page.waitForURL((u) => !u.pathname.includes("connexion"));
  // A few product editors and orders too: the long names live there.
  await page.goto(`${BASE}/admin/produits`, { waitUntil: "networkidle" });
  const editors = await page.$$eval("a[href^='/admin/produits/']", (as) => [...new Set(as.map((a) => a.getAttribute("href")))].filter((h) => /\/produits\/[^/]+$/.test(h) && !/nouveau|importer/.test(h)).slice(0, 3));
  await page.goto(`${BASE}/admin/commandes`, { waitUntil: "networkidle" });
  const orders = await page.$$eval("a[href^='/admin/commandes/']", (as) => [...new Set(as.map((a) => a.getAttribute("href")))].filter((h) => /\/commandes\/[^/]+$/.test(h)).slice(0, 2));
  const state = await ctx.storageState();
  await ctx.close();
  return { state, extra: [...editors, ...orders] };
}

try {
  const products = await productPaths();
  console.log(`Sweeping ${BASE}: ${widths.length} widths (${widths[0]}–${widths.at(-1)} px), FR and AR.`);
  await sweep([...STORE, ...products]);
  await sweepTextSize();
  const admin = await adminState();
  if (admin) await sweep([...ADMIN, ...admin.extra], { storageState: admin.state, admin: true });
  else console.log("Admin skipped (set SWEEP_ADMIN_USER and SWEEP_ADMIN_PASSWORD to include it).");
} finally {
  await browser.close();
}

console.log(`${checks} page checks.`);
if (failures.length) {
  console.error(`${failures.length} problem(s):\n${failures.map((f) => `  ${f}`).join("\n")}`);
  process.exit(1);
}
console.log("No overflow.");
