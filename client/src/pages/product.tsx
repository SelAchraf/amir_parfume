import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import type { Route } from "./+types/product";
import { followMoves, store } from "~/services/store";
import { localeFromPath } from "~/lib/i18n";
import { translator } from "~/lib/i18n/translate";
import { localizePath } from "~/lib/paths";
import { absUrl, breadcrumbJsonLd, buildMeta, jsonLd, pageTitle } from "~/lib/seo";
import { formatSize } from "~/lib/format";
import { useLocale } from "~/lib/use-locale";
import { useAddToCart } from "~/features/cart/fly";
import { Select } from "~/components/store/select";
import { AddToCart, defaultVariant } from "~/components/product/add-to-cart";
import { Gallery } from "~/components/product/gallery";
import { Breadcrumbs } from "~/components/store/breadcrumbs";
import { frenchSpaces } from "~/lib/format";
import { Picture } from "~/components/ui/picture";
import { ProductCard } from "~/components/product/product-card";
import type { Card, Product, Wilaya } from "~/types/store";
import { storage } from "~/features/storage";
import { WILAYA_KEY } from "~/lib/wilaya-memory";
import { Contain } from "~/app/failure";

export async function loader({ params, request }: Route.LoaderArgs) {
  const locale = localeFromPath(new URL(request.url).pathname);
  const product = await followMoves(() => store.product(params.slug), (s) => `/parfum/${s}`, locale);
  return { product };
}

export function meta({ loaderData: d, location, matches }: Route.MetaArgs) {
  const locale = localeFromPath(location.pathname);
  const t = translator(matches);
  if (!d) return [{ title: pageTitle(t("notFound.title"), locale) }, { name: "robots", content: "noindex" }];
  const p = d.product;
  const name = locale === "ar" && p.nameAr ? p.nameAr : p.nameFr;
  const main = defaultVariant(p);
  const conc = main?.concentration ? t(`concentration.${main.concentration}`) : "";
  const size = main ? formatSize(main.size, main.sizeUnit, locale) : "";
  const desc = (locale === "ar" ? p.seoDescAr ?? p.descriptionAr : p.seoDescFr ?? p.descriptionFr) ?? "";
  const description =
    desc.slice(0, 155) || `${p.brand.name} ${name} ${conc} ${size}. ${t("meta.cod")}`;
  const title = (locale === "ar" ? p.seoTitleAr : p.seoTitleFr) ?? pageTitle(`${name} ${conc} ${size} – ${p.brand.name}`.replace(/\s+/g, " "), locale);
  const url = absUrl(location.pathname);
  const prices = p.variants.map((v) => v.priceDa);
  const availability = (n: number) => (n > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock");
  const productLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: `${p.brand.name} ${name}`,
    image: p.images.map((i) => absUrl(i.url)),
    description: (locale === "ar" ? p.descriptionAr : p.descriptionFr) ?? description,
    brand: { "@type": "Brand", name: p.brand.name, ...(p.brand.logoUrl ? { logo: absUrl(p.brand.logoUrl), image: absUrl(p.brand.logoUrl) } : {}) },
    category: locale === "ar" ? p.category.nameAr : p.category.nameFr,
    offers:
      p.variants.length > 1
        ? { "@type": "AggregateOffer", priceCurrency: "DZD", lowPrice: Math.min(...prices), highPrice: Math.max(...prices), offerCount: p.variants.length, availability: availability(Math.max(...p.variants.map((v) => v.available))), url }
        : { "@type": "Offer", priceCurrency: "DZD", price: prices[0], availability: availability(main?.available ?? 0), itemCondition: "https://schema.org/NewCondition", url, seller: { "@type": "Organization", name: "Amir Parfume" } },
  };
  return [
    ...buildMeta({ title, description, pathname: location.pathname, locale, image: p.images[0]?.url }),
    { property: "og:type", content: "product" },
    jsonLd(productLd),
    jsonLd(
      breadcrumbJsonLd([
        { name: t("nav.home"), path: localizePath("/", locale) },
        { name: locale === "ar" ? p.category.nameAr : p.category.nameFr, path: localizePath(`/rayon/${p.category.slug}`, locale) },
        { name, path: location.pathname },
      ]),
    ),
  ];
}

export default function ProductPage({ loaderData }: Route.ComponentProps) {
  // Remount per product so the gallery and the selected size reset on navigation.
  return <ProductView key={loaderData.product.id} product={loaderData.product} />;
}

function ProductView({ product: p }: { product: Product }) {
  const { t, locale, pick, path, price, size } = useLocale();
  const addToCart = useAddToCart();
  const name = pick(p.nameFr, p.nameAr);
  const description = pick(p.descriptionFr ?? "", p.descriptionAr);
  const [params] = useSearchParams();
  const [selected, setSelected] = useState(() => defaultVariant(p, params.get("v"))?.id ?? "");
  const buyRef = useRef<HTMLDivElement>(null);
  const [buyVisible, setBuyVisible] = useState(true);
  const v = p.variants.find((x) => x.id === selected) ?? p.variants[0];

  useEffect(() => {
    // The button itself, whole: while any of it is off screen, the bar stands in for it.
    const el = buyRef.current?.querySelector(".btn-primary");
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setBuyVisible((e?.intersectionRatio ?? 0) >= 0.99), { threshold: [0, 0.99] });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const quickAdd = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!v || v.available <= 0) return;
    const label = `${v.concentration ? `${t(`concentration.${v.concentration}`)} ` : ""}${size(v.size, v.sizeUnit)}`;
    addToCart(e.currentTarget, v.id, 1, { slug: p.slug, nameFr: p.nameFr, nameAr: p.nameAr, brand: p.brand.name, label, image: p.images[0]?.url ?? null, priceDa: v.priceDa });
  };
  const hasNotes = p.notes.TOP.length + p.notes.HEART.length + p.notes.BASE.length > 0;

  return (
    <div className="mx-auto max-w-330 px-4 pt-6 pb-16 sm:px-8 lg:pt-10">
      <Breadcrumbs links={[{ to: `/rayon/${p.category.slug}`, label: pick(p.category.nameFr, p.category.nameAr) }]} current={name} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 md:grid-cols-2 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:gap-14">
        <Contain name="gallery" fallback={<div />}><Gallery product={p} name={name} /></Contain>

        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-6">
          <header className="grid min-w-0 gap-2">
            <h1 className="page-title" data-long={name.length > 40 || undefined}><bdi>{name}</bdi></h1>
            <p className="text-brume flex flex-wrap items-center gap-x-3 text-sm">
              <Link to={path(`/marques/${p.brand.slug}`)} className="text-prune inline-flex min-h-11 min-w-11 items-center text-link text-base font-semibold">
                {p.brand.name}
              </Link>
              <span>
                {t(`gender.${p.gender}`)}
                {v?.concentration && <> · {t(`concentration.${v.concentration}`)}</>}
              </span>
              {p.isNew && <span className="border-ligne rounded-xs border px-2 py-0.5 text-small">{t("card.new")}</span>}
              {p.isBestSeller && <span className="border-ligne rounded-xs border px-2 py-0.5 text-small">{t("card.best")}</span>}
            </p>
            {/* First screen: why a dupe shopper landed here. The box below keeps the link and the notice. */}
            {p.inspiredBy && <p className="text-sm"><span className="text-brume">{t("inspired.label")}</span> <bdi className="font-semibold">{p.inspiredBy.name}</bdi></p>}
          </header>

          <div ref={buyRef}>
            <AddToCart product={p} initial={selected} onSelect={setSelected} />
          </div>

          {description && <p className="max-w-[60ch] leading-relaxed whitespace-pre-line">{locale === "fr" ? frenchSpaces(description) : description}</p>}

          {p.inspiredBy && (
            <section className="bg-nacre border-accent/40 grid gap-2 border p-5" aria-label={t("inspired.label")}>
              <span className="text-accent text-sm font-semibold">{t("inspired.label")}</span>
              {p.inspiredBy.slug ? (
                <Link to={path(`/parfum/${p.inspiredBy.slug}`)} className="text-link font-display opsz-24 text-xl">{p.inspiredBy.name}</Link>
              ) : (
                <p className="font-display opsz-24 text-xl">{p.inspiredBy.name}</p>
              )}
              <p className="text-brume text-small">{t("inspired.disclaimer")}</p>
            </section>
          )}

          <Indicators product={p} />
          <DeliveryEstimate />
        </div>
      </div>

      {hasNotes && <Pyramid product={p} />}

      <Rail title={t("product.related")} cards={p.related} />
      <Rail title={t("product.alsoLike")} cards={p.alsoLike} />

      {/* Sticky buy bar on phones once the main buy block scrolls away */}
      {v && (
        <div data-buy-bar className={`safe-x border-ligne bg-creme/95 fixed inset-x-0 bottom-0 z-20 border-t backdrop-blur transition-transform duration-320 lg:hidden ${buyVisible ? "translate-y-full" : "translate-y-0"}`} aria-hidden={buyVisible}>
          <div className="flex items-center gap-3 px-4 pt-3 pb-safe-3 short:pt-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{name}</p>
              <p className="num text-brume text-small">{size(v.size, v.sizeUnit)} · {price(v.priceDa)}</p>
            </div>
            <button type="button" tabIndex={buyVisible ? -1 : 0} onClick={quickAdd} disabled={v.available <= 0} className="btn-primary min-h-11 px-5 py-1 text-center">
              {v.available > 0 ? t("product.addToCart") : t("product.soldOut")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const SCALES: Record<string, string[]> = {
  tenue: ["legere", "moderee", "longue", "tres-longue"],
  sillage: ["intime", "modere", "fort", "enorme"],
};

function Indicators({ product: p }: { product: Product }) {
  const { pick, path } = useLocale();
  if (!p.attributes.length) return null;
  return (
    <dl className="border-ligne @container grid gap-4 border-y py-5 pointer-coarse:gap-6">
      {p.attributes.map((a) => {
        const scale = SCALES[a.slug];
        const value = a.values[0];
        return (
          <div key={a.slug} className="narrow-1col grid grid-cols-[8.5rem_1fr] items-start gap-4">
            <dt className="text-brume text-small">{pick(a.nameFr, a.nameAr)}</dt>
            <dd>
              {scale && value ? (
                <span className="grid gap-1.5">
                  <span className="text-sm">{pick(value.labelFr, value.labelAr)}</span>
                  <span className="flex gap-1" aria-hidden>
                    {scale.map((s, i) => (
                      <span key={s} className={`h-1 flex-1 rounded-full ${i <= scale.indexOf(value.slug) ? "bg-accent" : "bg-poudre"}`} />
                    ))}
                  </span>
                </span>
              ) : (
                <span className="flex flex-wrap gap-x-4">
                  {a.values.map((x) => (
                    <Link key={x.slug} to={`${path("/parfums")}?${a.slug}=${x.slug}`} className="text-link text-sm underline pointer-coarse:-my-3 pointer-coarse:min-w-11 pointer-coarse:py-3">
                      {pick(x.labelFr, x.labelAr)}
                    </Link>
                  ))}
                </span>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

/** The pictures grow from head to base: the base is what stays on the skin longest. */
const NOTE_SIZE = { TOP: ["size-14", "56px"], HEART: ["size-16", "64px"], BASE: ["size-18", "72px"] } as const;

function Pyramid({ product: p }: { product: Product }) {
  const { t, pick } = useLocale();
  const tiers = (["TOP", "HEART", "BASE"] as const).filter((l) => p.notes[l].length);
  // Phones: three roomy columns, four only when a tier needs them.
  const cols = tiers.some((l) => p.notes[l].length > 3) ? "grid-cols-3 min-[360px]:grid-cols-4" : "grid-cols-3";
  return (
    <section aria-labelledby="h-pyr" className="border-ligne mt-16 border-t pt-12">
      <h2 id="h-pyr" className="font-display opsz-40 text-3xl">{t("product.pyramid")}</h2>
      <p className="text-brume mt-2 text-sm">{t("product.pyramidHint")}</p>
      <ol className="divide-ligne border-ligne mt-6 divide-y border-t lg:grid lg:grid-cols-3 lg:gap-x-8 lg:divide-y-0 lg:border-t-0">
        {tiers.map((layer) => {
          const [box, sizes] = NOTE_SIZE[layer];
          return (
            <li key={layer} className="grid gap-3 py-5 sm:grid-cols-[7.5rem_minmax(0,1fr)] sm:items-center sm:gap-4 lg:grid-cols-1 lg:content-start">
              <h3 className="text-brume font-sans text-sm font-medium">{t(`product.${layer}`)}</h3>
              <ul className={`grid ${cols} gap-x-1 gap-y-4 sm:flex sm:flex-wrap sm:gap-x-3`}>
                {p.notes[layer].map((n) => {
                  const name = pick(n.nameFr, n.nameAr);
                  return (
                    <li key={n.slug} className="grid grid-cols-1 content-start justify-items-center gap-2 text-center sm:w-22">
                      <Picture
                        preset="note-chip"
                        src={n.imageUrl}
                        alt=""
                        sizes={sizes}
                        className={`bg-nacre ring-ligne rounded-full ring-1 ${box}`}
                        imgClassName="mix-blend-multiply"
                        fallback={<span className="font-display opsz-24 text-xl">{name.charAt(0)}</span>}
                      />
                      <span className="max-w-full text-small leading-tight wrap-break-word hyphens-auto sm:text-sm">{name}</span>
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Wilaya picker → home / stop-desk fee and delay, loaded only when the shopper asks. */
function DeliveryEstimate() {
  const { t, pick, price } = useLocale();
  const [wilayas, setWilayas] = useState<Wilaya[] | null>(null);
  const [code, setCode] = useState("");
  const load = () => {
    if (!wilayas) store.delivery().then((r) => setWilayas(r.items)).catch(() => setWilayas([]));
  };
  // A wilaya chosen before (here or at checkout): the fee and delay show without a tap.
  useEffect(() => {
    const saved = storage.get<number | null>(WILAYA_KEY, null);
    if (!saved) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCode(String(saved));
    store.delivery().then((r) => setWilayas(r.items)).catch(() => setWilayas([]));
  }, []);
  const w = wilayas?.find((x) => String(x.code) === code);
  return (
    <section className="grid gap-3" aria-labelledby="h-deliv">
      <h2 id="h-deliv" className="font-sans text-base font-semibold">{t("product.deliveryEstimate")}</h2>
      <Select
        value={code}
        onFocus={load}
        onPointerDown={load}
        onChange={(e) => { setCode(e.target.value); if (e.target.value) storage.set(WILAYA_KEY, Number(e.target.value)); }}
        aria-label={t("product.chooseWilaya")}
        className="h-12"
      >
        <option value="">{t("product.chooseWilaya")}</option>
        {(wilayas ?? []).map((x) => <option key={x.code} value={x.code}>{String(x.code).padStart(2, "0")} · {pick(x.nameFr, x.nameAr)}</option>)}
      </Select>
      {w && (
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div className="border-ligne border p-3">
            <dt className="text-brume text-small">{t("product.home")}</dt>
            <dd className="num mt-1 font-semibold">{w.homeEnabled ? price(w.homeFeeDa) : t("product.unavailable")}</dd>
          </div>
          <div className="border-ligne border p-3">
            <dt className="text-brume text-small">{t("product.desk")}</dt>
            <dd className="num mt-1 font-semibold">{w.deskEnabled ? price(w.deskFeeDa) : t("product.unavailable")}</dd>
          </div>
          <p className="text-brume col-span-2 text-small">{t("product.days", { min: w.delayMinDays, max: w.delayMaxDays })}</p>
        </dl>
      )}
    </section>
  );
}

function Rail({ title, cards }: { title: string; cards: Card[] }) {
  if (!cards.length) return null;
  return (
    <section className="border-ligne mt-16 border-t pt-12" aria-label={title}>
      <h2 className="font-display opsz-40 text-3xl">{title}</h2>
      <ul className="mt-8 no-scrollbar -mx-4 grid snap-x auto-cols-[62%] scroll-px-4 grid-flow-col gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:scroll-px-0 sm:px-0 sm:auto-cols-[38%] lg:auto-cols-auto lg:grid-flow-row lg:grid-cols-4">
        {cards.slice(0, 4).map((c) => <li key={c.id} className="snap-start"><ProductCard card={c} /></li>)}
      </ul>
    </section>
  );
}
