import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Breadcrumbs } from "~/components/store/breadcrumbs";
import { EmptyState } from "~/components/store/empty-state";
import { frenchSpaces } from "~/lib/format";
import { Link, data, useLocation, useNavigation, useSearchParams } from "react-router";
import type { Route } from "./+types/listing";
import { apiError } from "~/services/api";
import { followMoves, store } from "~/services/store";
import { localeFromPath, type Locale } from "~/lib/i18n";
import { pluralKey, translator } from "~/lib/i18n/translate";
import { localizePath, unlocalizePath } from "~/lib/paths";
import { brandJsonLd, breadcrumbJsonLd, buildMeta, itemListJsonLd, jsonLd, pageTitle } from "~/lib/seo";
import { useLocale } from "~/lib/use-locale";
import { SEARCH_MAX, useLatestParams } from "~/lib/use-live-search";
import { useShell } from "~/app/locale-boundary";
import { Icon } from "~/components/store/icons";
import { SearchField } from "~/components/store/search-field";
import { Select } from "~/components/store/select";
import { ProductCard } from "~/components/product/product-card";
import type { Attribute, Brand, Category, Gender, Listing } from "~/types/store";

const GENDERS: Record<string, Gender> = { homme: "HOMME", femme: "FEMME", mixte: "MIXTE" };
/* Filter keys carried in the URL: q (search within the page, D-087), brand, concentration, size, priceMin, priceMax, inStock, promo,
   decant (D-085), sort, page, gender, plus one key per filterable attribute (?famille=ambre,frais). */

type Ctx =
  | { kind: "all" }
  | { kind: "decants" }
  | { kind: "gender"; gender: Gender }
  | { kind: "category"; category: Category }
  | { kind: "brand"; brand: Brand }
  | { kind: "search"; q: string };

/** `url`, not `request.url`: in-app navigations request `/recherche.data`, which would not match below. */
export async function loader({ url, params }: Route.LoaderArgs) {
  const locale = localeFromPath(url.pathname);
  const path = unlocalizePath(url.pathname);
  const query: Record<string, string | number | undefined> = { pageSize: 24 };
  for (const [k, v] of url.searchParams)
    if (v && /^[a-zA-Z0-9-]{1,40}$/.test(k) && k !== "q" && k !== "pageSize") query[k] = v.slice(0, 300);
  // Every listing searches within itself (D-087); the server folds accents and refuses more than SEARCH_MAX.
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, SEARCH_MAX).trim();
  if (q) query.q = q;

  let ctx: Ctx = { kind: "all" };
  // The keys this route sets itself (not typed in the address): never dropped when the api refuses a filter.
  const scope = ["pageSize"];
  if (params.gender !== undefined) {
    const gender = GENDERS[params.gender];
    if (!gender) throw data(null, { status: 404 });
    ctx = { kind: "gender", gender };
    query.gender = gender;
    scope.push("gender");
  } else if (path.startsWith("/rayon/") && params.slug) {
    const category = await followMoves(
      () => store.category(params.slug as string),
      (s) => `/rayon/${s}`,
      locale,
    );
    ctx = { kind: "category", category };
    query.category = category.slug;
    scope.push("category");
  } else if (path.startsWith("/marques/") && params.slug) {
    const brand = await followMoves(
      () => store.brand(params.slug as string),
      (s) => `/marques/${s}`,
      locale,
    );
    ctx = { kind: "brand", brand };
    query.brand = brand.slug;
    scope.push("brand");
  } else if (path === "/decants") {
    ctx = { kind: "decants" };
    query.decant = "1";
    scope.push("decant");
  } else if (path === "/recherche") {
    ctx = { kind: "search", q };
  }
  const listing: Listing | null = ctx.kind === "search" && !q ? null : await productsOrRefused(query, scope);
  // Any query string but the page number, `q` included: `noindex,follow`, canonical on the bare listing.
  return { ctx, q, listing, filtered: [...url.searchParams.keys()].some((k) => k !== "page") };
}

/**
 * A hand-edited query string (?sort=evil, ?page=-1) is refused by the api with a 400 naming each bad filter.
 * Ask once more without them, or with only the page's scope if none is named, instead of a 500 (security audit S6).
 */
async function productsOrRefused(query: Record<string, string | number | undefined>, scope: string[]) {
  try {
    return await store.products(query);
  } catch (err) {
    const failure = apiError(err);
    if (failure.status !== 400) throw err;
    const refused = (failure.fields ?? []).map((f) => f.path.replace(/^query\./, "")).filter((k) => k in query && !scope.includes(k));
    const keep = (k: string) => (refused.length ? !refused.includes(k) : scope.includes(k));
    return store.products(Object.fromEntries(Object.entries(query).filter(([k]) => keep(k))));
  }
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
    case "decants":
      return t("decants.title");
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
  const products = t(pluralKey("listing.count", count, locale), { count });
  const description =
    seoDesc ??
    (c.kind === "decants" ? t("decants.intro") : null) ??
    `${title}${locale === "ar" ? "" : " "}: ${products}. ${t("meta.cod")}`;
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
      image: (c.kind === "category" && c.category.imageUrl) || undefined,
    }),
    jsonLd(breadcrumbJsonLd(crumbs)),
    ...(c.kind === "brand" ? [jsonLd(brandJsonLd(c.brand, location.pathname))] : []),
    ...(d.listing?.items.length && !d.filtered && c.kind !== "search" ? [jsonLd(itemListJsonLd(title, d.listing, locale))] : []),
  ];
}

/** What the field searches in, for its placeholder and the empty state; null on the whole catalogue. */
function scopeOf(
  ctx: Ctx,
  locale: Locale,
  title: string,
  t: (k: string, o?: Record<string, unknown>) => string,
) {
  switch (ctx.kind) {
    case "brand":
    case "category":
      return title;
    case "gender":
      return t("search.scopeGender", {
        gender: t(`gender.${ctx.gender}`).toLocaleLowerCase(locale),
      });
    case "decants":
      return t("search.scopeDecants");
    default:
      return null;
  }
}

export default function ListingPage({ loaderData }: Route.ComponentProps) {
  const { ctx, q, listing } = loaderData;
  const { t, locale, pick, path } = useLocale();
  const { nav } = useShell();
  const navigation = useNavigation();
  const [, setParams] = useSearchParams();
  const [sheet, setSheet] = useState(false);
  const t2 = (k: string, o?: Record<string, unknown>) => String(t(k, o ?? {}));
  const title = titleOf(ctx, locale, t2);
  // No-break spaces inside « » and before « : », so French guillemets never end a line alone (D-073).
  const fr = (s: string) => (locale === "fr" ? frenchSpaces(s) : s);
  const description =
    ctx.kind === "category"
      ? pick(ctx.category.descriptionFr ?? "", ctx.category.descriptionAr)
      : ctx.kind === "brand"
        ? pick(ctx.brand.descriptionFr ?? "", ctx.brand.descriptionAr)
        : ctx.kind === "decants"
          ? t("decants.intro")
          : "";
  const location = useLocation();
  // Dim the grid while a filter change for this same page is loading…
  const loading =
    navigation.state === "loading" && navigation.location?.pathname === location.pathname;
  // …and show the filters in their new state right away (optimistic), not after the data arrives.
  const params = useLatestParams();

  const update = (mutate: (p: URLSearchParams) => void, replace = false) => {
    const next = new URLSearchParams(params);
    mutate(next);
    next.delete("page");
    setParams(next, { preventScrollReset: true, replace });
  };
  const toggleIn = (key: string, value: string) =>
    update((p) => {
      const set = new Set((p.get(key) ?? "").split(",").filter(Boolean));
      if (set.has(value)) set.delete(value);
      else set.add(value);
      if (set.size) p.set(key, [...set].join(","));
      else p.delete(key);
    });
  // On /recherche the text is the page itself; everywhere else it is one more filter (D-087).
  const searchPage = ctx.kind === "search";
  const isFilter = (k: string) => k !== "page" && k !== "sort" && !(searchPage && k === "q");
  const activeCount = [...params].filter(([k, v]) => v && isFilter(k)).length;
  const clearAll = () =>
    update((p) => {
      for (const k of [...p.keys()]) if (isFilter(k)) p.delete(k);
    });
  // One history entry per search: the first letters push, refining or clearing replaces it.
  const search = (next: string) =>
    update((p) => (next ? p.set("q", next) : p.delete("q")), searchPage || params.has("q"));
  const scope = scopeOf(ctx, locale, title, t2);
  // Placeholder and name of the field: the scope where it fits the 272 px column, a short phrase otherwise.
  const fieldLabel =
    ctx.kind === "gender"
      ? t("search.inGender", { gender: t(`gender.${ctx.gender}`).toLocaleLowerCase(locale) })
      : ctx.kind === "decants"
        ? t("search.inDecants")
        : scope
          ? t("search.inScope", { scope })
          : t("search.inAll");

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
      <Breadcrumbs current={ctx.kind === "search" ? t("search.title") : title} />
      <header className="mb-8 grid grid-cols-1 gap-3">
        {/* Above the title, which grows with the search: the field must not move while typing. */}
        {searchPage && (
          <SearchField
            q={q}
            onSearch={search}
            label={t("search.title")}
            placeholder={t("search.placeholder")}
            size="lg"
            submit
            className="mb-3 max-w-xl"
          />
        )}

        <h1 className="page-title wrap-anywhere">
          {fr(title)}
        </h1>
        {description && <p className="text-brume max-w-[60ch]">{fr(description)}</p>}
      </header>
      {/* Always mounted, so the first results of a search are announced too. */}
      <p role="status" aria-live="polite" className="sr-only">
        {q && `${listing?.corrected ? t("search.corrected", { q, fixed: listing.corrected }) : t("search.resultsFor", { q })} `}
        {listing && t("listing.count", { count: listing.total })}
      </p>

      {!listing ? (
        <p className="text-brume">{t("search.empty")}</p>
      ) : listing.total === 0 && activeCount === 0 ? (
        // No filter to remove: the sort and filter bar would be dead controls.
        <EmptyState title={t("listing.noMatch")} text={t("listing.noMatchHint")} />
      ) : (
        <>
          {/* The field heads the filter column (same 272 px track); count and sort stay over the grid. */}
          <div className={`border-ligne mb-6 grid items-center gap-3 border-y py-3 ${searchPage ? "" : "lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-x-10"}`}>
            {!searchPage && (
              <SearchField
                q={q}
                onSearch={search}
                label={fieldLabel}
                placeholder={fieldLabel}
              />
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="num text-brume text-sm max-sm:order-last">
                {t("listing.count", { count: listing.total })}
              </p>
              <div className="flex items-center gap-2 max-sm:w-full">
                <button
                  type="button"
                  onClick={() => setSheet(true)}
                  className="btn-ghost h-11 px-4 text-sm lg:hidden"
                >
                  <Icon name="filter" className="size-4.5" /> {t("listing.filter")}
                  {activeCount > 0 && (
                    <span className="bg-accent text-on-accent num rounded-full px-1.5 text-micro font-bold">
                      {activeCount}
                    </span>
                  )}
                </button>
                <label className="sr-only" htmlFor="sort">
                  {t("listing.sort")}
                </label>
                <Select
                  id="sort"
                  value={params.get("sort") ?? "new"}
                  onChange={(e) =>
                    update((p) =>
                      e.target.value === "new" ? p.delete("sort") : p.set("sort", e.target.value),
                    )
                  }
                  className="h-11 min-w-0 text-base max-sm:flex-1 lg:text-sm"
                >
                  <option value="new">{t("listing.sortNew")}</option>
                  <option value="popular">{t("listing.sortPopular")}</option>
                  <option value="price-asc">{t("listing.sortPriceAsc")}</option>
                  <option value="price-desc">{t("listing.sortPriceDesc")}</option>
                </Select>
              </div>
            </div>
          </div>

          <div className="grid gap-10 lg:grid-cols-[17rem_minmax(0,1fr)]">
            <aside aria-label={t("listing.filters")} className="hidden lg:block">
              <div className="sticky top-20 -mx-1 grid max-h-[calc(100svh-6rem)] content-start gap-2 overflow-y-auto overscroll-contain px-1 scrollbar-thin">
                {activeCount > 0 && (
                  <button
                    type="button"
                    onClick={clearAll}
                    className="text-link text-brume min-h-11 justify-self-start text-sm underline"
                  >
                    {t("listing.clear")}
                  </button>
                )}
                {filters}
              </div>
            </aside>

            <div aria-busy={loading || undefined} className="busy">
              {listing.items.length === 0 ? (
                <div className="border-ligne grid justify-items-start gap-3 border px-6 py-12">
                  <p className="font-display opsz-24 text-2xl wrap-anywhere">
                    {fr(q && !searchPage ? (scope ? t2("search.noneIn", { q, scope }) : t2("search.none", { q })) : t2("listing.empty"))}
                  </p>
                  {/* Only the words to blame: spelling help, not « retirez un filtre ». */}
                  <p className="text-brume">{t(q && activeCount === (searchPage ? 0 : 1) ? "listing.noMatchHint" : "listing.emptyHint")}</p>
                  <div className="mt-2 flex flex-wrap gap-3 max-sm:grid max-sm:w-full">
                    {/* A scoped search found nothing: the same words over the whole catalogue are the first way out. */}
                    {q && scope && (
                      <Link
                        to={`${path("/recherche")}?${new URLSearchParams({ q })}`}
                        className="btn-primary h-11 px-5"
                      >
                        {t("search.everywhere")}
                      </Link>
                    )}
                    {activeCount > 0 && (
                      <button
                        type="button"
                        onClick={clearAll}
                        className={`${q && scope ? "btn-ghost" : "btn-primary"} h-11 px-5`}
                      >
                        {t("listing.clear")}
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  <h2 className="sr-only">{t("listing.count", { count: listing.total })}</h2>
                  {listing.corrected && <p className="mb-6 -mt-2 wrap-anywhere">{fr(t("search.corrected", { q, fixed: listing.corrected }))}</p>}
                  <ul className="grid grid-cols-2 gap-x-3 gap-y-10 sm:gap-x-5 xl:grid-cols-3">
                    {listing.items.map((c, i) => (
                      <li key={c.id}>
                        <ProductCard card={c} priority={i === 0} />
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

type FilterProps = {
  ctx: Ctx;
  listing: Listing;
  attributes: Attribute[];
  brands: Brand[];
  params: URLSearchParams;
  toggleIn: (key: string, value: string) => void;
  update: (m: (p: URLSearchParams) => void) => void;
};

/** Groups that start open; the others unfold on demand, or when one of their filters is on. */
const OPEN_GROUPS = new Set(["gender", "famille"]);

function FilterGroup({ title, defaultOpen, children }: { title: string; defaultOpen: boolean; children: ReactNode }) {
  // Kept here: unticking the last box must not fold the group under the pointer.
  const [open, setOpen] = useState(defaultOpen);
  return (
    <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)} className="border-ligne group border-b py-1">
      <summary className="text-prune flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-semibold -outline-offset-2 lg:pointer-fine:min-h-9 [&::-webkit-details-marker]:hidden">
        {title}
        <Icon name="plus" className="text-brume size-4 group-open:hidden" />
        <Icon name="minus" className="text-brume hidden size-4 group-open:block" />
      </summary>
      {children}
    </details>
  );
}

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
      <FilterGroup key={key} title={title} defaultOpen={OPEN_GROUPS.has(key) || sel.size > 0}>
        <ul className="mb-2 grid lg:gap-0.5">
          {shown.map((o) => (
            <li key={o.value}>
              <label className="hover:text-prune text-brume has-checked:text-prune flex cursor-pointer items-center min-h-11 justify-between gap-3 py-1.5 text-sm lg:pointer-fine:min-h-0">
                <span className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={sel.has(o.value)}
                    onChange={() => toggleIn(key, o.value)}
                    className="accent-accent size-4.5 lg:size-4"
                  />
                  {o.label}
                </span>
                <span className="num text-small">{o.count}</span>
              </label>
            </li>
          ))}
        </ul>
      </FilterGroup>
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
      <PriceFilter
        key={`${params.get("priceMin")}-${params.get("priceMax")}`}
        min={f.price.min}
        max={f.price.max}
        params={params}
        update={update}
      />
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
      <div className="grid gap-1 py-3">
        {[
          { key: "inStock", label: t("listing.inStock"), count: f.inStock },
          { key: "promo", label: t("listing.promo"), count: f.promo },
          // Forced on /decants, so no box there.
          ...(ctx.kind === "decants" ? [] : [{ key: "decant", label: t("listing.decant"), count: f.decant }]),
        ].map((o) =>
          o.count > 0 || params.get(o.key) ? (
            <label
              key={o.key}
              className="text-brume hover:text-prune has-checked:text-prune flex cursor-pointer items-center min-h-11 justify-between gap-3 py-1.5 text-sm lg:pointer-fine:min-h-0"
            >
              <span className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={Boolean(params.get(o.key))}
                  onChange={(e) =>
                    update((p) => (e.target.checked ? p.set(o.key, "1") : p.delete(o.key)))
                  }
                  className="accent-accent size-4.5 lg:size-4"
                />
                {o.label}
              </span>
              <span className="num text-small">{o.count}</span>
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
  const input = "field num h-11 w-full min-w-0 [appearance:textfield] px-2 text-base outline-none lg:text-sm [&::-webkit-inner-spin-button]:appearance-none";
  return (
    <form onSubmit={apply} className="border-ligne grid gap-2 border-b py-3">
      <span className="text-prune text-sm font-semibold">{t("listing.price")}</span>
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
        <span className="text-brume">–</span>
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
          className="btn-ghost h-11 px-3 text-sm"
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
  children: ReactNode;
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
      className="bg-creme text-prune sheet sheet-rise m-0 h-dvh max-h-none w-full max-w-none p-0 safe-x backdrop:bg-prune/45 lg:hidden"
    >
      <div className="flex h-full flex-col">
        <header className="border-ligne flex items-center justify-between border-b px-4 py-3">
          <h2 className="font-display opsz-24 text-2xl">{t("listing.filters")}</h2>
          <button
            type="button"
            onClick={onClose}
            className="hover:bg-poudre -me-2.5 grid size-11 place-items-center rounded-xs"
            aria-label={t("nav.close")}
          >
            <Icon name="close" />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto px-4">{children}</div>
        <footer className="border-ligne flex gap-3 border-t px-4 pt-3 pb-safe-3">
          {onClear && (
            <button
              type="button"
              onClick={onClear}
              className="btn-ghost h-12 px-4"
            >
              {t("listing.clear")}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="btn-primary h-12 flex-1"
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
          className="btn-ghost h-11 px-4"
        >
          <Icon name="arrow" className="size-4 rotate-180 rtl:rotate-0" />
          {t("listing.prev")}
        </Link>
      ) : (
        <span />
      )}
      <span className="num text-brume">
        {t("listing.page", { page: listing.page, pages: listing.pages })}
      </span>
      {listing.page < listing.pages ? (
        <Link
          to={href(listing.page + 1)}
          className="btn-ghost h-11 px-4"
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
