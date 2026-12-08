import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import type { Route } from "./+types/home";
import { store } from "~/services/store";
import { localeFromPath, type Locale } from "~/lib/i18n";
import { buildMeta, jsonLd, storeJsonLd } from "~/lib/seo";
import { useLocale } from "~/lib/use-locale";
import { useShell } from "~/app/locale-boundary";
import { Icon, type IconName } from "~/components/store/icons";
import { BrandMarquee } from "~/components/store/brand-marquee";
import { tabBarClass, tabClass, useActiveInView } from "~/components/store/tabs";
import { ProductCard } from "~/components/product/product-card";
import { Picture } from "~/components/ui/picture";
import { pageEnter, revealOnScroll } from "~/components/motion/motion";
import type { Card, ScentFamily } from "~/types/store";

export async function loader() {
  return { home: await store.home() };
}

export function meta({ location, matches }: Route.MetaArgs) {
  const locale = localeFromPath(location.pathname);
  const shell = matches.find((m) => m?.id === "locale-fr" || m?.id === "locale-ar")?.loaderData as { settings: Parameters<typeof storeJsonLd>[0] } | undefined;
  const ld = shell ? storeJsonLd(shell.settings) : null;
  return [
    ...buildMeta({
      title: locale === "ar" ? "امير للعطور — محل عطور في المحمدية، الجزائر" : "Amir Parfume — Parfumerie à Mohammadia, Alger",
      description:
        locale === "ar"
          ? "عطور العود الشرقية والعطور العالمية والبدائل المستوحاة. الدفع عند الاستلام في 69 ولاية."
          : "Ouds orientaux, grands parfums et inspirations. Paiement à la livraison dans les 69 wilayas. Boutique à Mohammadia, Alger.",
      pathname: location.pathname,
      locale,
    }),
    // Here, not in `links`: only `meta` knows the language, and each language has its own picture.
    ...Object.values(heroImages(locale)).map((p) => ({ tagName: "link" as const, rel: "preload", as: "image", type: "image/webp", media: p.media, imageSrcSet: p.srcSet, imageSizes: p.sizes, fetchPriority: "high" })),
    ...(ld ? [jsonLd(ld)] : []),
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
      {home.brands.length > 0 && <BrandMarquee brands={home.brands} />}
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
  // CSS, not Motion: it runs on the server-rendered page before any JS arrives (D-074).
  const rise = "motion-safe:animate-[rise_900ms_var(--ease-expo)_both]";
  return (
    <section aria-labelledby="h1" className="bg-prune relative isolate h-[clamp(30rem,82svh,56rem)] overflow-hidden wide:h-[max(22rem,min(88svh,820px,56vw))]">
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
          className="absolute inset-0 -z-20 size-full object-cover object-[58%_100%] motion-safe:animate-[hero-in_1600ms_var(--ease-expo)] rtl:object-[42%_100%] wide:object-[88%_50%] wide:rtl:object-[12%_50%]"
        />
      </picture>
      <div aria-hidden className="hero-scrim absolute inset-0 -z-10" />
      <div className={`${WRAP} text-nacre flex h-full flex-col items-start justify-between gap-8 py-8 wide:justify-center`}>
        <h1
          id="h1"
          className={`font-display opsz-60 max-w-[15ch] text-[clamp(2.1rem,9.4vw,3.5rem)] leading-[1.06] rtl:leading-[1.4] wide:text-[clamp(2rem,5vw,4.75rem)] [&_em]:not-italic ${rise} [animation-delay:200ms]`}
          dangerouslySetInnerHTML={{ __html: t("home.heroTitle") }}
        />
        <div className={`${rise} [animation-delay:340ms]`}>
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
  const { settings } = useShell();
  const items: { icon: IconName; title: string; sub: string; ltr?: boolean }[] = [
    { icon: "cash", title: t("trust.cod"), sub: t("trust.codSub") },
    { icon: "truck", title: t("trust.wilayas"), sub: t("trust.wilayasSub") },
    { icon: "store", title: t("trust.shop"), sub: t("trust.shopSub") },
    { icon: "chat", title: t("trust.whatsapp"), sub: settings.store ? `0${settings.store.whatsapp.replace(/^\+213/, "").replace(/(\d{3})(\d{2})(\d{2})(\d{2})/, "$1 $2 $3 $4")}` : "", ltr: true },
  ];
  return (
    <section aria-label={t("trust.cod")} className="border-ligne border-b">
      <ul className={`${WRAP} grid grid-cols-2 lg:grid-cols-4`}>
        {items.map((it, i) => (
          <li key={it.icon} className={`border-ligne flex items-start gap-3 py-5 pe-3 ${i % 2 ? "border-s ps-3" : ""} ${i >= 2 ? "border-t lg:border-t-0" : ""} ${i === 2 ? "lg:border-s lg:ps-5" : ""} ${i > 0 ? "lg:ps-5" : ""}`}>
            <Icon name={it.icon} className="text-accent mt-0.5 size-5.5 shrink-0" />
            <div>
              <strong className="block text-[0.9375rem] font-semibold">{it.title}</strong>
              <span className="text-brume text-[0.8125rem]" dir={it.ltr ? "ltr" : undefined}>{it.sub}</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ───────────── Tabbed shop, asymmetric grid ─────────────
function Shop({ newest, best, promo }: { newest: Card[]; best: Card[]; promo: Card[] }) {
  const { t, path } = useLocale();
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
  return (
    <section aria-labelledby="h-shop" className="py-16 lg:py-28">
      <div className={WRAP}>
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <h2 id="h-shop" className="font-display opsz-40 text-[clamp(1.9rem,4.2vw,3.25rem)] leading-tight rtl:leading-[1.35]">{t("home.shopTitle")}</h2>
          <Link to={path("/parfums")} className="inline-flex min-h-11 items-center gap-2 text-sm">
            {t("home.allPerfumes")} <Icon name="arrow" className="flip-rtl size-4" />
          </Link>
        </div>
        <div ref={bar} role="tablist" aria-label={t("home.shopTitle")} className={tabBarClass}>
          {tabs.map((tab) => (
            <button
              key={tab.key}
              role="tab"
              type="button"
              aria-selected={tab.key === current.key}
              aria-controls="shop-panel"
              onClick={() => {
                setActive(tab.key);
                if (tab.key !== current.key && panel.current) pageEnter(panel.current);
              }}
              className={tabClass}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div ref={panel} id="shop-panel" role="tabpanel" className="mt-8 grid grid-cols-2 gap-x-3 gap-y-10 sm:gap-x-5 lg:grid-cols-4">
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
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (list.current) return revealOnScroll(list.current, [...list.current.querySelectorAll<HTMLElement>("[data-reveal]")]);
  }, []);
  if (!families.length) return null;
  return (
    <section aria-labelledby="h-fam" className="bg-poudre py-16 lg:py-28">
      <div className={WRAP}>
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-3">
          <h2 id="h-fam" className="font-display opsz-40 text-[clamp(1.9rem,4.2vw,3.25rem)] leading-tight rtl:leading-[1.35]">{t("home.familiesTitle")}</h2>
          <p className="text-brume max-w-[38ch]">{t("home.familiesBody")}</p>
        </div>
        {/* The 1 px gaps show the list's own ground: hairlines that never double up, in either direction. */}
        <ul ref={list} className="bg-ligne-forte/40 border-ligne-forte/40 mt-8 flex flex-wrap gap-px border-y lg:mt-12">
          {families.map((f) => (
            <li key={f.slug} className="bg-poudre min-w-0 grow basis-[calc(50%-1px)] lg:basis-[calc(25%-1px)]">
              <Link
                to={`${path("/parfums")}?famille=${f.slug}`}
                className="group before:bg-accent before:ease-expo relative isolate flex h-full min-h-40 no-underline before:absolute before:inset-0 before:-z-10 before:origin-bottom before:scale-y-0 before:transition-[scale] before:duration-320 hover:before:scale-y-100 focus-visible:-outline-offset-4 sm:min-h-48 lg:min-h-60"
              >
                <div data-reveal className="flex min-w-0 flex-1 flex-col justify-between gap-6 p-4 lg:p-6">
                  <span className="text-brume group-hover:text-on-accent flex items-center justify-between gap-2 text-[0.8125rem] transition-colors duration-160">
                    <span className="num">{t("listing.count", { count: f.count })}</span>
                    <Icon name="arrow" className="flip-rtl ease-expo size-4.5 shrink-0 transition-[translate] duration-320 group-hover:translate-x-1 rtl:group-hover:-translate-x-1" />
                  </span>
                  <div className="grid gap-1.5">
                    <h3 className="font-display opsz-24 group-hover:text-on-accent text-[clamp(1.375rem,2.5vw,2.125rem)] leading-tight transition-colors duration-160">{pick(f.labelFr, f.labelAr)}</h3>
                    {f.notes.length > 0 && (
                      <span className="text-brume group-hover:text-on-accent text-[0.8125rem] leading-snug transition-colors duration-160">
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
    <section aria-labelledby="h-cat" className="py-16 lg:py-28">
      <div className={WRAP}>
        <h2 id="h-cat" className="font-display opsz-40 text-[clamp(1.9rem,4.2vw,3.25rem)] leading-tight rtl:leading-[1.35]">{t("home.categoriesTitle")}</h2>
        <ul className="mt-8 grid auto-rows-48 grid-cols-2 gap-3 sm:auto-rows-64 sm:gap-5 lg:auto-rows-60 lg:grid-cols-4">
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
                      imgClassName="ease-expo transition-[scale] duration-640 group-hover:scale-[1.03]"
                    />
                  </span>
                  <span className={`flex justify-between gap-x-3 px-3 py-2.5 sm:flex-row sm:items-baseline sm:px-4 sm:py-3 ${i === 0 ? "items-baseline" : "flex-col"}`}>
                    <h3 className={`font-display opsz-24 group-hover:text-accent leading-tight transition-colors ${i === 0 ? "text-2xl sm:text-3xl" : "text-base sm:text-xl"}`}>{pick(c.nameFr, c.nameAr)}</h3>
                    <span className="text-brume num text-[0.8125rem]">{t("listing.count", { count: c.count })}</span>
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
