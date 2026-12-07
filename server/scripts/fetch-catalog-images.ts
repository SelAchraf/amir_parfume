/**
 * Downloads the catalogue pictures listed in prisma/seeds/image-sources.json from Wikimedia Commons
 * into client/public/catalog/<kind>/<slug>.<ext> (D-068).
 *
 * Only freely licensed files are kept (public domain, CC0, CC BY, CC BY-SA): anything else is refused.
 * Author, licence and source of every file are written to prisma/seeds/image-credits.json and
 * client/public/catalog/CREDITS.md, which CC BY / CC BY-SA require.
 *
 *   pnpm --filter server images:fetch            # only missing files
 *   pnpm --filter server images:fetch -- --force # download everything again
 *
 * Behind an HTTP proxy, run with NODE_USE_ENV_PROXY=1 so Node's fetch uses it.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

export type Kind = "brands" | "notes" | "products";
type Sources = Record<Kind, Record<string, string>>;
export type Credit = {
  file: string;
  source: string;
  author: string;
  license: string;
  licenseUrl: string | null;
  width: number;
  height: number;
};

const SEEDS = resolve(import.meta.dirname, "../prisma/seeds");
const PUBLIC = resolve(import.meta.dirname, "../../client/public");
const API = "https://commons.wikimedia.org/w/api.php";
const UA = "AmirParfumeCatalogImages/1.0 (catalogue seed script)";
/** Width of the downloaded bitmap; vector files are kept as they are. */
const WIDTH = 800;

/** Licences that allow reuse in a shop, with credit. NC, ND and GFDL-only files are refused. */
export function isFreeLicense(name: string): boolean {
  return /^(public domain|pd\b|cc0|cc by(-sa)? \d(\.\d)?( [a-z-]+)?|no restrictions)/i.test(name.trim());
}

/** Commons returns the author as HTML; keep the text only. */
export function plainText(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * SVGs are served from the shop's own origin, where a script inside one would run if the file
 * were opened directly. Refuse any SVG with scripts, event handlers, embedded HTML or outside links.
 */
export function isSafeSvg(svg: string): boolean {
  return !/<script|<foreignObject|<!ENTITY|\son[a-z]+\s*=|javascript:|(?:xlink:)?href\s*=\s*["']\s*(?!#|data:image\/)/i.test(svg);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function get(url: string): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { headers: { "user-agent": UA } });
    if (res.ok) return res;
    if ((res.status === 429 || res.status >= 500) && attempt < 6) {
      await sleep(5000 * (attempt + 1));
      continue;
    }
    throw new Error(`${res.status} ${url}`);
  }
}

type ImageInfo = {
  url: string;
  thumburl?: string;
  thumbwidth?: number;
  thumbheight?: number;
  width: number;
  height: number;
  mime: string;
  descriptionurl: string;
  extmetadata?: Record<string, { value: string } | undefined>;
};

async function info(title: string): Promise<ImageInfo> {
  const q = new URLSearchParams({
    action: "query",
    format: "json",
    titles: title,
    prop: "imageinfo",
    iiprop: "url|size|mime|extmetadata",
    iiurlwidth: String(WIDTH),
  });
  const body = (await (await get(`${API}?${q}`)).json()) as {
    query?: { pages?: Record<string, { imageinfo?: ImageInfo[] }> };
  };
  const page = Object.values(body.query?.pages ?? {})[0];
  const ii = page?.imageinfo?.[0];
  if (!ii) throw new Error(`Not found on Commons: ${title}`);
  return ii;
}

const EXT: Record<string, string> = {
  "image/svg+xml": "svg",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

async function main() {
  const force = process.argv.includes("--force");
  const sources = JSON.parse(readFileSync(resolve(SEEDS, "image-sources.json"), "utf8")) as Sources;
  const creditsPath = resolve(SEEDS, "image-credits.json");
  const credits = new Map<string, Credit>(
    existsSync(creditsPath)
      ? Object.entries(JSON.parse(readFileSync(creditsPath, "utf8")) as Record<string, Credit>)
      : [],
  );
  let fetched = 0;
  let failed = 0;

  for (const kind of ["brands", "notes", "products"] as const) {
    for (const [slug, title] of Object.entries(sources[kind] ?? {})) {
      const known = [...credits].find(([p]) => p.startsWith(`catalog/${kind}/${slug}.`));
      if (!force && known && existsSync(resolve(PUBLIC, known[0])) && known[1].file === title) continue;
      try {
        const ii = await info(title);
        const meta = ii.extmetadata ?? {};
        const license = plainText(meta.LicenseShortName?.value ?? "");
        if (!isFreeLicense(license)) throw new Error(`licence "${license}" not allowed`);
        const ext = EXT[ii.mime];
        if (!ext) throw new Error(`unsupported type ${ii.mime}`);
        const vector = ext === "svg";
        const src = !vector && ii.thumburl && ii.width > WIDTH ? ii.thumburl : ii.url;
        const bytes = Buffer.from(await (await get(src)).arrayBuffer());
        if (vector && !isSafeSvg(bytes.toString("utf8"))) throw new Error("SVG refused: active content");
        const path = `catalog/${kind}/${slug}.${vector ? "svg" : src === ii.url ? ext : "jpg"}`;
        mkdirSync(dirname(resolve(PUBLIC, path)), { recursive: true });
        writeFileSync(resolve(PUBLIC, path), bytes);
        if (known && known[0] !== path) credits.delete(known[0]);
        const scaled = src !== ii.url;
        credits.set(path, {
          file: title,
          source: ii.descriptionurl,
          author: plainText(meta.Artist?.value ?? "") || "Unknown",
          license,
          licenseUrl: meta.LicenseUrl?.value ?? null,
          width: scaled ? (ii.thumbwidth ?? WIDTH) : ii.width,
          height: scaled ? (ii.thumbheight ?? Math.round((ii.height * WIDTH) / ii.width)) : ii.height,
        });
        fetched++;
        process.stdout.write(`✓ ${path}  (${license})\n`);
        await sleep(1000);
      } catch (e) {
        failed++;
        console.error(`✗ ${kind}/${slug}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  }

  const sorted = Object.fromEntries([...credits].sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(creditsPath, JSON.stringify(sorted, null, 2) + "\n");
  writeFileSync(resolve(PUBLIC, "catalog/CREDITS.md"), creditsMarkdown(sorted));
  process.stdout.write(`${fetched} downloaded, ${failed} failed, ${credits.size} in credits.\n`);
  if (failed) process.exitCode = 1;
}

export function creditsMarkdown(credits: Record<string, Credit>): string {
  const cell = (s: string) => s.replace(/\|/g, "\\|");
  return (
    "# Image credits\n\n" +
    "Pictures in this folder come from Wikimedia Commons and are reused under the licence shown.\n" +
    "Generated by `pnpm --filter server images:fetch` from `server/prisma/seeds/image-sources.json`. " +
    "Do not edit by hand.\n\n" +
    "| File | Author | Licence | Source |\n|---|---|---|---|\n" +
    Object.entries(credits)
      .map(([path, c]) => {
        const lic = c.licenseUrl ? `[${cell(c.license)}](${c.licenseUrl})` : cell(c.license);
        return `| \`${path.replace(/^catalog\//, "")}\` | ${cell(c.author)} | ${lic} | [${cell(c.file)}](${c.source}) |`;
      })
      .join("\n") +
    "\n"
  );
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) await main();
