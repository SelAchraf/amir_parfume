import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, data, useLocation, useNavigation, useSearchParams } from "react-router";
import type { Route } from "./+types/listing";
import { followMoves, store } from "~/services/store";
import { localeFromPath, type Locale } from "~/lib/i18n";
import { translator } from "~/lib/i18n/translate";
import { localizePath, unlocalizePath } from "~/lib/paths";
import { breadcrumbJsonLd, buildMeta, jsonLd, pageTitle } from "~/lib/seo";
import { useLocale } from "~/lib/use-locale";
import { useShell } from "~/app/locale-boundary";
import { Icon } from "~/components/store/icons";
import { ProductCard } from "~/components/product/product-card";
import type { Attribute, Brand, Category, Gender, Listing } from "~/types/store";

const GENDERS: Record<string, Gender> = { homme: "HOMME", femme: "FEMME", mixte: "MIXTE" };
/* Filter keys carried in the URL: brand, concentration, size, priceMin, priceMax, inStock, promo, sort, page, gender,
   plus one key per filterable attribute (?famille=ambre,frais). */

type Ctx =
  | { kind: "all" }
  | { kind: "gender"; gender: Gender }
  | { kind: "category"; category: Category }
  | { kind: "brand"; brand: Brand }
  | { kind: "search"; q: string };

export async function loader({ request, params }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const locale = localeFromPath(url.pathname);
  const path = unlocalizePath(url.pathname);
  const query: Record<string, string | number | undefined> = { pageSize: 24 };
  for (const [k, v] of url.searchParams)
    if (v && /^[a-zA-Z0-9-]{1,40}$/.test(k) && k !== "q") query[k] = v.slice(0, 300);

  let ctx: Ctx = { kind: "all" };
  if (params.gender !== undefined) {
    const gender = GENDERS[params.gender];
    if (!gender) throw data(null, { status: 404 });
    ctx = { kind: "gender", gender };
    query.gender = gender;
  } else if (path.startsWith("/rayon/") && params.slug) {
    const category = await followMoves(
      () => store.category(params.slug as string),
      (s) => `/rayon/${s}`,
      locale,
    );
    ctx = { kind: "category", category };
    query.category = category.slug;
  } else if (path.startsWith("/marques/") && params.slug) {
    const brand = await followMoves(
      () => store.brand(params.slug as string),
      (s) => `/marques/${s}`,
      locale,
    );
    ctx = { kind: "brand", brand };
    query.brand = brand.slug;
  } else if (path === "/recherche") {
    const q = (url.searchParams.get("q") ?? "").trim().slice(0, 80);
    ctx = { kind: "search", q };
    if (q) query.q = q;
  }
  const listing: Listing | null =
    ctx.kind === "search" && !ctx.q ? null : await store.products(query);
  return { ctx, listing, filtered: [...url.searchParams.keys()].some((k) => k !== "page") };
}

function titleOf(ctx: Ctx, locale: Locale, t: (k: string, o?: Record<string, unknown>) => string) {
  const pick = (fr: string, ar: string | null) => (locale === "ar" && ar ? ar : fr);
  switch (ctx.kind) {
    case "gender":
      return t("listing.titleGender", { gender: t(`gender.${ctx.gender}`) });
    case "category":
      return pick(ctx.category.nameFr, ctx.category.nameAr);
    case "brand":
      return ctx.brand.name;
    case "search":
      return ctx.q ? t("search.resultsFor", { q: ctx.q }) : t("search.title");
    default:
      return t("listing.titleAll");
  }
}

export function meta({ loaderData: d, location, matches }: Route.MetaArgs) {
  if (!d) return [{ title: "404" }];
  const locale = localeFromPath(location.pathname);
  const t = translator(matches);
  const title = titleOf(d.ctx, locale, t);
  const c = d.ctx;
  const seoTitle =
    c.kind === "category"
      ? locale === "ar"
        ? c.category.seoTitleAr
        : c.category.seoTitleFr
      : c.kind === "brand"
        ? locale === "ar"
          ? c.brand.seoTitleAr
          : c.brand.seoTitleFr
        : null;
  const seoDesc =
    c.kind === "category"
      ? locale === "ar"
        ? (c.category.seoDescAr ?? c.category.descriptionAr)
        : (c.category.seoDescFr ?? c.category.descriptionFr)
      : c.kind === "brand"
        ? locale === "ar"
          ? (c.brand.seoDescAr ?? c.brand.descriptionAr)
          : (c.brand.seoDescFr ?? c.brand.descriptionFr)
        : null;
  const count = d.listing?.total ?? 0;
  const description =
    seoDesc ??
    (locale === "ar"
      ? `${title}: ${count} عطر. الدفع عند الاستلام والتوصيل إلى 69 ولاية.`
      : `${title} : ${count} parfum(s). Paiement à la livraison, livraison dans les 69 wilayas.`);
  const crumbs = [
    { name: t("nav.home"), path: localizePath("/", locale) },
    { name: title, path: location.pathname },
  ];
  return [
    ...buildMeta({
      title: seoTitle ?? pageTitle(title, locale),
      description,
      pathname: location.pathname, // canonical = the unfiltered listing
      locale,
      noindex: d.filtered || c.kind === "search",
    }),
    jsonLd(breadcrumbJsonLd(crumbs)),
  ];
}

export default function ListingPage({ loaderData }: Route.ComponentProps) {
  const { ctx, listing } = loaderData;
  const { t, locale, pick, path } = useLocale();
  const { nav } = useShell();
  const navigation = useNavigation();
  const [currentParams, setParams] = useSearchParams();
  const [sheet, setSheet] = useState(false);
  const title = titleOf(ctx, locale, (k, o) => String(t(k, o ?? {})));
  const description =
    ctx.kind === "category"
      ? pick(ctx.category.descriptionFr ?? "", ctx.category.descriptionAr)
      : ctx.kind === "brand"
        ? pick(ctx.brand.descriptionFr ?? "", ctx.brand.descriptionAr)
        : "";
  const location = useLocation();
  // Dim the grid while a filter change for this same page is loading…
  const loading =
    navigation.state === "loading" && navigation.location?.pathname === location.pathname;
  // …and show the filters in their new state right away (optimistic), not after the data arrives.
  const [pending, setPending] = useState<{ from: string; next: URLSearchParams } | null>(null);
  const params =
    pending && pending.from === currentParams.toString() ? pending.next : currentParams;

  const update = (mutate: (p: URLSearchParams) => void) => {
    const next = new URLSearchParams(params);
    mutate(next);
    next.delete("page");
    setPending({ from: currentParams.toString(), next });
    setParams(next, { preventScrollReset: true });
  };
  const toggleIn = (key: string, value: string) =>
    update((p) => {
      const set = new Set((p.get(key) ?? "").split(",").filter(Boolean));
      if (set.has(value)) set.delete(value);
      else set.add(value);
      if (set.size) p.set(key, [...set].join(","));
      else p.delete(key);
    });
  const activeCount = [...params.keys()].filter(
    (k) => k !== "page" && k !== "sort" && k !== "q",
  ).length;
  const clearAll = () =>
    update((p) => {
      for (const k of [...p.keys()]) if (k !== "q" && k !== "sort") p.delete(k);
    });

  const filters = listing && (
    <Filters
      ctx={ctx}
      listing={listing}
      attributes={nav.attributes}
      brands={nav.brands}
      params={params}
      toggleIn={toggleIn}
      update={update}
    />
  );

  return (
    <div className="mx-auto max-w-330 px-4 pt-8 pb-16 sm:px-8 lg:pt-12">
      <nav aria-label={t("listing.breadcrumbs")} className="text-fumee mb-5 text-[0.8125rem]">
        <ol className="flex flex-wrap gap-2">
          <li>
            <Link to={path("/")} className="text-fumee hover:text-ivoire no-underline">
              {t("nav.home")}
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li aria-current="page" className="text-ivoire">
            {title}
          </li>
        </ol>
      </nav>
      <header className="mb-8 grid gap-3">
        <h1 className="font-display opsz-60 text-[clamp(2.4rem,6vw,4.25rem)] leading-[1.02]">
          {title}
        </h1>
        {description && <p className="text-fumee max-w-[60ch]">{description}</p>}
        {ctx.kind === "search" && <SearchBox initial={ctx.q} />}
      </header>

      {!listing ? (
        <p className="text-fumee">{t("search.empty")}</p>
      ) : (
        <>
          <div className="border-ligne mb-6 flex flex-wrap items-center justify-between gap-3 border-y py-3">
            <p className="num text-fumee text-sm" aria-live="polite">
              {t("listing.count", { count: listing.total })}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSheet(true)}
                className="border-ligne hover:border-fumee inline-flex h-10 items-center gap-2 rounded-xs border px-3 text-sm lg:hidden"
              >
                <Icon name="filter" className="size-4.5" /> {t("listing.filter")}
                {activeCount > 0 && (
                  <span className="bg-accent text-noir num rounded-full px-1.5 text-micro font-bold">
                    {activeCount}
                  </span>
                )}
              </button>
              <label className="sr-only" htmlFor="sort">
                {t("listing.sort")}
              </label>
              <select
                id="sort"
                value={params.get("sort") ?? "new"}
                onChange={(e) =>
                  update((p) =>
                    e.target.value === "new" ? p.delete("sort") : p.set("sort", e.target.value),
                  )
                }
                className="border-ligne bg-noir text-ivoire h-10 rounded-xs border px-3 text-sm"
              >
                <option value="new">{t("listing.sortNew")}</option>
                <option value="popular">{t("listing.sortPopular")}</option>
                <option value="price-asc">{t("listing.sortPriceAsc")}</option>
                <option value="price-desc">{t("listing.sortPriceDesc")}</option>
              </select>
            </div>
          </div>

          <div className="grid gap-10 lg:grid-cols-[250px_minmax(0,1fr)]">
            <aside aria-label={t("listing.filters")} className="hidden lg:block">
              <div className="sticky top-24 grid gap-2">
                {activeCount > 0 && (
                  <button
                    type="button"
                    onClick={clearAll}
                    className="text-fumee hover:text-ivoire justify-self-start text-sm underline"
                  >
                    {t("listing.clear")}
                  </button>
                )}
                {filters}
              </div>
            </aside>

            <div className={`transition-opacity ${loading ? "opacity-50" : ""}`}>
              {listing.items.length === 0 ? (
                <div className="border-ligne grid justify-items-start gap-3 border px-6 py-12">
                  <p className="font-display opsz-24 text-2xl">{t("listing.empty")}</p>
                  <p className="text-fumee">{t("listing.emptyHint")}</p>
                  {activeCount > 0 && (
                    <button
                      type="button"
                      onClick={clearAll}
                      className="bg-accent text-noir mt-2 h-11 rounded-xs px-5 text-sm font-semibold"
                    >
                      {t("listing.clear")}
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <h2 className="sr-only">{t("listing.count", { count: listing.total })}</h2>
                  <ul className="grid grid-cols-2 gap-x-3 gap-y-10 sm:gap-x-5 xl:grid-cols-3">
                    {listing.items.map((c, i) => (
                      <li key={c.id}>
                        <ProductCard card={c} priority={i < 2} />
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {listing.pages > 1 && <Pagination listing={listing} params={params} />}
            </div>
          </div>

          <FilterSheet
            open={sheet}
            onClose={() => setSheet(false)}
            count={listing.total}
            onClear={activeCount ? clearAll : undefined}
          >
            {filters}
          </FilterSheet>
        </>
      )}
    </div>
  );
}

function SearchBox({ initial }: { initial: string }) {
  const { t } = useLocale();
  const [, setParams] = useSearchParams();
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const q = String(new FormData(e.currentTarget).get("q") ?? "").trim();
    setParams(q ? { q } : {});
  };
  return (
    <form role="search" onSubmit={submit} className="mt-2 flex max-w-xl gap-2">
      <input
        type="search"
        name="q"
        defaultValue={initial}
        placeholder={t("search.placeholder")}
        aria-label={t("nav.search")}
        className="border-ligne bg-charbon placeholder:text-fumee focus:border-fumee h-12 flex-1 rounded-xs border px-3 outline-none"
      />
      <button
        type="submit"
        className="bg-accent text-noir hover:bg-accent-vif h-12 rounded-xs px-5 text-sm font-semibold"
      >
        {t("search.submit")}
      </button>
    </form>
  );
}

type FilterProps = {
  ctx: Ctx;
  listing: Listing;
  attributes: Attribute[];
  brands: Brand[];
  params: URLSearchParams;
  toggleIn: (key: string, value: string) => void;
  update: (m: (p: URLSearchParams) => void) => void;
};

function Filters({ ctx, listing, attributes, brands, params, toggleIn, update }: FilterProps) {
  const { t, pick, size } = useLocale();
  const f = listing.facets;
  const selected = (key: string) => new Set((params.get(key) ?? "").split(",").filter(Boolean));
  const group = (
    key: string,
    title: string,
    options: { value: string; label: string; count: number }[],
  ) => {
    const sel = selected(key);
    const shown = options.filter((o) => o.count > 0 || sel.has(o.value));
    if (!shown.length) return null;
    return (
      <details key={key} open className="border-ligne group border-b py-3">
        <summary className="micro text-ivoire flex cursor-pointer list-none items-center justify-between py-1">
          {title}
          <Icon
            name="plus"
            className="text-fumee size-3.5 transition-transform group-open:rotate-45"
          />
        </summary>
        <ul className="mt-2 grid gap-0.5">
          {shown.map((o) => (
            <li key={o.value}>
              <label className="hover:text-ivoire text-fumee has-checked:text-ivoire flex cursor-pointer items-center justify-between gap-3 py-1.5 text-sm">
                <span className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={sel.has(o.value)}
                    onChange={() => toggleIn(key, o.value)}
                    className="accent-accent size-4"
                  />
                  {o.label}
                </span>
                <span className="num text-xs">{o.count}</span>
              </label>
            </li>
          ))}
        </ul>
      </details>
    );
  };
  const sizeOptions = Object.entries(f.size)
    .map(([k, count]) => {
      const m = /^([\d.]+)(ml|g)$/.exec(k);
      return {
        value: k,
        count,
        n: m ? Number(m[1]) : 0,
        label: m ? size(Number(m[1]), m[2] === "g" ? "G" : "ML") : k,
      };
    })
    .sort((a, b) => a.n - b.n);

  return (
    <div>
      {ctx.kind !== "gender" &&
        group(
          "gender",
          t("listing.gender"),
          (["HOMME", "FEMME", "MIXTE"] as const).map((g) => ({
            value: g,
            label: t(`gender.${g}`),
            count: f.gender[g] ?? 0,
          })),
        )}
      {ctx.kind !== "brand" &&
        group(
          "brand",
          t("listing.brand"),
          brands.map((b) => ({ value: b.slug, label: b.name, count: f.brand[b.slug] ?? 0 })),
        )}
      {attributes
        .filter((a) => a.isFilterable)
        .map((a) =>
          group(
            a.slug,
            pick(a.nameFr, a.nameAr),
            a.values.map((v) => ({
              value: v.slug,
              label: pick(v.labelFr, v.labelAr),
              count: f.attrs[a.slug]?.[v.slug] ?? 0,
            })),
          ),
        )}
      {group(
        "concentration",
        t("listing.concentration"),
        ["EXTRAIT", "PARFUM", "EDP", "EDT", "EDC", "HUILE", "BRUME", "NONE"].map((c) => ({
          value: c,
          label: t(`concentration.${c}`),
          count: f.concentration[c] ?? 0,
        })),
      )}
      {group("size", t("listing.size"), sizeOptions)}
      <PriceFilter
        key={`${params.get("priceMin")}-${params.get("priceMax")}`}
        min={f.price.min}
        max={f.price.max}
        params={params}
        update={update}
      />
      <div className="grid gap-1 py-3">
        {[
          { key: "inStock", label: t("listing.inStock"), count: f.inStock },
          { key: "promo", label: t("listing.promo"), count: f.promo },
        ].map((o) =>
          o.count > 0 || params.get(o.key) ? (
            <label
              key={o.key}
              className="text-fumee hover:text-ivoire has-checked:text-ivoire flex cursor-pointer items-center justify-between gap-3 py-1.5 text-sm"
            >
              <span className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={Boolean(params.get(o.key))}
                  onChange={(e) =>
                    update((p) => (e.target.checked ? p.set(o.key, "1") : p.delete(o.key)))
                  }
                  className="accent-accent size-4"
                />
                {o.label}
              </span>
              <span className="num text-xs">{o.count}</span>
            </label>
          ) : null,
        )}
      </div>
    </div>
  );
}

function PriceFilter({
  min,
  max,
  params,
  update,
}: {
  min: number;
  max: number;
  params: URLSearchParams;
  update: FilterProps["update"];
}) {
  const { t } = useLocale();
  const [lo, setLo] = useState(params.get("priceMin") ?? "");
  const [hi, setHi] = useState(params.get("priceMax") ?? "");
  if (max <= 0) return null;
  const apply = (e: FormEvent) => {
    e.preventDefault();
    update((p) => {
      if (lo) p.set("priceMin", lo);
      else p.delete("priceMin");
      if (hi) p.set("priceMax", hi);
      else p.delete("priceMax");
    });
  };
  const input = "border-ligne bg-charbon num h-10 w-full rounded-xs border px-2 text-sm";
  return (
    <form onSubmit={apply} className="border-ligne grid gap-2 border-b py-3">
      <span className="micro text-ivoire">{t("listing.price")}</span>
      <div className="flex items-center gap-2">
        <input
          type="number"
          inputMode="numeric"
          min={0}
          step={100}
          placeholder={String(min)}
          aria-label={t("listing.priceMin")}
          value={lo}
          onChange={(e) => setLo(e.target.value)}
          className={input}
        />
        <span className="text-fumee">–</span>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          step={100}
          placeholder={String(max)}
          aria-label={t("listing.priceMax")}
          value={hi}
          onChange={(e) => setHi(e.target.value)}
          className={input}
        />
        <button
          type="submit"
          className="border-ligne hover:border-fumee h-10 rounded-xs border px-3 text-sm"
        >
          {t("listing.apply")}
        </button>
      </div>
    </form>
  );
}

function FilterSheet({
  open,
  onClose,
  count,
  onClear,
  children,
}: {
  open: boolean;
  onClose: () => void;
  count: number;
  onClear?: () => void;
  children: React.ReactNode;
}) {
  const { t } = useLocale();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-label={t("listing.filters")}
      className="bg-noir text-ivoire m-0 h-dvh max-h-none w-full max-w-none p-0 backdrop:bg-black/60 lg:hidden"
    >
      <div className="flex h-full flex-col">
        <header className="border-ligne flex items-center justify-between border-b px-4 py-3">
          <h2 className="font-display opsz-24 text-2xl">{t("listing.filters")}</h2>
          <button
            type="button"
            onClick={onClose}
            className="grid size-10 place-items-center"
            aria-label={t("nav.close")}
          >
            <Icon name="close" />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto px-4">{children}</div>
        <footer className="border-ligne flex gap-3 border-t px-4 py-3">
          {onClear && (
            <button
              type="button"
              onClick={onClear}
              className="border-ligne h-12 rounded-xs border px-4 text-sm"
            >
              {t("listing.clear")}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="bg-accent text-noir h-12 flex-1 rounded-xs text-sm font-semibold"
          >
            {t("listing.showResults", { count })}
          </button>
        </footer>
      </div>
    </dialog>
  );
}

function Pagination({ listing, params }: { listing: Listing; params: URLSearchParams }) {
  const { t } = useLocale();
  const href = (page: number) => {
    const p = new URLSearchParams(params);
    if (page <= 1) p.delete("page");
    else p.set("page", String(page));
    const s = p.toString();
    return s ? `?${s}` : ".";
  };
  return (
    <nav
      aria-label={t("listing.page", { page: listing.page, pages: listing.pages })}
      className="mt-12 flex items-center justify-between gap-4 text-sm"
    >
      {listing.page > 1 ? (
        <Link
          to={href(listing.page - 1)}
          className="border-ligne hover:border-fumee inline-flex h-11 items-center gap-2 rounded-xs border px-4 no-underline"
        >
          <Icon name="arrow" className="size-4 rotate-180 rtl:rotate-0" />
          {t("listing.prev")}
        </Link>
      ) : (
        <span />
      )}
      <span className="num text-fumee">
        {t("listing.page", { page: listing.page, pages: listing.pages })}
      </span>
      {listing.page < listing.pages ? (
        <Link
          to={href(listing.page + 1)}
          className="border-ligne hover:border-fumee inline-flex h-11 items-center gap-2 rounded-xs border px-4 no-underline"
        >
          {t("listing.next")}
          <Icon name="arrow" className="flip-rtl size-4" />
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
