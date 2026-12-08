import { useEffect, useState, type FormEvent } from "react";
import { Link, useBlocker, useLocation, useNavigate, useSearchParams, type ShouldRevalidateFunctionArgs } from "react-router";
import { Trans } from "react-i18next";
import type { Route } from "./+types/product-edit";
import { catalog, toApiError, type ApiError } from "~/services/admin";
import type { Attribute, Note, NoteLayer, ProductDetail, ProductImage, ProductInput, VariantInput } from "~/types/admin";
import { discountPercent } from "~/lib/format";
import { Badge, Button, buttonClass, Check, Counter, ErrorNote, Field, Input, Num, PageHeader, Panel, Select, Textarea, cx, sectionPanelProps, SectionTabs, useConfirm, useLeaveGuard, useToast, type SectionTab } from "~/components/admin/ui";
import { CONCENTRATION_KEYS, GENDER_KEYS, LAYER_KEYS, PRODUCT_STATUS_KEYS, useAdminI18n, useLabels } from "~/components/admin/i18n";
import { BarcodeInput } from "~/components/admin/barcode-input";
import { ImageManager } from "~/components/admin/image-manager";
import { useCan } from "./layout";
import { useDirty } from "~/components/admin/use-dirty";
import { AdminIcon } from "~/components/admin/icons";

export async function clientLoader({ params }: Route.ClientLoaderArgs) {
  const [categories, brands, attributes, notes, product] = await Promise.all([
    catalog.categories(),
    catalog.brands(),
    catalog.attributes(),
    catalog.notes(),
    params.id ? catalog.product(params.id) : Promise.resolve(null),
  ]);
  return { categories, brands, attributes, notes, product };
}

/** The editor's sections, in the bar's order, with their `?section=` value (D-057 brief, Phase 6). */
const SECTIONS = ["informations", "contenances", "pyramide", "attributs", "photos"] as const;
type Section = (typeof SECTIONS)[number];
const isSection = (v: string | null): v is Section => SECTIONS.includes(v as Section);

/** Which section a server error belongs to: from the field path when there is one, else from the message. */
function sectionOfError(path: string | null, message: string): Section | null {
  const p = (path ?? "").replace(/^body\./, "");
  if (/^variants/.test(p) || (!p && /code-barres|SKU|Contenance/i.test(message))) return "contenances";
  if (/^notes/.test(p) || (!p && /Note inconnue/i.test(message))) return "pyramide";
  if (/^attributeValueIds/.test(p) || (!p && /attribut|Une seule valeur/i.test(message))) return "attributs";
  if (/^(nameFr|nameAr|brandId|categoryId|gender|inspired|description)/.test(p) || (!p && /Catégorie|Marque|inspirer|Inspiré de|Produit d’origine/i.test(message))) return "informations";
  return null; // slug, status, SEO: the side column, always in view
}

/** Switching sections only changes `?section=`: no need to reload the product and the catalogue lists. */
export function shouldRevalidate({ currentUrl, nextUrl, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  if (currentUrl.pathname === nextUrl.pathname && currentUrl.search !== nextUrl.search) {
    const strip = (u: URL) => {
      const q = new URLSearchParams(u.search);
      q.delete("section");
      return q.toString();
    };
    if (strip(currentUrl) === strip(nextUrl)) return false;
  }
  return defaultShouldRevalidate;
}

const emptyVariant = (): VariantInput => ({
  concentration: "EDP", size: 100, sizeUnit: "ML", priceDa: 0, compareAtDa: null, stock: 0, lowStockThreshold: 2, isActive: true, barcodes: [],
});

function toInput(p: ProductDetail | null, firstCategory = "", firstBrand = ""): ProductInput {
  if (!p) {
    return {
      nameFr: "", nameAr: null, gender: "MIXTE", status: "DRAFT", categoryId: firstCategory, brandId: firstBrand,
      descriptionFr: null, descriptionAr: null, inspiredByName: null, inspiredByProductId: null,
      isNew: true, isBestSeller: false, isFeatured: false, seoTitleFr: null, seoTitleAr: null, seoDescFr: null, seoDescAr: null,
      variants: [emptyVariant()], notes: { TOP: [], HEART: [], BASE: [] }, attributeValueIds: [],
    };
  }
  const notes: Record<NoteLayer, string[]> = { TOP: [], HEART: [], BASE: [] };
  for (const n of p.notes) notes[n.layer].push(n.note.id);
  return {
    slug: p.slug, nameFr: p.nameFr, nameAr: p.nameAr, gender: p.gender, status: p.status, categoryId: p.categoryId, brandId: p.brandId,
    descriptionFr: p.descriptionFr, descriptionAr: p.descriptionAr, inspiredByName: p.inspiredByName, inspiredByProductId: p.inspiredByProductId,
    isNew: p.isNew, isBestSeller: p.isBestSeller, isFeatured: p.isFeatured,
    seoTitleFr: p.seoTitleFr, seoTitleAr: p.seoTitleAr, seoDescFr: p.seoDescFr, seoDescAr: p.seoDescAr,
    variants: p.variants.map((v) => ({
      id: v.id, sku: v.sku, concentration: v.concentration, size: v.size, sizeUnit: v.sizeUnit, priceDa: v.priceDa, compareAtDa: v.compareAtDa,
      stock: v.stock, lowStockThreshold: v.lowStockThreshold, isActive: v.isActive, barcodes: v.barcodes.map((b) => b.code),
    })),
    notes,
    attributeValueIds: p.attributes.map((a) => a.attributeValue.id),
  };
}

const str = (v: string) => (v.trim() === "" ? null : v);
const int = (v: string) => (v === "" ? 0 : Math.max(0, Math.trunc(Number(v))));

export default function ProductEdit({ loaderData }: Route.ComponentProps) {
  // Remount per product so the form state starts from that product's data.
  return <ProductEditor key={loaderData.product?.id ?? "new"} data={loaderData} />;
}

function ProductEditor({ data }: { data: Route.ComponentProps["loaderData"] }) {
  const { categories, brands, attributes, notes, product } = data;
  const can = useCan();
  const readOnly = !can("catalog:write");
  const toast = useToast();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const { t, fmt, pick } = useAdminI18n();
  const labels = useLabels();

  const [initial] = useState(() => toInput(product, categories[0]?.id, brands[0]?.id));
  const [form, setForm] = useState<ProductInput>(initial);
  const [saved, setSaved] = useState(initial);
  const [images, setImages] = useState<ProductImage[]>(product?.images ?? []);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  const { dirty: formDirty } = useDirty(saved, form);
  // Photos added to a new product are only kept once it is saved (D-059): leaving would lose them.
  const dirty = formDirty || (!product && images.length > 0);

  // One form, one Save; the bar only chooses which part is shown (kept in the URL).
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const section: Section = isSection(params.get("section")) ? (params.get("section") as Section) : "informations";
  const goTo = (next: Section) => {
    const q = new URLSearchParams(params);
    if (next === "informations") q.delete("section");
    else q.set("section", next);
    setParams(q, { replace: true, preventScrollReset: true });
  };
  const errorsBySection = new Map<Section, number>();
  if (error) {
    const found = error.details?.length ? error.details.map((d) => sectionOfError(d.path, d.message)) : [sectionOfError(null, error.message)];
    for (const sec of found) if (sec) errorsBySection.set(sec, (errorsBySection.get(sec) ?? 0) + 1);
  }
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !busy && currentLocation.pathname !== nextLocation.pathname);
  useLeaveGuard(blocker);
  useEffect(() => {
    const onUnload = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, [dirty]);

  const set = <K extends keyof ProductInput>(k: K, v: ProductInput[K]) => setForm((f) => ({ ...f, [k]: v }));
  const setVariant = (i: number, patch: Partial<VariantInput>) =>
    setForm((f) => ({ ...f, variants: f.variants.map((v, j) => (j === i ? { ...v, ...patch } : v)) }));

  const save = async (e?: FormEvent) => {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      // First save: the photos already uploaded go with it, in their order and with their alt text.
      const pending = product ? undefined : images.map(({ id, altFr, altAr }) => ({ id, altFr, altAr }));
      const result = await catalog.saveProduct({ ...form, images: pending }, product?.id);
      const next = toInput(result);
      setForm(next);
      setSaved(next);
      toast("success", t(product ? "productEdit.saved" : "productEdit.created"));
      if (!product) {
        // Attached now: the editor opens on the saved product, which brings its photos back.
        setImages([]);
        navigate(`/admin/produits/${result.id}${location.search}`, { replace: true });
      }
    } catch (err) {
      const e = toApiError(err);
      setError(e);
      // Show the first section that has a problem.
      const first = SECTIONS.find((sec) => (e.details?.length ? e.details.some((d) => sectionOfError(d.path, d.message) === sec) : sectionOfError(null, e.message) === sec));
      if (first) goTo(first);
      window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!product || !(await confirm({ title: t("productEdit.deleteConfirm", { name: pick(product.nameFr, product.nameAr) }), danger: true, confirmLabel: t("common.delete") }))) return;
    try {
      await catalog.deleteProduct(product.id);
      setSaved(form);
      toast("success", t("productEdit.deleted"));
      navigate("/admin/produits");
    } catch (err) {
      toast("error", toApiError(err).message);
    }
  };

  const brandName = brands.find((b) => b.id === form.brandId)?.name ?? "";
  // « Inspiré de » only where the category allows it (D-061). A value left on another category (legacy data,
  // or a category just changed) stays visible with what to do, so nothing is dropped without the admin seeing it.
  const category = categories.find((c) => c.id === form.categoryId);
  const inspiredAllowed = category?.allowsInspiredBy ?? false;
  const hasInspired = Boolean(form.inspiredByName || form.inspiredByProductId);
  const clearInspired = () => setForm((f) => ({ ...f, inspiredByName: null, inspiredByProductId: null }));
  const seoTitleFallback = `${form.nameFr} – ${brandName} | Amir Parfume`;
  // « Rempli » only says that the section has its content, never a progress score.
  const tabs: SectionTab<Section>[] = [
    { id: "informations", label: t("productEdit.info"), done: !!(form.nameFr.trim() && form.nameAr?.trim() && form.descriptionFr?.trim() && form.descriptionAr?.trim()) },
    { id: "contenances", label: t("productEdit.variants"), done: form.variants.length > 0 && form.variants.every((v) => v.priceDa > 0) },
    { id: "pyramide", label: t("productEdit.pyramid"), done: LAYER_KEYS.some((l) => form.notes[l].length > 0) },
    { id: "attributs", label: t("productEdit.attributes"), done: form.attributeValueIds.length > 0 },
    { id: "photos", label: t("productEdit.photos"), done: images.length > 0 },
  ].map((x) => ({ ...x, errors: errorsBySection.get(x.id as Section) }) as SectionTab<Section>);
  const panel = (id: Section) => sectionPanelProps("product", id, section);

  return (
    <form onSubmit={save} className="pb-24" noValidate>
      <Link to="/admin/produits" className={cx(buttonClass("ghost", "sm"), "-ms-2 mb-3 gap-1 px-2")}>
        <AdminIcon name="chevron-start" className="size-4 rtl:-scale-x-100" />
        {t("productEdit.back")}
      </Link>
      <PageHeader
        title={
          product ? (
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {pick(product.nameFr, product.nameAr)}
              <span className="flex font-sans">
                <Badge tone={product.status === "ACTIVE" ? "success" : product.status === "DRAFT" ? "warning" : "neutral"}>{labels.productStatus(product.status)}</Badge>
              </span>
            </span>
          ) : (
            t("productEdit.newTitle")
          )
        }
        actions={product && !readOnly && <Button variant="danger" onClick={remove}>{t("common.delete")}</Button>}
      />

      {error && (
        <div className="mb-4">
          <ErrorNote>
            <p className="font-semibold">{error.message}</p>
            {error.details && (
              <ul className="mt-1 list-disc ps-5">
                {error.details.map((d) => <li key={d.path + d.message}>{d.message}</li>)}
              </ul>
            )}
          </ErrorNote>
        </div>
      )}
      {readOnly && <p className="bg-avis-fond text-avis mb-4 rounded-xs px-4 py-2.5 text-sm">{t("common.readOnly")}</p>}

      <fieldset disabled={readOnly} className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid min-w-0 content-start gap-5">
          <SectionTabs idBase="product" label={t("productEdit.sections")} tabs={tabs} active={section} onSelect={goTo} />
          <div {...panel("informations")}>
          <Panel title={t("productEdit.info")}>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label={t("common.nameFr")} required>{(id) => <Input id={id} dir="ltr" lang="fr" value={form.nameFr} onChange={(e) => set("nameFr", e.target.value)} />}</Field>
              <Field label={t("common.nameAr")} hint={t("productEdit.nameArHint")}>
                {(id) => <Input id={id} dir="rtl" lang="ar" value={form.nameAr ?? ""} onChange={(e) => set("nameAr", str(e.target.value))} />}
              </Field>
              <Field label={t("productEdit.brand")} required>
                {(id) => <Select id={id} value={form.brandId} onChange={(e) => set("brandId", e.target.value)}>{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select>}
              </Field>
              <Field label={t("productEdit.category")} required>
                {(id) => <Select id={id} value={form.categoryId} onChange={(e) => set("categoryId", e.target.value)}>{categories.map((c) => <option key={c.id} value={c.id}>{pick(c.nameFr, c.nameAr)}</option>)}</Select>}
              </Field>
              <Field label={t("productEdit.gender")} required>
                {(id) => <Select id={id} value={form.gender} onChange={(e) => set("gender", e.target.value as ProductInput["gender"])}>{GENDER_KEYS.map((v) => <option key={v} value={v}>{labels.gender(v)}</option>)}</Select>}
              </Field>
              {(inspiredAllowed || hasInspired) && (
                <Field
                  label={t("productEdit.inspiredBy")}
                  hint={inspiredAllowed ? t("productEdit.inspiredByHint") : undefined}
                  error={inspiredAllowed ? undefined : t("productEdit.inspiredByNotAllowed", { category: category ? pick(category.nameFr, category.nameAr) : "" })}
                >
                  {(id, describedBy) => (
                    <div className="flex gap-2">
                      <Input
                        id={id}
                        dir="ltr"
                        aria-describedby={describedBy}
                        aria-invalid={inspiredAllowed ? undefined : true}
                        value={form.inspiredByName ?? ""}
                        onChange={(e) => set("inspiredByName", str(e.target.value))}
                      />
                      {!inspiredAllowed && !readOnly && <Button className="shrink-0" onClick={clearInspired}>{t("productEdit.inspiredByClear")}</Button>}
                    </div>
                  )}
                </Field>
              )}
              <Field label={t("common.descriptionFr")} className="md:col-span-2">
                {(id) => <Textarea id={id} rows={4} dir="ltr" lang="fr" value={form.descriptionFr ?? ""} onChange={(e) => set("descriptionFr", str(e.target.value))} />}
              </Field>
              <Field label={t("common.descriptionAr")} className="md:col-span-2">
                {(id) => <Textarea id={id} rows={4} dir="rtl" lang="ar" value={form.descriptionAr ?? ""} onChange={(e) => set("descriptionAr", str(e.target.value))} />}
              </Field>
            </div>
          </Panel>
          </div>

          <div {...panel("contenances")}>
          <Panel
            title={t("productEdit.variants")}
            description={t("productEdit.variantsHint")}
            actions={!readOnly && <Button size="sm" onClick={() => set("variants", [...form.variants, { ...emptyVariant(), concentration: form.variants[0]?.concentration ?? "EDP", size: 10 }])}>{t("productEdit.addVariant")}</Button>}
          >
            {/* Variants are separated by a hairline the legend sits on, not boxed inside the panel (no card in a card). */}
            <div className="divide-trait grid divide-y">
              {form.variants.map((v, i) => {
                const pct = discountPercent(v.priceDa, v.compareAtDa);
                const isNew = !v.id;
                return (
                  <fieldset key={v.id ?? `new-${i}`} className={cx("grid gap-3 pt-2 pb-5 last:pb-0", !v.isActive && "text-encre-2")}>
                    <legend className="text-encre-2 pe-2 text-xs font-semibold">
                      {v.sku ? <Num>{v.sku}</Num> : t("productEdit.newVariant")}
                      {!v.isActive && t("productEdit.disabled")}
                    </legend>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_.8fr_.7fr_1fr_1fr]">
                      <Field label={t("productEdit.concentration")}>
                        {(id) => (
                          <Select id={id} value={v.concentration ?? ""} onChange={(e) => setVariant(i, { concentration: (e.target.value || null) as VariantInput["concentration"] })}>
                            {CONCENTRATION_KEYS.map((c) => <option key={c} value={c}>{labels.concentration(c)}</option>)}
                            <option value="">{t("productEdit.noConcentration")}</option>
                          </Select>
                        )}
                      </Field>
                      <Field label={t("productEdit.size")} required>{(id) => <Input id={id} type="number" min={0} step="0.5" inputMode="decimal" className="num" value={v.size} onChange={(e) => setVariant(i, { size: Number(e.target.value) })} />}</Field>
                      <Field label={t("productEdit.unit")} required>
                        {(id) => <Select id={id} value={v.sizeUnit} onChange={(e) => setVariant(i, { sizeUnit: e.target.value as VariantInput["sizeUnit"] })}><option value="ML">{t("enum.unit.ML")}</option><option value="G">{t("enum.unit.G")}</option></Select>}
                      </Field>
                      <Field label={t("productEdit.price")} required>{(id) => <Input id={id} type="number" min={0} step={50} inputMode="numeric" className="num" value={v.priceDa || ""} onChange={(e) => setVariant(i, { priceDa: int(e.target.value) })} />}</Field>
                      <Field label={t("productEdit.compareAt")} hint={pct ? t("productEdit.badge", { pct }) : t("productEdit.optional")}>
                        {(id) => <Input id={id} type="number" min={0} step={50} inputMode="numeric" className="num" value={v.compareAtDa ?? ""} onChange={(e) => setVariant(i, { compareAtDa: e.target.value === "" ? null : int(e.target.value) })} />}
                      </Field>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_.7fr_2fr]">
                      {isNew ? (
                        <Field label={t("productEdit.initialStock")} hint={t("productEdit.initialStockHint")}>{(id) => <Input id={id} type="number" min={0} inputMode="numeric" className="num" value={v.stock || ""} onChange={(e) => setVariant(i, { stock: int(e.target.value) })} />}</Field>
                      ) : (
                        <div className="grid content-start gap-1.5">
                          <span className="text-[13px] font-semibold">{t("productEdit.stock")}</span>
                          <span className="num flex h-10 items-center text-sm">{t("productEdit.inStock", { count: v.stock })}</span>
                        </div>
                      )}
                      <Field label={t("productEdit.lowAlert")}>{(id) => <Input id={id} type="number" min={0} inputMode="numeric" className="num" value={v.lowStockThreshold} onChange={(e) => setVariant(i, { lowStockThreshold: int(e.target.value) })} />}</Field>
                      <div className="grid content-start gap-1.5">
                        <span className="text-[13px] font-semibold">{t("productEdit.barcodes")}</span>
                        <BarcodeInput value={v.barcodes} onChange={(barcodes) => setVariant(i, { barcodes })} disabled={readOnly} label={t("productEdit.barcodesOf", { n: i + 1 })} />
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Check label={t("productEdit.onSale")} checked={v.isActive} onChange={(e) => setVariant(i, { isActive: e.target.checked })} />
                      <span className="text-encre-2 text-xs">{v.priceDa > 0 && <Num>{fmt.money(v.priceDa)}</Num>}</span>
                      {!readOnly && form.variants.length > 1 && (
                        <Button size="sm" variant="ghost" className="hover:text-alerte" onClick={() => set("variants", form.variants.filter((_, j) => j !== i))}>
                          {t("productEdit.removeVariant")}
                        </Button>
                      )}
                    </div>
                  </fieldset>
                );
              })}
            </div>
          </Panel>
          </div>

          <div {...panel("pyramide")}>
          <Panel title={t("productEdit.pyramid")} description={<Trans t={t} i18nKey="productEdit.pyramidHint" components={[<Link key="l" to="/admin/notes" />]} />}>
            <div className="grid gap-4 md:grid-cols-3">
              {LAYER_KEYS.map((layer) => (
                <NotePicker key={layer} id={layer} label={labels.layer(layer)} all={notes} value={form.notes[layer]} onChange={(ids) => set("notes", { ...form.notes, [layer]: ids })} disabled={readOnly} />
              ))}
            </div>
          </Panel>
          </div>

          <div {...panel("attributs")}>
          <Panel title={t("productEdit.attributes")} description={t("productEdit.attributesHint")}>
            <div className="grid gap-5">
              {attributes.map((a) => (
                <AttributePicker key={a.id} attribute={a} value={form.attributeValueIds} onChange={(ids) => set("attributeValueIds", ids)} />
              ))}
            </div>
          </Panel>
          </div>

          <div {...panel("photos")}>
          <Panel title={t("productEdit.photos")}>
            <ImageManager productId={product?.id} images={images} onChange={setImages} disabled={readOnly} />
          </Panel>
          </div>
        </div>

        <div className="grid content-start gap-6">
          <Panel title={t("productEdit.publication")}>
            <div className="grid gap-4">
              <Field label={t("productEdit.status")} required>
                {(id) => <Select id={id} value={form.status} onChange={(e) => set("status", e.target.value as ProductInput["status"])}>{PRODUCT_STATUS_KEYS.map((v) => <option key={v} value={v}>{labels.productStatus(v)}</option>)}</Select>}
              </Field>
              <div className="grid gap-2">
                <Check label={t("productEdit.isNew")} checked={form.isNew} onChange={(e) => set("isNew", e.target.checked)} />
                <Check label={t("productEdit.isBestSeller")} checked={form.isBestSeller} onChange={(e) => set("isBestSeller", e.target.checked)} />
                <Check label={t("productEdit.isFeatured")} checked={form.isFeatured} onChange={(e) => set("isFeatured", e.target.checked)} />
              </div>
              {product && (
                <Field label={t("productEdit.pageSlug")} required hint={t("productEdit.pageSlugHint")}>
                  {(id) => <Input id={id} dir="ltr" className="num" value={form.slug ?? ""} onChange={(e) => set("slug", e.target.value.toLowerCase())} />}
                </Field>
              )}
            </div>
          </Panel>

          <Panel title={t("common.seo")} description={t("productEdit.seoHint")}>
            <div className="grid gap-4">
              <Field label={t("common.seoTitleFr")} hint={<span className="flex justify-between gap-2"><span className="truncate" dir="ltr">{seoTitleFallback}</span><Counter value={form.seoTitleFr} max={70} /></span>}>
                {(id, d) => <Input id={id} aria-describedby={d} dir="ltr" lang="fr" value={form.seoTitleFr ?? ""} placeholder={seoTitleFallback} onChange={(e) => set("seoTitleFr", str(e.target.value))} />}
              </Field>
              <Field label={t("common.seoDescFr")} hint={<Counter value={form.seoDescFr} max={160} />}>
                {(id, d) => <Textarea id={id} aria-describedby={d} dir="ltr" lang="fr" rows={3} value={form.seoDescFr ?? ""} onChange={(e) => set("seoDescFr", str(e.target.value))} />}
              </Field>
              <Field label={t("common.seoTitleAr")} hint={<Counter value={form.seoTitleAr} max={70} />}>
                {(id, d) => <Input id={id} aria-describedby={d} dir="rtl" lang="ar" value={form.seoTitleAr ?? ""} onChange={(e) => set("seoTitleAr", str(e.target.value))} />}
              </Field>
              <Field label={t("common.seoDescAr")} hint={<Counter value={form.seoDescAr} max={160} />}>
                {(id, d) => <Textarea id={id} aria-describedby={d} dir="rtl" lang="ar" rows={3} value={form.seoDescAr ?? ""} onChange={(e) => set("seoDescAr", str(e.target.value))} />}
              </Field>
            </div>
          </Panel>
        </div>
      </fieldset>

      {!readOnly && (
        <div className="border-trait bg-nacre/95 fixed inset-x-0 bottom-0 z-20 border-t backdrop-blur lg:inset-s-59">
          <div className="flex items-center justify-end gap-3 px-4 py-3 sm:px-8">
            <span className="text-encre-2 me-auto text-sm" aria-live="polite">{dirty ? t("productEdit.unsaved") : product ? t("productEdit.allSaved") : ""}</span>
            {dirty && product && <Button variant="ghost" onClick={() => setForm(saved)}>{t("productEdit.revert")}</Button>}
            <Button type="submit" variant="primary" busy={busy} pristine={!dirty}>{product ? t("common.save") : t("productEdit.create")}</Button>
          </div>
        </div>
      )}
    </form>
  );
}

function NotePicker({ id: layerId, label, all, value, onChange, disabled }: { id: NoteLayer; label: string; all: Note[]; value: string[]; onChange: (ids: string[]) => void; disabled?: boolean }) {
  const { t, pick } = useAdminI18n();
  const [q, setQ] = useState("");
  const listId = `notes-${layerId}`;
  const add = (text: string) => {
    const n = all.find((x) => x.nameFr.toLowerCase() === text.trim().toLowerCase() || x.nameAr === text.trim());
    if (n && !value.includes(n.id)) onChange([...value, n.id]);
    if (n) setQ("");
  };
  return (
    <div className="grid content-start gap-2">
      <span className="text-[13px] font-semibold">{label}</span>
      <ul className="flex min-h-8 flex-wrap gap-1">
        {value.map((id) => {
          const n = all.find((x) => x.id === id);
          return (
            <li key={id} className="bg-papier border-trait inline-flex items-center gap-1 rounded-xs border ps-2 text-xs">
              {n ? pick(n.nameFr, n.nameAr) : "?"}
              {!disabled && <button type="button" className="text-encre-2 hover:text-alerte px-1.5 text-sm" onClick={() => onChange(value.filter((x) => x !== id))} aria-label={t("productEdit.removeNote", { name: n ? pick(n.nameFr, n.nameAr) : "" })}>×</button>}
            </li>
          );
        })}
        {value.length === 0 && <li className="text-encre-2 text-xs">{t("productEdit.noNote")}</li>}
      </ul>
      {!disabled && (
        <>
          <Input
            list={listId}
            value={q}
            placeholder={t("productEdit.addNote")}
            aria-label={t("productEdit.addTo", { label })}
            onChange={(e) => { setQ(e.target.value); if (all.some((n) => n.nameFr === e.target.value || n.nameAr === e.target.value)) add(e.target.value); }}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(q); } }}
            className="h-9"
          />
          {/* The suggestions are in the admin language; typing the other language's name still matches (add()). */}
          <datalist id={listId}>{all.filter((n) => !value.includes(n.id)).map((n) => <option key={n.id} value={pick(n.nameFr, n.nameAr)} />)}</datalist>
        </>
      )}
    </div>
  );
}

function AttributePicker({ attribute, value, onChange }: { attribute: Attribute; value: string[]; onChange: (ids: string[]) => void }) {
  const { t, pick } = useAdminI18n();
  const own = new Set(attribute.values.map((v) => v.id));
  const toggle = (id: string) => {
    if (attribute.type === "SINGLE") {
      const others = value.filter((x) => !own.has(x));
      onChange(value.includes(id) ? others : [...others, id]);
    } else {
      onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
    }
  };
  return (
    <fieldset>
      <legend className="mb-2 text-[13px] font-semibold">
        {pick(attribute.nameFr, attribute.nameAr)} <span className="text-encre-2 font-normal">· {t(attribute.type === "SINGLE" ? "productEdit.oneChoice" : "productEdit.manyChoices")}</span>
      </legend>
      <div className="flex flex-wrap gap-1.5">
        {attribute.values.map((v) => {
          const on = value.includes(v.id);
          return (
            <button
              key={v.id}
              type="button"
              role={attribute.type === "SINGLE" ? "radio" : "checkbox"}
              aria-checked={on}
              onClick={() => toggle(v.id)}
              className={cx("h-8 rounded-xs border px-3 text-[13px] transition-colors", on ? "border-accent bg-accent-fond text-accent font-semibold shadow-[inset_0_0_0_1px_var(--color-accent)]" : "border-trait-fort bg-nacre hover:border-encre")}
            >
              {pick(v.labelFr, v.labelAr)}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
