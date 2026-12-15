import { useRef, useState } from "react";
import { Link } from "react-router";
import type { Route } from "./+types/home";
import { store } from "~/services/store";
import { localeFromPath, type Locale } from "~/lib/i18n";
import { homeMeta, shopJsonLdFromApi } from "~/lib/seo.server";
import { formatAlgerianMobile, whatsappLink } from "~/lib/phone";
import { useLocale } from "~/lib/use-locale";
import { useShell } from "~/app/locale-boundary";
import { Icon } from "~/components/store/icons";
import { BrandMarquee } from "~/components/store/brand-marquee";
import { DecantsSection } from "~/components/store/decants-section";
import { tabBarClass, tabClass, useActiveInView } from "~/components/store/tabs";
import { ProductCard } from "~/components/product/product-card";
import { Picture } from "~/components/ui/picture";
import { replay } from "~/components/motion/replay";
import type { Card, ScentFamily } from "~/types/store";
import { Contain } from "~/app/failure";

export async function loader({ request }: Route.LoaderArgs) {
  const { pathname } = new URL(request.url);
  const [home, shop] = await Promise.all([store.home(), shopJsonLdFromApi({ identity: true }).catch(() => [])]);
  // Title, description, previews and the Store JSON-LD are built on the server (lib/seo.server.ts, D-099).
  return { home, meta: homeMeta(shop, pathname, localeFromPath(pathname)) };
}

export function meta({ loaderData: d, location }: Route.MetaArgs) {
  const locale = localeFromPath(location.pathname);
  return [
    ...(d?.meta ?? []),
    // Here, not in `links`: only `meta` knows the language, and each language has its own picture.
    ...Object.values(heroImages(locale)).map((p) => ({ tagName: "link" as const, rel: "preload", as: "image", type: "image/webp", media: p.media, imageSrcSet: p.srcSet, imageSizes: p.sizes, fetchPriority: "high" })),
  ];
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { home } = loaderData;
  return (
    <>
      <Hero />
      <Ledger />
      <Shop newest={home.newest} best={home.best} promo={home.promo} />
      <Families families={home.families} />
      <Categories categories={home.categories} />
      {home.brands.length > 0 && <Contain name="brands"><BrandMarquee brands={home.brands} /></Contain>}
      <DecantsSection decants={home.decants} />
    </>
  );
}

const WRAP = "mx-auto max-w-330 px-4 sm:px-8";

// ───────────── Hero: the owner's picture, edge to edge ─────────────
// Two crops, each mirrored for Arabic so the bottles stay opposite the words. `media` matches the `wide:` variant.
const WIDE = "(min-aspect-ratio: 1/1)";
function heroImages(locale: Locale) {
  const rtl = locale === "ar" ? "-rtl" : "";
  const set = (name: string, widths: number[]) => widths.map((w) => `/hero/${name}${rtl}-${w}.webp ${w}w`).join(", ");
  return {
    // The box is never taller than 56vw, so the picture is drawn at most 131vw wide.
    wide: { media: WIDE, srcSet: set("hero", [1280, 1916]), sizes: "131vw", width: 1916, height: 821 },
    tall: { media: `not all and ${WIDE}`, src: `/hero/hero-mobile${rtl}-750.webp`, srcSet: set("hero-mobile", [750, 1122]), sizes: "100vw", width: 1122, height: 1402 },
  };
}

function Hero() {
  const { t, path, locale } = useLocale();
  const { wide, tall } = heroImages(locale);
  // CSS, not Motion: it runs on the server-rendered page before any JS arrives (D-074). Title, then the button one step later.
  return (
    <section aria-labelledby="h1" className="bg-prune relative isolate h-[clamp(30rem,82svh,56rem)] overflow-clip wide:h-[max(22rem,min(88svh,820px,56vw))] short:h-[max(16rem,calc(100svh-6.5rem))]">
      <picture>
        <source media={wide.media} srcSet={wide.srcSet} sizes={wide.sizes} width={wide.width} height={wide.height} />
        <img
          src={tall.src}
          srcSet={tall.srcSet}
          sizes={tall.sizes}
          width={tall.width}
          height={tall.height}
          alt=""
          fetchPriority="high"
          className="absolute inset-0 -z-20 size-full object-cover object-[58%_100%] hero-settle rtl:object-[42%_100%] wide:object-[88%_50%] wide:rtl:object-[12%_50%]"
        />
      </picture>
      <div aria-hidden className="hero-scrim absolute inset-0 -z-10" />
      <div className={`${WRAP} text-nacre flex h-full flex-col items-start justify-between gap-8 py-8 wide:justify-center short:gap-5 short:py-5`}>
        <h1
          id="h1"
          className={`font-display opsz-60 max-w-[15ch] text-[clamp(2.1rem,9.4vw,3.5rem)] leading-[1.06] rtl:leading-[1.4] wide:text-[clamp(2rem,5vw,4.75rem)] hero-rise`}
        >
          {t("home.heroTitle")}
        </h1>
        <div className="hero-rise [--rise-delay:120ms]">
          <Link to={path("/parfums")} prefetch="intent" className="btn-primary focus-visible:outline-nacre h-13 px-7 text-base">
            {t("home.heroCta")} <Icon name="arrow" className="flip-rtl size-4.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}

// ───────────── Trust ledger ─────────────
function Ledger() {
  const { t } = useLocale();
  const whatsapp = useShell().settings.store?.whatsapp;
  const items = [
    { title: t("trust.cod"), sub: t("trust.codSub") },
    { title: t("trust.wilayas"), sub: t("trust.wilayasSub") },
    { title: t("trust.shop"), sub: t("trust.shopSub") },
    // The confirmation call, said on the home page since « Comment commander » left it (D-086).
    { title: t("trust.call"), sub: t("trust.callSub") },
  ];
  const cell = "block h-full py-4 pe-3 lg:py-5";
  const title = "block text-sm leading-snug font-semibold sm:text-base";
  const sub = "text-brume mt-1 block text-small leading-snug";
  return (
    <section aria-label={t("trust.label")} className="border-ligne @container border-b">
      {/* Two per row on phones (an odd last cell spans the row), one row from `lg`: four cells, five with WhatsApp. */}
      <ul className={`${WRAP} narrow-1col *:border-ligne grid grid-cols-2 *:even:border-s *:even:ps-4 *:nth-[n+3]:border-t *:last:odd:col-span-2 ${whatsapp ? "lg:grid-cols-5" : "lg:grid-cols-4"} lg:*:last:odd:col-span-1 lg:*:nth-[n+2]:border-s lg:*:nth-[n+2]:ps-6 lg:*:nth-[n+3]:border-t-0`}>
        {items.map((it) => (
          <li key={it.title}>
            <div className={cell}>
              <strong className={title}>{it.title}</strong>
              <span className={sub}>{it.sub}</span>
            </div>
          </li>
        ))}
        {whatsapp && (
          <li>
            <a href={whatsappLink(whatsapp)} target="_blank" rel="noopener" className={`${cell} group no-underline -outline-offset-2`}>
              <strong className={title}>{t("trust.whatsapp")}</strong>
              <span className={`${sub} text-link underline`}><bdi dir="ltr" className="num">{formatAlgerianMobile(whatsapp)}</bdi></span>
            </a>
          </li>
        )}
      </ul>
    </section>
  );
}

// ───────────── Tabbed shop, asymmetric grid ─────────────
export function Shop({ newest, best, promo }: { newest: Card[]; best: Card[]; promo: Card[] }) {
  const { t, path, rtl } = useLocale();
  const tabs = [
    { key: "new", label: t("home.tabNew"), items: newest },
    { key: "best", label: t("home.tabBest"), items: best },
    { key: "promo", label: t("home.tabPromo"), items: promo },
  ].filter((x) => x.items.length > 0);
  const [active, setActive] = useState(tabs[0]?.key);
  const panel = useRef<HTMLDivElement>(null);
  const current = tabs.find((x) => x.key === active) ?? tabs[0];
  const bar = useActiveInView<HTMLDivElement>(current?.key);
  if (!current) return null;
  const items = current.items.slice(0, 5);
  const choose = (key: string) => {
    setActive(key);
    if (key !== current.key) replay(panel.current, "page-in");
  };
  return (
    <section aria-labelledby="h-shop" className="py-16 lg:py-28">
      <div className={WRAP}>
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <h2 id="h-shop" className="section-title">{t("home.shopTitle")}</h2>
          <Link to={path("/parfums")} className="text-link inline-flex min-h-11 items-center gap-2 text-sm">
            {t("home.allPerfumes")} <Icon name="arrow" className="flip-rtl size-4" />
          </Link>
        </div>
        <div
          ref={bar}
          role="tablist"
          aria-label={t("home.shopTitle")}
          className={tabBarClass}
          onKeyDown={(e) => {
            // Tabs pattern (a11y audit A6): arrows move and select, mirrored in Arabic; Home and End.
            const i = tabs.indexOf(current);
            const back = rtl ? "ArrowRight" : "ArrowLeft";
            const next = e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : e.key === back ? i - 1 : e.key === (back === "ArrowLeft" ? "ArrowRight" : "ArrowLeft") ? i + 1 : null;
            if (next === null) return;
            e.preventDefault();
            const n = (next + tabs.length) % tabs.length;
            const tab = tabs[n];
            if (tab) choose(tab.key);
            e.currentTarget.querySelectorAll<HTMLElement>("[role=tab]")[n]?.focus();
          }}
        >
          {tabs.map((tab) => (
            <button
              key={tab.key}
              id={`shop-tab-${tab.key}`}
              role="tab"
              type="button"
              aria-selected={tab.key === current.key}
              tabIndex={tab.key === current.key ? 0 : -1}
              aria-controls="shop-panel"
              onClick={() => choose(tab.key)}
              className={tabClass}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div ref={panel} id="shop-panel" role="tabpanel" aria-labelledby={`shop-tab-${current.key}`} className="mt-8 grid grid-cols-2 gap-x-3 gap-y-10 sm:gap-x-5 lg:grid-cols-4">
          {items.map((c, i) => (
            <div key={c.id} className={i === 0 ? "col-span-2 lg:row-span-2 lg:flex lg:flex-col" : ""}>
              <ProductCard card={c} large={i === 0} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ───────────── Scent families: a ruled index ─────────────
// Flex, not grid: the last row always fills its width, whatever number of families the owner keeps.
function Families({ families }: { families: ScentFamily[] }) {
  const { t, pick, path, locale } = useLocale();
  if (!families.length) return null;
  return (
    <section aria-labelledby="h-fam" className="bg-poudre @container py-16 lg:py-28">
      <div className={WRAP}>
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-3">
          <h2 id="h-fam" className="section-title">{t("home.familiesTitle")}</h2>
          <p className="text-brume max-w-[38ch]">{t("home.familiesBody")}</p>
        </div>
        {/* The 1 px gaps show the list's own ground: hairlines that never double up, in either direction. */}
        <ul className="narrow-full bg-ligne-forte/40 border-ligne-forte/40 mt-8 flex flex-wrap gap-px border-y lg:mt-12">
          {families.map((f) => (
            <li key={f.slug} className="bg-poudre min-w-0 grow basis-[calc(50%-1px)] lg:basis-[calc(25%-1px)]">
              <Link
                to={path(`/parfums/famille/${f.slug}`)}
                className="group before:bg-accent before:ease-expo relative isolate flex h-full min-h-40 no-underline before:absolute before:inset-0 before:-z-10 before:origin-bottom before:scale-y-0 before:transition-[scale] before:duration-320 hover:before:scale-y-100 focus-visible:-outline-offset-4 sm:min-h-48 lg:min-h-60"
              >
                <div className="flex min-w-0 flex-1 flex-col justify-between gap-6 p-4 lg:p-6">
                  <span className="text-brume group-hover:text-on-accent flex items-center justify-between gap-2 text-small transition-colors duration-160">
                    <span className="num">{t("listing.count", { count: f.count })}</span>
                    <Icon name="arrow" className="flip-rtl ease-expo size-4.5 shrink-0 transition-[translate] duration-320 group-hover:translate-x-1 rtl:group-hover:-translate-x-1" />
                  </span>
                  <div className="grid gap-1.5">
                    <h3 className="font-display opsz-24 group-hover:text-on-accent text-h3 lg:text-3xl leading-tight transition-colors duration-160">{pick(f.labelFr, f.labelAr)}</h3>
                    {f.notes.length > 0 && (
                      <span className="text-brume group-hover:text-on-accent text-small leading-snug transition-colors duration-160">
                        {f.notes.map((n) => pick(n.nameFr, n.nameAr)).join(locale === "ar" ? "، " : ", ")}
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ───────────── Category mosaic ─────────────
// Desktop, four columns: a tall lead tile with up to six tiles beside it (two per row); further tiles go in rows
// of four, the last row sharing its width. Phones: the lead, then two per row. No blank cell either way.
const LEAD_ROWS = ["lg:row-span-1", "lg:row-span-2", "lg:row-span-3"];
const LAST_ROW = [[], ["lg:col-span-4"], ["lg:col-span-2", "lg:col-span-2"], ["", "", "lg:col-span-2"]];
function tileSpan(i: number, n: number) {
  const others = n - 1;
  if (i === 0) return `col-span-2 row-span-2 ${LEAD_ROWS[Math.min(3, Math.max(1, Math.ceil(others / 2))) - 1]}`;
  const phone = i === others && others % 2 ? "col-span-2" : "";
  if (others <= 6) return phone; // an odd last tile spans the two columns beside the lead as well
  const inLast = (others - 6) % 4;
  const lg = i >= n - inLast ? LAST_ROW[inLast]?.[i - (n - inLast)] : "";
  return `${phone} ${lg || (phone ? "lg:col-span-1" : "")}`;
}
function Categories({ categories }: { categories: Route.ComponentProps["loaderData"]["home"]["categories"] }) {
  const { t, pick, path } = useLocale();
  const list = categories.filter((c) => c.count > 0);
  if (!list.length) return null;
  return (
    <section aria-labelledby="h-cat" className="@container py-12 lg:py-20">
      <div className={WRAP}>
        <h2 id="h-cat" className="section-title">{t("home.categoriesTitle")}</h2>
        <ul className="narrow-1col mt-8 grid auto-rows-48 grid-cols-2 gap-3 sm:auto-rows-64 sm:gap-5 lg:auto-rows-60 lg:grid-cols-4">
          {list.map((c, i) => {
            const span = tileSpan(i, list.length);
            return (
              <li key={c.slug} className={span}>
                <Link to={path(`/rayon/${c.slug}`)} className="group bg-nacre flex h-full flex-col no-underline">
                  <span className="bg-poudre relative min-h-0 flex-1 overflow-hidden">
                    <Picture
                      preset={i === 0 ? "category-lead" : "category-tile"}
                      src={c.imageUrl}
                      alt=""
                      sizes={i > 0 && span.includes("col-span") ? "(min-width: 1024px) 47vw, 92vw" : undefined}
                      fill
                      imgClassName="transition-[scale] duration-320 group-hover:scale-[1.03]"
                    />
                  </span>
                  <span className={`flex flex-wrap justify-between gap-x-3 px-3 py-2.5 sm:flex-row sm:items-baseline sm:px-4 sm:py-3 ${i === 0 ? "items-baseline" : "flex-col"}`}>
                    <h3 className={`font-display opsz-24 group-hover:text-accent leading-tight transition-colors ${i === 0 ? "text-2xl sm:text-3xl" : "text-lg sm:text-xl"}`}>{pick(c.nameFr, c.nameAr)}</h3>
                    <span className="text-brume num text-small">{t("listing.count", { count: c.count })}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
