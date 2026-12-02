import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import type { Route } from "./+types/home";
import { store } from "~/services/store";
import { localeFromPath } from "~/lib/i18n";
import { buildMeta, jsonLd, storeJsonLd } from "~/lib/seo";
import { useLocale } from "~/lib/use-locale";
import { whatsappLink } from "~/lib/phone";
import { useShell } from "~/app/locale-boundary";
import { Icon, type IconName } from "~/components/store/icons";
import { HoursTable } from "~/components/store/hours";
import { ProductCard } from "~/components/product/product-card";
import { StageImage } from "~/components/product/stage-image";
import { AddToCart } from "~/components/product/add-to-cart";
import type { Card } from "~/types/store";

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
    ...(ld ? [jsonLd(ld)] : []),
  ];
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { home } = loaderData;
  return (
    <>
      <Vitrine hero={home.hero} />
      <Ledger />
      <Shop newest={home.newest} best={home.best} promo={home.promo} />
      <Families families={home.families} />
      {home.inspired[0] && <Inspired card={home.inspired[0]} />}
      <Categories categories={home.categories} />
      {home.brands.length > 0 && <BrandStrip brands={home.brands.map((b) => b.name)} />}
      <Visit />
    </>
  );
}

const WRAP = "mx-auto max-w-330 px-4 sm:px-8";

// ───────────── Hero: the lit shop window ─────────────
function Vitrine({ hero }: { hero: Route.ComponentProps["loaderData"]["home"]["hero"] }) {
  const { t, pick, path } = useLocale();
  const ref = useRef<HTMLElement>(null);
  const bottle = useRef<HTMLDivElement>(null);

  // Signature moment (DESIGN.md §6): the spotlight follows the pointer, the flacon drifts on scroll.
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}%`);
    };
    const leave = () => el.style.removeProperty("--mx");
    const scroll = () => bottle.current?.style.setProperty("--py", `${(Math.min(window.scrollY, 600) * -0.12).toFixed(1)}px`);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    window.addEventListener("scroll", scroll, { passive: true });
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
      window.removeEventListener("scroll", scroll);
    };
  }, []);

  const name = hero ? pick(hero.nameFr, hero.nameAr) : "";
  const description = hero ? pick(hero.descriptionFr ?? "", hero.descriptionAr) : "";

  return (
    <section ref={ref} aria-labelledby="h1" className="border-ligne relative isolate overflow-hidden border-b">
      <div aria-hidden className="vitrine-light pointer-events-none absolute inset-0 -z-10" />
      <div className={`${WRAP} grid grid-cols-1 items-end gap-y-6 py-8 lg:min-h-[min(88svh,820px)] lg:grid-cols-12 lg:py-12`}>
        <h1
          id="h1"
          className="font-display opsz-60 relative z-10 max-w-[13ch] text-[clamp(2.6rem,11vw,3.6rem)] leading-[1.02] lg:col-start-1 lg:col-end-13 lg:row-start-1 lg:self-start lg:pt-14 lg:text-[clamp(3.4rem,6.4vw,6rem)] [&_em]:text-accent [&_em]:not-italic"
          dangerouslySetInnerHTML={{ __html: t("home.heroTitle") }}
        />
        {hero && (
          <>
            <div
              ref={bottle}
              className="relative mx-auto aspect-4/5 w-[68%] max-w-105 translate-y-(--py,0) lg:col-span-6 lg:col-start-6 lg:row-span-2 lg:row-start-1 lg:w-full lg:self-end"
            >
              <StageImage img={hero.images[0]} alt={`${hero.brand.name} ${name}`} sizes="(min-width: 1024px) 40vw, 70vw" priority flySource className="size-full object-contain drop-shadow-flacon" />
            </div>
            <div className="border-ligne bg-nacre relative z-10 grid gap-4 border p-5 sm:p-6 lg:col-span-5 lg:row-start-2 lg:max-w-105">
              <div className="flex items-baseline justify-between gap-4">
                <span className="micro text-brume">{hero.brand.name}</span>
                {hero.variants[0]?.concentration && <span className="micro text-brume">{t(`concentration.${hero.variants[0].concentration}`)}</span>}
              </div>
              <h2 className="font-display opsz-40 text-3xl">
                <Link to={path(`/parfum/${hero.slug}`)} className="no-underline hover:underline">{name}</Link>
              </h2>
              {description && <p className="text-brume line-clamp-3 text-sm">{description}</p>}
              <AddToCart product={hero} compact />
            </div>
          </>
        )}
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
  const current = tabs.find((x) => x.key === active) ?? tabs[0];
  if (!current) return null;
  const items = current.items.slice(0, 5);
  return (
    <section aria-labelledby="h-shop" className="py-16 lg:py-28">
      <div className={WRAP}>
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <h2 id="h-shop" className="font-display opsz-40 text-[clamp(1.9rem,4.2vw,3.25rem)] leading-tight">{t("home.shopTitle")}</h2>
          <Link to={path("/parfums")} className="inline-flex items-center gap-2 text-sm">
            {t("home.allPerfumes")} <Icon name="arrow" className="flip-rtl size-4" />
          </Link>
        </div>
        <div role="tablist" aria-label={t("home.shopTitle")} className="border-ligne flex gap-5 overflow-x-auto border-b sm:gap-6">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              role="tab"
              type="button"
              aria-selected={tab.key === current.key}
              aria-controls="shop-panel"
              onClick={() => setActive(tab.key)}
              className="aria-selected:border-accent aria-selected:text-prune text-brume hover:text-prune -mb-px border-b-2 border-transparent pb-3 text-sm font-medium whitespace-nowrap transition-colors sm:text-[0.9375rem]"
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div id="shop-panel" role="tabpanel" className="mt-8 grid grid-cols-2 gap-x-3 gap-y-10 sm:gap-x-5 lg:grid-cols-4">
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

// ───────────── Families index ─────────────
function Families({ families }: { families: { slug: string; labelFr: string; labelAr: string }[] }) {
  const { t, pick, path } = useLocale();
  if (!families.length) return null;
  return (
    <section aria-labelledby="h-fam" className="bg-poudre py-16 lg:py-28">
      <div className={`${WRAP} grid gap-10 lg:grid-cols-[5fr_7fr]`}>
        <div>
          <h2 id="h-fam" className="font-display opsz-40 text-[clamp(1.9rem,4.2vw,3.25rem)] leading-tight">{t("home.familiesTitle")}</h2>
          <p className="text-brume mt-4 max-w-[38ch]">{t("home.familiesBody")}</p>
        </div>
        <ul>
          {families.map((f) => (
            <li key={f.slug} className="border-ligne-forte/40 border-b first:border-t">
              <Link to={`${path("/parfums")}?famille=${f.slug}`} className="group flex items-baseline justify-between gap-4 py-3 no-underline">
                <span className="font-display opsz-24 group-hover:text-accent text-[clamp(1.8rem,3.6vw,2.75rem)] leading-tight transition-[color,translate] duration-300 group-hover:translate-x-2 rtl:group-hover:-translate-x-2">
                  {pick(f.labelFr, f.labelAr)}
                </span>
                <Icon name="arrow" className="flip-rtl text-brume group-hover:text-accent size-5 shrink-0" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ───────────── « Inspiré de » pairing ─────────────
function Inspired({ card }: { card: Card }) {
  const { t, pick, path, price } = useLocale();
  const [origName, origHouse] = (card.inspiredByName ?? "").split(/\s+[—–-]\s+/);
  return (
    <section aria-labelledby="h-insp" className="py-16 lg:py-28">
      <div className={WRAP}>
        <h2 id="h-insp" className="font-display opsz-40 text-[clamp(1.9rem,4.2vw,3.25rem)] leading-tight">{t("home.inspiredTitle")}</h2>
        <p className="text-brume mt-4 max-w-[52ch]">{t("home.inspiredBody")}</p>
        <div className="mt-10 grid items-stretch gap-6 md:grid-cols-[1fr_auto_1fr]">
          <div className="border-ligne grid content-start gap-2 border p-6 sm:p-8">
            <h3 dir="auto" className="font-display opsz-24 text-[1.75rem] rtl:text-right">{origName}</h3>
            <p className="text-brume text-sm">{t("home.original")}{origHouse ? ` · ${origHouse}` : ""}</p>
          </div>
          <div className="text-accent grid place-items-center gap-2 text-center" aria-hidden>
            <Icon name="arrow" className="flip-rtl size-7 rotate-90 md:rotate-0" />
            <span className="micro">{t("inspired.label")}</span>
          </div>
          <Link to={path(`/parfum/${card.slug}`)} className="bg-nacre border-accent/45 grid content-start gap-2 border p-6 no-underline sm:p-8">
            <h3 dir="auto" className="font-display opsz-24 text-[1.75rem] rtl:text-right">{pick(card.nameFr, card.nameAr)}</h3>
            <p className="text-sm"><span className="text-accent">{t("home.atAmir")}</span><span className="text-brume"> · {card.brand.name}</span></p>
            <span className="num mt-1 font-semibold">{price(card.priceDa)}</span>
          </Link>
        </div>
        <p className="text-brume mt-5 max-w-[70ch] text-sm">{t("inspired.disclaimer")}</p>
      </div>
    </section>
  );
}

// ───────────── Category mosaic ─────────────
// The lead tile takes 4 cells; the last tile stretches over whatever the final row of 4 leaves empty.
const FILL = ["lg:col-span-1", "lg:col-span-4", "lg:col-span-3", "lg:col-span-2"];
const lastFill = (n: number) => `${(n - 1) % 2 ? "col-span-2" : ""} ${FILL[(n + 3) % 4]}`;
function Categories({ categories }: { categories: Route.ComponentProps["loaderData"]["home"]["categories"] }) {
  const { t, pick, path } = useLocale();
  const list = categories.filter((c) => c.count > 0);
  if (!list.length) return null;
  return (
    <section aria-labelledby="h-cat" className="pb-16 lg:pb-28">
      <div className={WRAP}>
        <h2 id="h-cat" className="font-display opsz-40 text-[clamp(1.9rem,4.2vw,3.25rem)] leading-tight">{t("home.categoriesTitle")}</h2>
        <ul className="border-ligne mt-8 grid auto-rows-34 grid-cols-2 border-s border-t lg:auto-rows-45 lg:grid-cols-4">
          {list.map((c, i) => (
            <li key={c.slug} className={`border-ligne border-e border-b ${i === 0 ? "col-span-2 row-span-2" : ""} ${i > 0 && i === list.length - 1 ? lastFill(list.length) : ""}`}>
              <Link to={path(`/rayon/${c.slug}`)} className="group bg-creme relative flex h-full flex-col overflow-hidden p-4 no-underline lg:p-6">
                <span aria-hidden className="stage absolute inset-0 opacity-0 transition-opacity duration-320 group-hover:opacity-100" />
                {c.imageUrl && (
                  <img src={c.imageUrl} alt="" width={160} height={200} loading="lazy" className={`absolute inset-e-[6%] bottom-[-4%] h-[78%] w-auto object-contain transition-transform duration-640 group-hover:-translate-y-2 ${i === 0 ? "" : "opacity-80"}`} />
                )}
                <span className="relative grid gap-1">
                  <h3 className={`font-display opsz-24 ${i === 0 ? "text-[clamp(2rem,3.4vw,2.75rem)]" : "text-lg lg:text-2xl"}`}>{pick(c.nameFr, c.nameAr)}</h3>
                  <span className="text-brume text-[0.8125rem]">{t("home.products", { count: c.count })}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ───────────── Brand marquee ─────────────
function BrandStrip({ brands }: { brands: string[] }) {
  const { t } = useLocale();
  // WCAG 2.2.2: a loop longer than 5 s gets a visible pause control (hover alone misses touch and keyboard).
  const [paused, setPaused] = useState(false);
  const row = (hidden: boolean) =>
    brands.map((b) => (
      <span key={`${b}-${hidden}`} aria-hidden={hidden || undefined} className="font-display text-brume text-[clamp(1.4rem,3vw,2.1rem)] tracking-[0.08em] whitespace-nowrap uppercase [font-variation-settings:'opsz'_14]">
        {b}
      </span>
    ));
  return (
    <div aria-label={t("nav.brands")} className="border-ligne relative border-y">
      <div className="overflow-hidden mask-[linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)]">
        <div className={`flex w-max animate-[marquee_38s_linear_infinite] gap-16 py-8 hover:[animation-play-state:paused] rtl:animate-[marquee-rtl_38s_linear_infinite] ${paused ? "[animation-play-state:paused]" : ""}`}>
          {row(false)}
          {row(true)}
        </div>
      </div>
      <button
        type="button"
        onClick={() => setPaused((p) => !p)}
        aria-pressed={paused}
        aria-label={t(paused ? "home.playBrands" : "home.pauseBrands")}
        className="bg-creme/90 text-brume hover:text-prune border-ligne-forte absolute inset-e-4 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-xs border transition-colors motion-reduce:hidden sm:inset-e-8"
      >
        <Icon name={paused ? "play" : "pause"} className="size-4" />
      </button>
    </div>
  );
}

// ───────────── Visit the shop ─────────────
function Visit() {
  const { t, locale } = useLocale();
  const { settings } = useShell();
  const s = settings.store;
  if (!s) return null;
  return (
    <section aria-labelledby="h-visit" className="py-16 lg:py-28">
      <div className={`${WRAP} grid gap-12 lg:grid-cols-[6fr_5fr]`}>
        <div>
          <h2 id="h-visit" className="font-display opsz-40 text-[clamp(1.9rem,4.2vw,3.25rem)] leading-tight">{t("home.visitTitle")}</h2>
          <p className="text-brume mt-4 max-w-[46ch]">{t("home.visitBody")}</p>
          <p className="mt-5 flex items-start gap-3">
            <Icon name="pin" className="text-accent mt-1 size-5 shrink-0" />
            <span>
              {locale === "ar" ? s.nameAr : s.name}
              <br />
              <span className="text-brume">{locale === "ar" ? s.addressAr : s.addressFr}</span>
            </span>
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href={whatsappLink(s.whatsapp)} className="btn-primary h-12 px-6">
              <Icon name="chat" className="size-4.5" /> {t("home.writeWhatsapp")}
            </a>
            <a href={s.mapsUrl} className="btn-ghost h-12 px-6">{t("home.directions")}</a>
          </div>
        </div>
        {settings.hours && <HoursTable hours={settings.hours} />}
      </div>
    </section>
  );
}
