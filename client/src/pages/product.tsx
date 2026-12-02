import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import type { Route } from "./+types/product";
import { followMoves, store } from "~/services/store";
import { localeFromPath } from "~/lib/i18n";
import { translator } from "~/lib/i18n/translate";
import { localizePath } from "~/lib/paths";
import { absUrl, breadcrumbJsonLd, buildMeta, jsonLd, pageTitle } from "~/lib/seo";
import { formatSize } from "~/lib/format";
import { imageUrl } from "~/lib/image";
import { useLocale } from "~/lib/use-locale";
import { useAddToCart } from "~/features/cart/fly";
import { Icon } from "~/components/store/icons";
import { AddToCart, defaultVariant } from "~/components/product/add-to-cart";
import { StageImage } from "~/components/product/stage-image";
import { ProductCard } from "~/components/product/product-card";
import type { Card, Product, Wilaya } from "~/types/store";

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
    desc.slice(0, 155) ||
    (locale === "ar" ? `${p.brand.name} ${name} ${conc} ${size}. الدفع عند الاستلام، التوصيل إلى 69 ولاية.` : `${p.brand.name} ${name} ${conc} ${size}. Paiement à la livraison, livraison dans les 69 wilayas.`);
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
    brand: { "@type": "Brand", name: p.brand.name },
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
  const { t, pick, path, price, size } = useLocale();
  const addToCart = useAddToCart();
  const name = pick(p.nameFr, p.nameAr);
  const description = pick(p.descriptionFr ?? "", p.descriptionAr);
  const [selected, setSelected] = useState(() => defaultVariant(p)?.id ?? "");
  const buyRef = useRef<HTMLDivElement>(null);
  const [buyVisible, setBuyVisible] = useState(true);
  const v = p.variants.find((x) => x.id === selected) ?? p.variants[0];

  useEffect(() => {
    const el = buyRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setBuyVisible(Boolean(e?.isIntersecting)), { rootMargin: "0px 0px -10% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const quickAdd = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!v || v.available <= 0) return;
    const label = `${v.concentration ? `${t(`concentration.${v.concentration}`)} ` : ""}${size(v.size, v.sizeUnit)}`;
    void addToCart(e.currentTarget, v.id, 1, { slug: p.slug, nameFr: p.nameFr, nameAr: p.nameAr, brand: p.brand.name, label, image: p.images[0]?.url ?? null, priceDa: v.priceDa });
  };
  const hasNotes = p.notes.TOP.length + p.notes.HEART.length + p.notes.BASE.length > 0;

  return (
    <div className="mx-auto max-w-330 px-4 pt-6 pb-16 sm:px-8 lg:pt-10">
      <nav aria-label={t("listing.breadcrumbs")} className="text-fumee mb-6 text-[0.8125rem]">
        <ol className="flex flex-wrap gap-2">
          <li><Link to={path("/")} className="text-fumee hover:text-ivoire no-underline">{t("nav.home")}</Link></li>
          <li aria-hidden>/</li>
          <li><Link to={path(`/rayon/${p.category.slug}`)} className="text-fumee hover:text-ivoire no-underline">{pick(p.category.nameFr, p.category.nameAr)}</Link></li>
          <li aria-hidden>/</li>
          <li aria-current="page" className="text-ivoire">{name}</li>
        </ol>
      </nav>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-14">
        <Gallery product={p} name={name} />

        <div className="grid content-start gap-6">
          <header className="grid gap-2">
            <h1 dir="auto" className="font-display opsz-60 text-[clamp(2.4rem,5vw,3.75rem)] leading-[1.02] rtl:text-right">{name}</h1>
            <p className="text-fumee text-sm">
              <Link to={path(`/marques/${p.brand.slug}`)} className="text-ivoire font-semibold no-underline hover:underline">{p.brand.name}</Link> · {t(`gender.${p.gender}`)} · {pick(p.category.nameFr, p.category.nameAr)}
              {v?.concentration && <> · {t(`concentration.${v.concentration}`)}</>}
            </p>
            {(p.isNew || p.isBestSeller) && (
              <p className="flex gap-2">
                {p.isNew && <span className="border-ligne text-fumee rounded-xs border px-2 py-0.5 text-xs">{t("card.new")}</span>}
                {p.isBestSeller && <span className="border-ligne text-fumee rounded-xs border px-2 py-0.5 text-xs">{t("card.best")}</span>}
              </p>
            )}
          </header>

          <div ref={buyRef}>
            <AddToCart product={p} onSelect={setSelected} />
          </div>
          <p className="text-fumee flex items-start gap-2 text-[0.8125rem]">
            <Icon name="cash" className="text-accent mt-0.5 size-4.5 shrink-0" /> {t("product.cod")}
          </p>

          {p.inspiredBy && (
            <section className="bg-charbon border-accent/40 grid gap-2 border p-5" aria-label={t("inspired.label")}>
              <span className="micro text-accent">{t("inspired.label")}</span>
              {p.inspiredBy.slug ? (
                <Link to={path(`/parfum/${p.inspiredBy.slug}`)} className="font-display opsz-24 text-xl">{p.inspiredBy.name}</Link>
              ) : (
                <p className="font-display opsz-24 text-xl">{p.inspiredBy.name}</p>
              )}
              <p className="text-fumee text-[0.8125rem]">{t("inspired.disclaimer")}</p>
            </section>
          )}

          <Indicators product={p} />
          <DeliveryEstimate />
        </div>
      </div>

      {(description || hasNotes) && (
        <div className="border-ligne mt-16 grid gap-12 border-t pt-12 lg:grid-cols-2">
          {hasNotes && <Pyramid product={p} />}
          {description && (
            <section aria-labelledby="h-desc">
              <h2 id="h-desc" className="font-display opsz-40 text-3xl">{t("product.description")}</h2>
              <p className="text-fumee mt-4 max-w-[65ch] leading-relaxed whitespace-pre-line">{description}</p>
            </section>
          )}
        </div>
      )}

      <Rail title={t("product.related")} cards={p.related} />
      <Rail title={t("product.alsoLike")} cards={p.alsoLike} />

      {/* Sticky buy bar on phones once the main buy block scrolls away */}
      {v && (
        <div className={`border-ligne bg-noir/95 fixed inset-x-0 bottom-0 z-20 border-t backdrop-blur transition-transform duration-300 lg:hidden ${buyVisible ? "translate-y-full" : "translate-y-0"}`} aria-hidden={buyVisible}>
          <div className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{name}</p>
              <p className="num text-fumee text-xs">{size(v.size, v.sizeUnit)} · {price(v.priceDa)}</p>
            </div>
            <button type="button" tabIndex={buyVisible ? -1 : 0} onClick={quickAdd} disabled={v.available <= 0} className="bg-accent text-noir disabled:bg-graphite disabled:text-fumee h-11 rounded-xs px-5 text-sm font-semibold">
              {v.available > 0 ? t("product.addToCart") : t("product.soldOut")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Gallery({ product: p, name }: { product: Product; name: string }) {
  const { t } = useLocale();
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const img = p.images[index];
  const alt = (i: number) => `${p.brand.name} ${name}${p.images.length > 1 ? ` – ${t("product.photo", { n: i + 1 })}` : ""}`;
  return (
    <div className="grid gap-3 lg:sticky lg:top-24 lg:self-start">
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        onPointerMove={(e) => {
          if (e.pointerType !== "mouse") return;
          const r = e.currentTarget.getBoundingClientRect();
          setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
        }}
        onPointerLeave={() => setZoom(null)}
        aria-label={t("product.zoom")}
        className="stage relative block aspect-4/5 cursor-zoom-in overflow-hidden"
      >
        <StageImage
          img={img}
          alt={alt(index)}
          sizes="(min-width: 1024px) 55vw, 100vw"
          priority
          flySource
          className="absolute inset-0 size-full object-contain p-[6%] transition-transform duration-300"
        />
        {zoom && img && (
          <span aria-hidden className="absolute inset-0 hidden bg-no-repeat lg:block" style={{ backgroundImage: `url(${imageUrl(img.url, 1440)})`, backgroundSize: "180%", backgroundPosition: `${zoom.x}% ${zoom.y}%` }} />
        )}
      </button>
      {p.images.length > 1 && (
        <ul className="flex gap-2 overflow-x-auto">
          {p.images.map((im, i) => (
            <li key={im.url}>
              <button type="button" onClick={() => setIndex(i)} aria-pressed={i === index} aria-label={t("product.photo", { n: i + 1 })} className="stage aria-pressed:outline-accent block size-18 overflow-hidden rounded-xs outline outline-transparent">
                <img src={imageUrl(im.url, 160)} alt="" width={72} height={72} className="size-full object-contain p-1" loading="lazy" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <dialog ref={dialog} aria-label={alt(index)} onClick={() => dialog.current?.close()} className="bg-noir m-0 h-dvh max-h-none w-full max-w-none p-0 backdrop:bg-black/80">
        {img && <img src={imageUrl(img.url, 1440)} alt={alt(index)} className="size-full cursor-zoom-out object-contain p-4" />}
      </dialog>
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
    <dl className="border-ligne grid gap-4 border-y py-5">
      {p.attributes.map((a) => {
        const scale = SCALES[a.slug];
        const value = a.values[0];
        return (
          <div key={a.slug} className="grid grid-cols-[8.5rem_1fr] items-start gap-4">
            <dt className="text-fumee text-[0.8125rem]">{pick(a.nameFr, a.nameAr)}</dt>
            <dd>
              {scale && value ? (
                <span className="grid gap-1.5">
                  <span className="text-sm">{pick(value.labelFr, value.labelAr)}</span>
                  <span className="flex gap-1" aria-hidden>
                    {scale.map((s, i) => (
                      <span key={s} className={`h-1 flex-1 rounded-full ${i <= scale.indexOf(value.slug) ? "bg-accent" : "bg-graphite"}`} />
                    ))}
                  </span>
                </span>
              ) : (
                <span className="flex flex-wrap gap-1.5">
                  {a.values.map((x) => (
                    <Link key={x.slug} to={`${path("/parfums")}?${a.slug}=${x.slug}`} className="border-ligne hover:border-fumee rounded-xs border px-2 py-0.5 text-sm no-underline">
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

function Pyramid({ product: p }: { product: Product }) {
  const { t, pick } = useLocale();
  const tiers = (["TOP", "HEART", "BASE"] as const).filter((l) => p.notes[l].length);
  return (
    <section aria-labelledby="h-pyr">
      <h2 id="h-pyr" className="font-display opsz-40 text-3xl">{t("product.pyramid")}</h2>
      <p className="text-fumee mt-2 text-sm">{t("product.pyramidHint")}</p>
      <ol className="mt-6 grid gap-2">
        {tiers.map((layer, i) => (
          <li key={layer} className="grid gap-1.5 md:grid-cols-[7.5rem_1fr] md:items-center md:gap-4">
            <span className="text-fumee text-[0.8125rem]">{t(`product.${layer}`)}</span>
            <span
              className={`border-ligne flex flex-wrap gap-x-3 gap-y-1 border px-4 py-3 md:mx-(--inset) ${layer === "BASE" ? "bg-charbon" : ""}`}
              style={{ "--inset": `${(tiers.length - 1 - i) * 8}%` } as React.CSSProperties}
            >
              {p.notes[layer].map((n) => <span key={n.slug} className="font-display opsz-24 text-lg">{pick(n.nameFr, n.nameAr)}</span>)}
            </span>
          </li>
        ))}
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
  const w = wilayas?.find((x) => String(x.code) === code);
  return (
    <section className="grid gap-3" aria-labelledby="h-deliv">
      <h2 id="h-deliv" className="text-[0.9375rem] font-semibold">{t("product.deliveryEstimate")}</h2>
      <select
        value={code}
        onFocus={load}
        onPointerDown={load}
        onChange={(e) => setCode(e.target.value)}
        aria-label={t("product.chooseWilaya")}
        className="border-ligne bg-noir h-11 rounded-xs border px-3 text-sm"
      >
        <option value="">{t("product.chooseWilaya")}</option>
        {(wilayas ?? []).map((x) => <option key={x.code} value={x.code}>{String(x.code).padStart(2, "0")} · {pick(x.nameFr, x.nameAr)}</option>)}
      </select>
      {w && (
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div className="border-ligne border p-3">
            <dt className="text-fumee text-[0.8125rem]">{t("product.home")}</dt>
            <dd className="num mt-1 font-semibold">{w.homeEnabled ? price(w.homeFeeDa) : t("product.unavailable")}</dd>
          </div>
          <div className="border-ligne border p-3">
            <dt className="text-fumee text-[0.8125rem]">{t("product.desk")}</dt>
            <dd className="num mt-1 font-semibold">{w.deskEnabled ? price(w.deskFeeDa) : t("product.unavailable")}</dd>
          </div>
          <p className="text-fumee col-span-2 text-[0.8125rem]">{t("product.days", { min: w.delayMinDays, max: w.delayMaxDays })}</p>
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
      <ul className="mt-8 grid auto-cols-[62%] grid-flow-col gap-4 overflow-x-auto pb-2 sm:auto-cols-[38%] lg:auto-cols-auto lg:grid-flow-row lg:grid-cols-4">
        {cards.slice(0, 4).map((c) => <li key={c.id}><ProductCard card={c} /></li>)}
      </ul>
    </section>
  );
}
