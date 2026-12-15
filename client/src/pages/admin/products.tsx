import { Fragment, useState } from "react";
import { Form, Link, useNavigate, useRevalidator } from "react-router";
import type { Route } from "./+types/products";
import { Trans } from "react-i18next";
import { catalog } from "~/services/admin";
import { NoArabicBadge } from "~/components/admin/no-arabic";
import { Badge, Button, EmptyState, ListPanel, Filters, RowCheck, Num, PageHeader, Select, useConfirm, useToast, cx, buttonClass, Pager, ListSearchInput, ListStatus, useListParams, useListSearch } from "~/components/admin/ui";
import { ADMIN_PAGE_SIZE } from "~/components/admin/list-page";
import { ROW, RowActions, TD_NUM, TH_NUM } from "~/components/admin/catalog-table";
import { GENDER_KEYS, PRODUCT_STATUS_KEYS, adminTitle, useAdminI18n, useLabels } from "~/components/admin/i18n";
import type { ProductRow } from "~/types/admin";
import { useCan } from "./layout";
import { imageUrl } from "~/lib/image";
import { errorMessage } from "~/components/admin/form-errors";

export const meta: Route.MetaFunction = () => adminTitle("products.title");

const FILTERS = ["q", "status", "categoryId", "brandId", "gender", "lowStock", "arabic", "sort", "page"] as const;

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const url = new URL(request.url);
  const params = Object.fromEntries(FILTERS.map((k) => [k, url.searchParams.get(k) || undefined]));
  const [list, categories, brands] = await Promise.all([catalog.products({ ...params, pageSize: ADMIN_PAGE_SIZE }), catalog.categories(), catalog.brands()]);
  return { list, categories, brands };
}

/**
 * « 1 200 DA – 3 600 DA »: each figure is its own LTR run. One run around the whole range let the
 * Arabic unit (دج) reorder the second figure and drop its digit grouping in RTL.
 */
const PriceRange = ({ p, money }: { p: ProductRow; money: (n: number) => string }) => {
  const prices = p.variants.filter((v) => v.isActive).map((v) => v.priceDa);
  if (!prices.length) return <>—</>;
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return min === max ? <Num>{money(min)}</Num> : <><Num>{money(min)}</Num> – <Num>{money(max)}</Num></>;
};

/** Each one is also its label key under `products.bulk`. */
const BULK_ACTIONS = ["activate", "draft", "archive", "flagNew", "unflagNew", "flagBestSeller", "unflagBestSeller", "flagFeatured", "unflagFeatured"] as const;

export default function Products({ loaderData }: Route.ComponentProps) {
  const { list, categories, brands } = loaderData;
  const { t, fmt, pick, langOf } = useAdminI18n();
  const labels = useLabels();
  const { params, setParams, setParam, loading } = useListParams();
  const search = useListSearch();
  const can = useCan();
  const toast = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const revalidator = useRevalidator();
  // Selection belongs to the list it was made on: a new page or filter starts empty.
  const [selection, setSelection] = useState<{ list: unknown; ids: Set<string> }>({ list, ids: new Set() });
  const selected = selection.list === list ? selection.ids : new Set<string>();
  const setSelected = (next: Set<string> | ((s: Set<string>) => Set<string>)) =>
    setSelection({ list, ids: typeof next === "function" ? next(selected) : next });
  const [action, setAction] = useState("");
  const [busy, setBusy] = useState(false);
  const writable = can("catalog:write");

  const allOnPage = list.items.length > 0 && list.items.every((p) => selected.has(p.id));
  const toggleAll = () => setSelected(allOnPage ? new Set() : new Set(list.items.map((p) => p.id)));
  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const runBulk = async () => {
    if (!action || selected.size === 0) return;
    setBusy(true);
    try {
      const { updated } = await catalog.bulk([...selected], action);
      toast("success", t("products.updated", { count: updated }));
      setAction("");
      revalidator.revalidate();
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  // Same confirm and message as « Supprimer » on the product page.
  const remove = async (p: ProductRow) => {
    if (!(await confirm({ title: t("productEdit.deleteConfirm", { name: pick(p.nameFr, p.nameAr) }), danger: true, confirmLabel: t("common.delete") }))) return;
    try {
      await catalog.deleteProduct(p.id);
      toast("success", t("productEdit.deleted"));
      revalidator.revalidate();
    } catch (err) {
      toast("error", errorMessage(err));
    }
  };

  const filtered = FILTERS.some((k) => k !== "page" && k !== "sort" && params.get(k));

  return (
    <div>
      <PageHeader
        title={t("products.title")}
        description={<span className="num">{t(filtered ? "products.countFiltered" : "products.count", { count: list.total })}</span>}
        actions={
          writable && (
            <>
              <Link to="/admin/produits/importer" className={buttonClass("secondary")}>{t("products.import")}</Link>
              <Link to="/admin/produits/nouveau" className={buttonClass("primary")}>{t("products.new")}</Link>
            </>
          )
        }
      />

      {/* Filters wrap to a new row rather than shrink: a select narrower than « Tous les statuts » hides what it shows. */}
      <Form role="search" className="mb-4 grid gap-2 sm:grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))]" onSubmit={search.onSubmit}>
        <div className="min-w-0 sm:col-span-2">
          <ListSearchInput search={search} placeholder={t("products.searchPlaceholder")} label={t("common.search")} />
        </div>
        <Filters active={["status", "categoryId", "brandId", "gender", "arabic"].filter((k) => params.get(k)).length}>
        <Select aria-label={t("products.status")} value={params.get("status") ?? ""} onChange={(e) => setParam("status", e.target.value)}>
          <option value="">{t("products.allStatuses")}</option>
          {PRODUCT_STATUS_KEYS.map((v) => <option key={v} value={v}>{labels.productStatus(v)}</option>)}
        </Select>
        <Select aria-label={t("products.category")} value={params.get("categoryId") ?? ""} onChange={(e) => setParam("categoryId", e.target.value)}>
          <option value="">{t("products.allCategories")}</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{pick(c.nameFr, c.nameAr)}</option>)}
        </Select>
        <Select aria-label={t("products.brand")} value={params.get("brandId") ?? ""} onChange={(e) => setParam("brandId", e.target.value)}>
          <option value="">{t("products.allBrands")}</option>
          {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </Select>
        <Select aria-label={t("products.gender")} value={params.get("gender") ?? ""} onChange={(e) => setParam("gender", e.target.value)}>
          <option value="">{t("products.allGenders")}</option>
          {GENDER_KEYS.map((v) => <option key={v} value={v}>{labels.gender(v)}</option>)}
        </Select>
        <Select aria-label={t("products.arabic")} value={params.get("arabic") ?? ""} onChange={(e) => setParam("arabic", e.target.value)}>
          <option value="">{t("products.arabicAll")}</option>
          <option value="missing">{t("products.arabicMissing")}</option>
        </Select>
        <Select aria-label={t("products.sort")} value={params.get("sort") ?? "updated"} onChange={(e) => setParam("sort", e.target.value)}>
          <option value="updated">{t("products.sortUpdated")}</option>
          <option value="created">{t("products.sortCreated")}</option>
          <option value="name">{t("products.sortName")}</option>
        </Select>
        </Filters>
      </Form>
      <ListStatus total={list.total} />

      {writable && selected.size > 0 && (
        <div className="bg-accent-fond border-accent/30 text-encre mb-3 flex flex-wrap items-center gap-3 rounded-xs border px-4 py-2.5 text-sm" role="region" aria-label={t("products.bulkRegion")}>
          <span className="num font-semibold">{t("products.selected", { count: selected.size })}</span>
          <Select size="sm" className="w-auto" value={action} onChange={(e) => setAction(e.target.value)} aria-label={t("products.action")}>
            <option value="">{t("products.chooseAction")}</option>
            {BULK_ACTIONS.map((a) => <option key={a} value={a}>{t(`products.bulk.${a}`)}</option>)}
          </Select>
          <Button size="sm" variant="secondary" onClick={runBulk} busy={busy} disabled={!action}>{t("common.apply")}</Button>
          <button type="button" className="text-encre-2 hover:text-encre ms-auto min-h-8 text-xs underline" onClick={() => setSelected(new Set())}>{t("products.clearSelection")}</button>
        </div>
      )}

      <ListPanel loading={loading}>
        {list.items.length === 0 ? (
          <EmptyState
            title={t(filtered ? "products.emptyFiltered" : "products.empty")}
            body={t(filtered ? "products.emptyFilteredBody" : "products.emptyBody")}
            action={filtered ? <Button onClick={() => setParams(new URLSearchParams())}>{t("products.clearFilters")}</Button> : writable && (
              <p className="text-sm">
                <Trans
                  t={t}
                  i18nKey="products.emptyActions"
                  components={{
                    create: <Link to="/admin/produits/nouveau" className="text-accent font-semibold" />,
                    import: <Link to="/admin/produits/importer" className="text-accent font-semibold" />,
                  }}
                />
              </p>
            )}
          />
        ) : (
          <table className="w-full min-w-215 text-sm">
            <thead className="border-trait text-encre-2 border-b text-start text-xs">
              <tr>
                {writable && <th className="w-10 px-0.5"><RowCheck checked={allOnPage} onChange={toggleAll} label={t("products.selectAll")} /></th>}
                <th className="px-3 py-2.5 text-start font-semibold">{t("products.product")}</th>
                <th className="px-3 py-2.5 text-start font-semibold">{t("products.category")}</th>
                <th className="px-3 py-2.5 text-start font-semibold">{t("products.sizes")}</th>
                <th className={TH_NUM}>{t("products.price")}</th>
                <th className={TH_NUM}>{t("products.available")}</th>
                <th className="px-3 py-2.5 text-start font-semibold">{t("products.status")}</th>
                <th className="px-3 py-2.5"><span className="sr-only">{t("common.actions")}</span></th>
              </tr>
            </thead>
            <tbody className="divide-trait divide-y">
              {list.items.map((p) => {
                // Bottles only: a décant has no stock of its own, it sells from an opened bottle (D-082).
                const avail = p.variants.filter((v) => v.isActive && !v.decant).reduce((s, v) => s + v.available, 0);
                const low = p.variants.some((v) => v.isActive && v.available <= v.lowStockThreshold);
                return (
                  <tr key={p.id} className={cx(ROW, selected.has(p.id) && "bg-accent-fond")}>
                    {writable && <td className="px-0.5"><RowCheck checked={selected.has(p.id)} onChange={() => toggle(p.id)} label={t("products.select", { name: pick(p.nameFr, p.nameAr) })} /></td>}
                    <td className="px-3 py-2">
                      <span className="flex items-center gap-3">
                        <span className={cx("size-11 shrink-0 overflow-hidden rounded-xs", p.images[0] ? "border-trait bg-nacre border p-1" : "bg-poudre")}>
                          {p.images[0] && <img src={imageUrl(p.images[0].url, 88)} alt="" width={44} height={44} loading="lazy" decoding="async" className="size-full object-contain mix-blend-multiply" />}
                        </span>
                        <span>
                          <span className="text-encre-2 block text-micro font-semibold">{p.brand.name}</span>
                          <span lang={langOf(p.nameAr)} className="font-semibold">{pick(p.nameFr, p.nameAr)}</span>
                          <span className="ms-2 inline-flex gap-1 align-middle">
                            {p.isNew && <Badge>{t("products.badgeNew")}</Badge>}
                            {p.isBestSeller && <Badge>{t("products.badgeBest")}</Badge>}
                            {p.isFeatured && <Badge tone="info">{t("products.badgeHome")}</Badge>}
                            {p.arabicGaps.length > 0 && <NoArabicBadge detail={p.arabicGaps.map((g) => t(g === "name" ? "products.gapName" : "products.gapDescription")).join(" · ")} />}
                          </span>
                        </span>
                      </span>
                    </td>
                    <td className="text-encre-2 px-3 py-2">{pick(p.category.nameFr, p.category.nameAr)} · {labels.gender(p.gender)}</td>
                    <td className="text-encre-2 px-3 py-2">
                      {p.variants.filter((v) => v.isActive).map((v, i) => <Fragment key={v.id}>{i > 0 && " · "}<Num className="whitespace-nowrap">{fmt.size(v.size, v.sizeUnit)}</Num></Fragment>)}
                      {!p.variants.some((v) => v.isActive) && "—"}
                    </td>
                    <td className={cx(TD_NUM, "px-3 py-2")}><PriceRange p={p} money={fmt.money} /></td>
                    <td className={cx(TD_NUM, "px-3 py-2 font-semibold", low && "text-alerte")}>{avail}</td>
                    <td className="px-3 py-2"><Badge tone={p.status === "ACTIVE" ? "success" : p.status === "DRAFT" ? "warning" : "neutral"}>{labels.productStatus(p.status)}</Badge></td>
                    <td className="px-3 py-2 text-end whitespace-nowrap">
                      <RowActions readOnly={!writable} label={pick(p.nameFr, p.nameAr)} used={0} blockedMessage="" onEdit={() => navigate(`/admin/produits/${p.id}`)} onDelete={() => void remove(p)} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </ListPanel>

      <Pager page={list.page} pages={list.pages} total={list.total} pageSize={list.pageSize} onPage={(p) => setParam("page", String(p))} />
    </div>
  );
}
