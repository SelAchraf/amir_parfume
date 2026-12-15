import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { Link, useBlocker, useLocation, useNavigate, useSearchParams, type ShouldRevalidateFunctionArgs } from "react-router";
import { Trans } from "react-i18next";
import type { Route } from "./+types/product-edit";
import { catalog, toApiError, type ApiError } from "~/services/admin";
import type { Attribute, Note, NoteLayer, ProductDetail, ProductImage, ProductInput, Variant, VariantInput } from "~/types/admin";
import { discountPercent } from "~/lib/format";
import { Badge, Button, buttonClass, Check, Counter, ErrorNote, Field, Input, isBadNumber, Num, NumberInput, PageHeader, Panel, SaveBar, Select, Sheet, SheetCancel, Switch, Textarea, cx, sectionPanelProps, SectionTabs, useConfirm, useLeaveGuard, useToast, type NumberValue, type SectionTab, SEO_DESC_MAX, SEO_TITLE_MAX } from "~/components/admin/ui";
import { RequiredNote } from "~/components/ui/required-mark";
import { LIMITS } from "@shared/rules.js";
import { errorMessage, fieldKey, useErrorText } from "~/components/admin/form-errors";
import { CONCENTRATION_KEYS, GENDER_KEYS, LAYER_KEYS, PRODUCT_STATUS_KEYS, useAdminI18n, useLabels } from "~/components/admin/i18n";
import { BarcodeInput } from "~/components/admin/barcode-input";
import { ImageManager } from "~/components/admin/image-manager";
import { useCan } from "./layout";
import { useDirty } from "~/components/admin/use-dirty";
import { AdminIcon } from "~/components/admin/icons";
import { sameValues } from "~/components/admin/use-dirty";
import { VariantTable, type VariantRow } from "~/components/admin/variant-table";
import { PoolSheet, TOUCH_SM, useOpenBottle, type PoolTarget } from "~/components/admin/decant-pool";
import { applyDraft, decantsOf, draftChanged, draftProblems, emptyVariant, hasProblems, newDraft, preferredSource, sizeGroups, sourceIndexOf, variantPath, withoutLine } from "~/components/admin/variant-draft";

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

/** A new product has its first size on the first tab too: its errors show there. */
const ON_FIRST_TAB = /^(body\.)?variants\.0\.(concentration|size|sizeUnit|priceDa|stock|barcodes)/;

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

function toInput(p: ProductDetail | null): ProductInput {
  if (!p) {
    return {
      nameFr: "", nameAr: null, gender: "MIXTE", status: "DRAFT", categoryId: "", brandId: "", // chosen by hand: a preselected one would be saved by mistake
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
      decantSourceId: v.decantSourceId, decantSourceIndex: null,
    })),
    notes,
    attributeValueIds: p.attributes.map((a) => a.attributeValue.id),
  };
}

const str = (v: string) => (v.trim() === "" ? null : v);
/** NumberInput's `null` (left empty) is 0 for the figures that cannot be empty; NaN stays NaN so the sheet refuses it. */
const orZero = (n: NumberValue) => n ?? 0;
/** …and back: 0 shows as an empty field (NaN passes through, so the wrong text stays on screen). */
const blankZero = (n: number) => (n === 0 ? null : n);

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

  const [initial] = useState(() => toInput(product));
  const [form, setForm] = useState<ProductInput>(initial);
  const [saved, setSaved] = useState(initial);
  const [images, setImages] = useState<ProductImage[]>(product?.images ?? []);
  /** The version this form was loaded from: a save made elsewhere in between is refused, never overwritten (audit E3). */
  const [version, setVersion] = useState(product?.updatedAt);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  /** The sizes as they were sent when the last save failed: a row keeps its error flag until it changes. */
  const errorText = useErrorText();
  const [errorVariants, setErrorVariants] = useState<VariantInput[] | null>(null);
  /** The size sheet: a draft of one line (index null: a new size), applied to the form only on « Ajouter » / « Appliquer ». */
  const [editing, setEditing] = useState<{ index: number | null; original: VariantInput; draft: VariantInput } | null>(null);
  const [tried, setTried] = useState(false);
  const sheetFormId = useId();

  const first = form.variants[0];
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
  const sectionOf = (path: string | null, message: string) => (!product && ON_FIRST_TAB.test(path ?? "") ? "informations" : sectionOfError(path, message));
  const errorsBySection = new Map<Section, number>();
  if (error) {
    const found = error.details?.length ? error.details.map((d) => sectionOf(d.path, d.message)) : [sectionOf(null, error.message)];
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
    const missing = [
      ...(form.brandId ? [] : [{ path: "brandId", message: t("productEdit.brandMissing") }]),
      ...(form.categoryId ? [] : [{ path: "categoryId", message: t("productEdit.categoryMissing") }]),
      ...(product || !first || first.priceDa > 0 ? [] : [{ path: "variants.0.priceDa", message: t("productEdit.priceMissing") }]),
    ];
    if (missing.length) {
      setError({ status: 400, message: t("productEdit.toComplete"), details: missing });
      goTo("informations");
      requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-field="${missing[0]?.path}"]`)?.focus());
      return;
    }
    setBusy(true);
    setError(null);
    try {
      // First save: the photos already uploaded go with it, in their order and with their alt text.
      const pending = product ? undefined : images.map(({ id, altFr, altAr }) => ({ id, altFr, altAr }));
      const result = await catalog.saveProduct({ ...form, images: pending, ...(product && version ? { expectedUpdatedAt: version } : {}) }, product?.id);
      setVersion(result.updatedAt);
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
      setErrorVariants(form.variants);
      // Show the first section that has a problem.
      const first = SECTIONS.find((sec) => (e.details?.length ? e.details.some((d) => sectionOf(d.path, d.message) === sec) : sectionOf(null, e.message) === sec));
      if (first) goTo(first);
      // A size's error opens that size, on the field named by the server.
      const line = first === "contenances" ? e.details?.map((d) => variantPath(d.path)).find((x) => x && form.variants[x.index]) : undefined;
      if (line) openSize(line.index, line.field ?? undefined);
      else window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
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
      toast("error", errorMessage(err));
    }
  };

  const brandName = brands.find((b) => b.id === form.brandId)?.name ?? "";
  // « Inspiré de » only where the category allows it (D-061). A value left on another category (legacy data,
  // or a category just changed) stays visible with what to do, so nothing is dropped without the admin seeing it.
  const category = categories.find((c) => c.id === form.categoryId);
  const inspiredAllowed = category?.allowsInspiredBy ?? false;
  const hasInspired = Boolean(form.inspiredByName || form.inspiredByProductId);
  const clearInspired = () => setForm((f) => ({ ...f, inspiredByName: null, inspiredByProductId: null }));
  /** A choice left out on the last save, until it is made. */
  const missingError = (k: "brandId" | "categoryId") => (form[k] ? undefined : error?.details?.find((d) => fieldKey(d.path) === k)?.message);
  const seoTitleFallback = form.nameFr.trim() ? `${form.nameFr}${brandName && ` – ${brandName}`} | Amir Parfume` : "";
  // « Rempli » only says that the section has its content, never a progress score.
  const tabs: SectionTab<Section>[] = [
    { id: "informations", label: t("productEdit.info"), done: !!(form.nameFr.trim() && form.nameAr?.trim() && form.descriptionFr?.trim() && form.descriptionAr?.trim()) },
    { id: "contenances", label: t("productEdit.variants"), done: form.variants.length > 0 && form.variants.every((v) => v.priceDa > 0) },
    { id: "pyramide", label: t("productEdit.pyramid"), done: LAYER_KEYS.some((l) => form.notes[l].length > 0) },
    { id: "attributs", label: t("productEdit.attributes"), done: form.attributeValueIds.length > 0 },
    { id: "photos", label: t("productEdit.photos"), done: images.length > 0 },
  ].map((x) => ({ ...x, errors: errorsBySection.get(x.id as Section) }) as SectionTab<Section>);
  const panel = (id: Section) => sectionPanelProps("product", id, section);
  const priceError = (v: VariantInput, i: number) => (v.priceDa > 0 ? undefined : error?.details?.find((d) => fieldKey(d.path) === `variants.${i}.priceDa`)?.message);
  const bottleLabel = (v: Pick<VariantInput, "concentration" | "size" | "sizeUnit">) => `${v.concentration ? `${labels.concentration(v.concentration)} ` : ""}${fmt.size(v.size, v.sizeUnit)}`;
  /** « Eau de parfum · 100 ml »: how a size is named in the table, its actions and the sheet title. */
  const sizeLabel = (v: VariantInput) => `${v.concentration ? `${labels.concentration(v.concentration)} · ` : ""}${fmt.size(v.size, v.sizeUnit)}`;
  const savedVariant = (id: string | undefined) => (id ? product?.variants.find((x) => x.id === id) : undefined);
  /**
   * D-084: saved full bottles that feed décants (or still hold opened ml), with live stock figures.
   * Opening and adjusting write to the stock at once, outside the product's save.
   */
  const bottles = (product?.variants ?? []).filter((b) => !b.decantSourceId && b.sizeUnit === "ML" && (b.openMl > 0 || product?.variants.some((d) => d.decantSourceId === b.id)));
  const { open: openBottle, opening } = useOpenBottle();
  const [poolOf, setPoolOf] = useState<PoolTarget | null>(null);
  const openOne = async (b: Variant, name: string) => {
    const r = await openBottle({ id: b.id, name, stock: b.stock, size: b.size });
    if (!r) return;
    // The size's stock is shown from the form: keep it, and the saved copy, in step with the bottle just opened.
    const sync = (f: ProductInput) => ({ ...f, variants: f.variants.map((v) => (v.id === b.id ? { ...v, stock: r.stock } : v)) });
    setForm(sync);
    setSaved(sync);
  };
  /** Errors of the last failed save that still concern line `i` (it has not changed since). */
  const rowErrors = (i: number) =>
    error?.details && errorVariants && sameValues(errorVariants[i], form.variants[i]) ? error.details.filter((d) => variantPath(d.path)?.index === i).map(errorText.issue) : [];

  // ── The size sheet ──
  const focusIn = (key: string) => {
    const dialog = document.querySelector("dialog[open]");
    const el = dialog?.querySelector<HTMLElement>(`[data-field="${key}"]`);
    const target = el && !el.matches(":disabled") && el.tabIndex >= 0 ? el : el?.querySelector<HTMLElement>("input:not(:disabled),select:not(:disabled)");
    (target ?? dialog?.querySelector<HTMLElement>("[data-field]:not(:disabled)"))?.focus();
  };
  /** Opens a size (or a new one, index null) on a draft; `field` is the server's field name to focus. */
  function openSize(index: number | null, field?: string) {
    const original = index === null ? newDraft(form.variants) : form.variants[index];
    if (!original) return;
    setEditing({ index, original, draft: original });
    setTried(false);
    const key = `variants.${index ?? form.variants.length}.${field ?? "concentration"}`;
    // After the dialog has opened (its own effect) and set its initial focus.
    requestAnimationFrame(() => requestAnimationFrame(() => focusIn(key)));
  }
  /** The first element matching `sel` that is laid out (the table and the phone list both exist in the page). */
  const visible = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].find((el) => el.offsetParent !== null);
  const closeSize = () => {
    const index = editing?.index;
    setEditing(null);
    // The dialog gives focus back to its opener; when that was lost (a save that failed), the size's own button takes it.
    requestAnimationFrame(() => {
      if (index != null && (!document.activeElement || document.activeElement === document.body)) visible(`[data-edit-size="${index}"]`)?.focus();
    });
  };
  const patchDraft = (p: Partial<VariantInput>) => setEditing((e) => e && { ...e, draft: { ...e.draft, ...p } });
  const draft = editing?.draft;
  const draftIndex = editing ? (editing.index ?? form.variants.length) : 0;
  const draftDirty = editing ? draftChanged(editing.original, editing.draft) : false;
  const problems = editing ? draftProblems(form.variants, editing.draft, editing.index) : {};
  const duplicate = problems.duplicate === undefined ? undefined : form.variants[problems.duplicate];
  const applySize = (e?: FormEvent) => {
    e?.preventDefault();
    if (!editing || readOnly) return;
    if (hasProblems(problems)) {
      setTried(true);
      focusIn(`variants.${draftIndex}.${problems.size || duplicate ? "size" : "priceDa"}`);
      return;
    }
    setForm((f) => ({ ...f, variants: applyDraft(f.variants, editing.draft, editing.index) }));
    closeSize();
  };
  const removeSize = async (i: number) => {
    const v = form.variants[i];
    if (!v || form.variants.length < 2) return;
    const ok = await confirm({
      title: t("productEdit.removeSizeConfirm", { name: sizeLabel(v) }),
      body: t(decantsOf(form.variants, i) ? "productEdit.removeSizeBodyDecants" : "productEdit.removeSizeBody"),
      danger: true,
      confirmLabel: t("common.delete"),
    });
    if (!ok) return;
    setForm((f) => ({ ...f, variants: withoutLine(f.variants, i) }));
    // The row's buttons are gone: focus goes to the panel's own action (the one shown at this width).
    requestAnimationFrame(() => visible("[data-add-size]")?.focus());
  };
  /** D-082: the full bottles the draft can be poured from (ml, not a décant, not itself); none when other lines pour from it. */
  const draftSource = draft ? sourceIndexOf(form.variants, draft) : null;
  /** D-084: the saved bottle size this draft turns into a décant, if any (its stock moves into the bottle on save). */
  const convertFrom = (() => {
    const was = draftSource === null ? undefined : savedVariant(editing?.original.id);
    return was && !was.decantSourceId ? was : undefined;
  })();
  const draftBottles = draft && (editing?.index == null || decantsOf(form.variants, editing.index) === 0)
    ? form.variants.flatMap((v, j) => (j !== editing?.index && v.sizeUnit === "ML" && sourceIndexOf(form.variants, v) === null ? [{ v, j }] : []))
    : [];
  /** D-085: décants poured from the size being edited (it then stays a whole bottle), and whether « Décant » can be chosen. */
  const draftFeeds = editing?.index != null ? decantsOf(form.variants, editing.index) : 0;
  const decantBlocked = draftSource === null && draftBottles.length === 0;
  const chooseType = (kind: "bottle" | "decant") => {
    if (kind === "bottle") return chooseDraftSource("");
    if (!draft) return;
    const j = preferredSource(form.variants, draft, draftBottles.map(({ j: k }) => k));
    if (j !== null) chooseDraftSource(String(j));
  };
  const chooseDraftSource = (value: string) => {
    if (!value) return patchDraft({ decantSourceId: null, decantSourceIndex: null });
    const j = Number(value);
    const src = form.variants[j];
    if (!src) return;
    // A décant shares its bottle's concentration and is measured in ml; the server checks it too.
    patchDraft({ ...(src.id ? { decantSourceId: src.id, decantSourceIndex: null } : { decantSourceId: null, decantSourceIndex: j }), concentration: src.concentration, sizeUnit: "ML" });
  };

  type Patch = (p: Partial<VariantInput>) => void;
  /** The fields of a size, shared by the size sheet and the first tab of a new product (D-079). */
  const variantField = {
    concentration: (v: VariantInput, i: number, on: Patch, locked?: boolean) => (
      <Field label={t("productEdit.concentration")} hint={locked ? t("productEdit.decantLocked") : undefined}>
        {(id, d) => (
          <Select id={id} aria-describedby={d} data-field={`variants.${i}.concentration`} disabled={locked} value={v.concentration ?? ""} onChange={(e) => on({ concentration: (e.target.value || null) as VariantInput["concentration"] })}>
            {CONCENTRATION_KEYS.map((c) => <option key={c} value={c}>{labels.concentration(c)}</option>)}
            <option value="">{t("productEdit.noConcentration")}</option>
          </Select>
        )}
      </Field>
    ),
    size: (v: VariantInput, i: number, on: Patch, err?: string) => (
      <Field label={t("productEdit.size")} required error={err}>
        {(id, d) => <Input id={id} aria-describedby={d} aria-invalid={err ? true : undefined} data-field={`variants.${i}.size`} type="number" min={0} step="0.5" inputMode="decimal" className="num" value={v.size || ""} onChange={(e) => on({ size: Number(e.target.value) })} />}
      </Field>
    ),
    unit: (v: VariantInput, i: number, on: Patch, locked?: boolean) => (
      <Field label={t("productEdit.unit")} required>
        {(id) => <Select id={id} data-field={`variants.${i}.sizeUnit`} disabled={locked} value={v.sizeUnit} onChange={(e) => on({ sizeUnit: e.target.value as VariantInput["sizeUnit"] })}><option value="ML">{t("enum.unit.ML")}</option><option value="G">{t("enum.unit.G")}</option></Select>}
      </Field>
    ),
    price: (v: VariantInput, i: number, on: Patch, err?: string) => (
      <Field label={t("productEdit.price")} required error={isBadNumber(v.priceDa) ? undefined : err}>{(id, d) => <NumberInput id={id} data-field={`variants.${i}.priceDa`} aria-describedby={d} max={LIMITS.priceMax} value={blankZero(v.priceDa)} onValue={(n) => on({ priceDa: orZero(n) })} />}</Field>
    ),
    stock: (v: VariantInput, i: number, on: Patch) => (
      <Field label={t("productEdit.initialStock")} hint={t("productEdit.initialStockHint")}>{(id, d) => <NumberInput id={id} aria-describedby={d} data-field={`variants.${i}.stock`} max={LIMITS.stockMax} value={blankZero(v.stock)} onValue={(n) => on({ stock: orZero(n) })} />}</Field>
    ),
    barcodes: (v: VariantInput, i: number, on: Patch) => (
      <div className="grid content-start gap-1.5" data-field={`variants.${i}.barcodes`}>
        <span className="text-small font-semibold">{t("productEdit.barcodes")}</span>
        <BarcodeInput value={v.barcodes} onChange={(barcodes) => on({ barcodes })} disabled={readOnly} label={t("productEdit.barcodesOf", { n: i + 1 })} />
      </div>
    ),
  };
  const setFirst: Patch = (p) => setVariant(0, p);

  const rows: VariantRow[] = form.variants.map((v, i) => {
    const src = sourceIndexOf(form.variants, v);
    const srcLine = src === null ? undefined : form.variants[src];
    const srcSaved = savedVariant(srcLine?.id);
    return {
      v,
      index: i,
      concentration: v.concentration ? labels.concentration(v.concentration) : null,
      label: sizeLabel(v),
      decant: srcLine ? { bottle: bottleLabel(srcLine), openMl: srcSaved ? srcSaved.openMl : null } : null,
      feeds: decantsOf(form.variants, i),
      errors: rowErrors(i),
    };
  });

  return (
    <>
    <form onSubmit={save} noValidate>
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
      {!readOnly && <RequiredNote className="text-encre-2 -mt-3 mb-4 text-xs">{t("common.requiredNote")}</RequiredNote>}

      {error && (
        <div className="mb-4">
          <ErrorNote>
            <p className="font-semibold">{error.details?.length ? t("common.errorsIn", { count: error.details.length }) : errorText.text(error)}</p>
            {error.details && (
              <ul className="mt-1 list-disc ps-5">
                {error.details.map((d) => <li key={d.path + d.message}>{errorText.issue(d)}</li>)}
              </ul>
            )}
          </ErrorNote>
        </div>
      )}
      {readOnly && <p className="bg-avis-fond text-avis mb-4 rounded-xs px-4 py-2.5 text-sm">{t("common.readOnly")}</p>}

      {/* Read-only roles: each panel disables its own fields, so the section bar and the sizes' « Voir » still work. */}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid min-w-0 content-start gap-5">
          <SectionTabs idBase="product" label={t("productEdit.sections")} tabs={tabs} active={section} onSelect={goTo} />
          <div {...panel("informations")}>
          <Panel title={t("productEdit.info")}>
            <fieldset disabled={readOnly} className="grid min-w-0 gap-4 md:grid-cols-2">
              <Field label={t("common.nameFr")} required>{(id) => <Input id={id} dir="ltr" lang="fr" value={form.nameFr} onChange={(e) => set("nameFr", e.target.value)} />}</Field>
              <Field label={t("common.nameAr")} hint={t("productEdit.nameArHint")}>
                {(id) => <Input id={id} dir="rtl" lang="ar" value={form.nameAr ?? ""} onChange={(e) => set("nameAr", str(e.target.value))} />}
              </Field>
              <Field label={t("productEdit.brand")} required error={missingError("brandId")}>
                {(id, d) => <Select id={id} data-field="brandId" aria-describedby={d} aria-invalid={missingError("brandId") ? true : undefined} value={form.brandId} onChange={(e) => set("brandId", e.target.value)}>{!form.brandId && <option value="">{t("common.choose")}</option>}{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select>}
              </Field>
              <Field label={t("productEdit.category")} required error={missingError("categoryId")}>
                {(id, d) => <Select id={id} data-field="categoryId" aria-describedby={d} aria-invalid={missingError("categoryId") ? true : undefined} value={form.categoryId} onChange={(e) => set("categoryId", e.target.value)}>{!form.categoryId && <option value="">{t("common.choose")}</option>}{categories.map((c) => <option key={c.id} value={c.id}>{pick(c.nameFr, c.nameAr)}</option>)}</Select>}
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
              {/* A new product: what it takes to sell it, on one tab (D-079). Same data as « Contenances et prix ». */}
              {!product && first && (
                <fieldset className="border-trait grid gap-3 border-y pt-2 pb-5 md:col-span-2">
                  <legend className="pe-2 text-small font-semibold">{t("productEdit.firstSize")}</legend>
                  <div className="grid grid-cols-2 gap-3 lg:grid-cols-[1.4fr_.7fr_.7fr_1fr_1fr]">
                    <div className="max-lg:col-span-2">{variantField.concentration(first, 0, setFirst)}</div>
                    {variantField.size(first, 0, setFirst)}
                    {variantField.unit(first, 0, setFirst)}
                    {variantField.price(first, 0, setFirst, priceError(first, 0))}
                    {variantField.stock(first, 0, setFirst)}
                  </div>
                  {variantField.barcodes(first, 0, setFirst)}
                  <p className="text-encre-2 text-xs">{t("productEdit.firstSizeHint")}</p>
                </fieldset>
              )}
              <Field label={t("common.descriptionFr")} className="md:col-span-2">
                {(id) => <Textarea id={id} rows={4} dir="ltr" lang="fr" value={form.descriptionFr ?? ""} onChange={(e) => set("descriptionFr", str(e.target.value))} />}
              </Field>
              <Field label={t("common.descriptionAr")} className="md:col-span-2">
                {(id) => <Textarea id={id} rows={4} dir="rtl" lang="ar" value={form.descriptionAr ?? ""} onChange={(e) => set("descriptionAr", str(e.target.value))} />}
              </Field>
            </fieldset>
          </Panel>
          </div>

          <div {...panel("contenances")}>
          <Panel
            title={t("productEdit.variants")}
            description={t("productEdit.variantsHint")}
            actions={!readOnly && <Button data-add-size className="shrink-0 max-sm:hidden" onClick={() => openSize(null)}>{t("productEdit.addVariant")}</Button>}
          >
            <VariantTable rows={rows} order={sizeGroups(form.variants)} readOnly={readOnly} onEdit={(i) => openSize(i)} onRemove={(i) => void removeSize(i)} />
            {rows.length === 1 && !readOnly && <p className="text-encre-2 border-trait -mx-5 mt-5 -mb-5 border-t px-5 py-3 text-xs">{t("productEdit.soleSize")}</p>}
            {/* Phones: the action under the list, full width, instead of squeezed beside the title. */}
            {!readOnly && (
              <div className="border-trait -mx-5 mt-5 -mb-5 border-t px-5 py-4 sm:hidden">
                <Button data-add-size className="h-11 w-full" onClick={() => openSize(null)}>{t("productEdit.addVariant")}</Button>
              </div>
            )}
          </Panel>
          {bottles.length > 0 && (
            <Panel title={t("productEdit.bottles.title")} description={t(can("stock:open") || can("stock:write") ? "productEdit.bottles.hint" : "productEdit.bottles.hintRead")} className="mt-4">
              <ul className="divide-trait -my-3 divide-y">
                {bottles.map((b) => {
                  const free = b.stock - b.reserved;
                  const name = `${product ? pick(product.nameFr, product.nameAr) : ""} ${bottleLabel(b)}`;
                  const reasonId = `bottle-${b.id}-nofree`;
                  return (
                    <li key={b.id} className="grid gap-3 py-3">
                      <div className="grid gap-1 text-sm">
                        <span className="font-semibold"><Num>{bottleLabel(b)}</Num></span>
                        <span className="text-encre-2 flex flex-wrap gap-x-3 gap-y-0.5">
                          <span className={cx(free < 1 && "text-alerte")}><Trans t={t} i18nKey="productEdit.bottles.sealed" values={{ count: Math.max(0, free) }} components={[<Num key="n" className="text-encre font-semibold">{""}</Num>]} /></span>
                          <span aria-hidden="true">·</span>
                          <span><Trans t={t} i18nKey="productEdit.bottles.open" values={{ ml: fmt.size(b.openMl, "ML") }} components={[<Num key="n" className="text-encre font-semibold">{""}</Num>]} /></span>
                          {b.reservedMl > 0 && <span><Trans t={t} i18nKey="productEdit.bottles.reserved" values={{ ml: fmt.size(b.reservedMl, "ML") }} components={[<Num key="n">{""}</Num>]} /></span>}
                        </span>
                        {free < 1 && can("stock:open") && <span id={reasonId} className="text-encre-2 text-xs">{t("stock.dec.noFree")}</span>}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {can("stock:open") && (
                          <Button size="sm" className={TOUCH_SM} busy={opening === b.id} disabled={free < 1} aria-describedby={free < 1 ? reasonId : undefined} onClick={() => void openOne(b, name)}>
                            {t("stock.dec.open")}
                          </Button>
                        )}
                        {can("stock:write") && (
                          <Button size="sm" className={TOUCH_SM} onClick={() => setPoolOf({ id: b.id, name, openMl: b.openMl, reservedMl: b.reservedMl })}>
                            {t("productEdit.bottles.adjust")}
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Panel>
          )}
          </div>

          <div {...panel("pyramide")}>
          <Panel title={t("productEdit.pyramid")} description={<Trans t={t} i18nKey="productEdit.pyramidHint" components={[<Link key="l" to="/admin/notes" />]} />}>
            <fieldset disabled={readOnly} className="grid min-w-0 gap-4 md:grid-cols-3">
              {LAYER_KEYS.map((layer) => (
                <NotePicker key={layer} id={layer} label={labels.layer(layer)} all={notes} value={form.notes[layer]} onChange={(ids) => set("notes", { ...form.notes, [layer]: ids })} disabled={readOnly} />
              ))}
            </fieldset>
          </Panel>
          </div>

          <div {...panel("attributs")}>
          <Panel title={t("productEdit.attributes")} description={t("productEdit.attributesHint")}>
            <fieldset disabled={readOnly} className="grid min-w-0 gap-5">
              {attributes.map((a) => (
                <AttributePicker key={a.id} attribute={a} value={form.attributeValueIds} onChange={(ids) => set("attributeValueIds", ids)} />
              ))}
            </fieldset>
          </Panel>
          </div>

          <div {...panel("photos")}>
          <Panel title={t("productEdit.photos")}>
            <ImageManager productId={product?.id} images={images} onChange={setImages} disabled={readOnly} fallbackAlt={`${brandName} ${form.nameFr}`.trim()} />
          </Panel>
          </div>
        </div>

        <div className="grid content-start gap-6">
          <Panel title={t("productEdit.publication")}>
            <fieldset disabled={readOnly} className="grid min-w-0 gap-4">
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
            </fieldset>
          </Panel>

          <Panel title={t("common.seo")} description={t("productEdit.seoHint")}>
            <fieldset disabled={readOnly} className="grid min-w-0 gap-4">
              <Field label={t("common.seoTitleFr")} hint={<span className="flex min-w-0 justify-between gap-2"><span className="min-w-0 truncate" dir="ltr">{seoTitleFallback}</span><Counter value={form.seoTitleFr} max={SEO_TITLE_MAX} /></span>}>
                {(id, d) => <Input id={id} aria-describedby={d} dir="ltr" lang="fr" value={form.seoTitleFr ?? ""} placeholder={seoTitleFallback} onChange={(e) => set("seoTitleFr", str(e.target.value))} />}
              </Field>
              <Field label={t("common.seoDescFr")} hint={<Counter value={form.seoDescFr} max={SEO_DESC_MAX} />}>
                {(id, d) => <Textarea id={id} aria-describedby={d} dir="ltr" lang="fr" rows={3} value={form.seoDescFr ?? ""} onChange={(e) => set("seoDescFr", str(e.target.value))} />}
              </Field>
              <Field label={t("common.seoTitleAr")} hint={<Counter value={form.seoTitleAr} max={SEO_TITLE_MAX} />}>
                {(id, d) => <Input id={id} aria-describedby={d} dir="rtl" lang="ar" value={form.seoTitleAr ?? ""} onChange={(e) => set("seoTitleAr", str(e.target.value))} />}
              </Field>
              <Field label={t("common.seoDescAr")} hint={<Counter value={form.seoDescAr} max={SEO_DESC_MAX} />}>
                {(id, d) => <Textarea id={id} aria-describedby={d} dir="rtl" lang="ar" rows={3} value={form.seoDescAr ?? ""} onChange={(e) => set("seoDescAr", str(e.target.value))} />}
              </Field>
            </fieldset>
          </Panel>
        </div>
      </div>

      {!readOnly && (
        <SaveBar>
            <span className="text-encre-2 me-auto text-sm" aria-live="polite">{dirty ? t("productEdit.unsaved") : product ? t("productEdit.allSaved") : ""}</span>
            {dirty && product && <Button variant="ghost" onClick={() => setForm(saved)}>{t("productEdit.revert")}</Button>}
            <Button type="submit" variant="primary" busy={busy} pristine={!dirty}>{product ? t("common.save") : t("productEdit.create")}</Button>
        </SaveBar>
      )}
    </form>

    {/* Outside the product form: its own form, so Enter applies the size and never saves the product. */}
    <Sheet
      open={editing !== null}
      onClose={closeSize}
      dirty={!readOnly && draftDirty}
      title={editing?.index == null ? t("productEdit.newVariant") : t("productEdit.editVariant", { name: `\u2068${sizeLabel(editing.original)}\u2069` })}
      footer={
        readOnly ? (
          <SheetCancel>{t("common.close")}</SheetCancel>
        ) : (
          <>
            <SheetCancel />
            <Button type="submit" form={sheetFormId} variant="primary" pristine={editing?.index != null && !draftDirty}>
              {t(editing?.index == null ? "common.add" : "common.apply")}
            </Button>
          </>
        )
      }
    >
      {editing && draft && (
        <form id={sheetFormId} onSubmit={applySize} noValidate>
          <fieldset disabled={readOnly} className="grid min-w-0 gap-6">
            {!readOnly && <p className="text-encre-2 text-xs">{t("productEdit.sheetNote")}</p>}
            {!readOnly && <RequiredNote className="text-encre-2 -mt-4 text-xs">{t("common.requiredNote")}</RequiredNote>}
            {editing.index !== null && rowErrors(editing.index).length > 0 && (
              <ErrorNote>
                <ul className="grid gap-1">{rowErrors(editing.index).map((m) => <li key={m}>{m}</li>)}</ul>
              </ErrorNote>
            )}

            <SheetGroup title={t("productEdit.groupFormat")}>
              {/* D-085: the type comes first: it decides the concentration, the unit and whether the size has stock of its own. */}
              <fieldset className="grid gap-2" aria-describedby={decantBlocked ? `${sheetFormId}-type-why` : undefined}>
                <legend className="mb-1 text-[13px] font-semibold">{t("productEdit.type")}</legend>
                <div className="grid grid-cols-2 gap-2">
                  {(["bottle", "decant"] as const).map((k) => {
                    const on = k === "decant" ? draftSource !== null : draftSource === null;
                    const off = k === "decant" && decantBlocked;
                    return (
                      <label key={k} className={cx("border-trait flex min-h-11 items-center gap-3 rounded-xs border px-3 py-2.5 text-sm", on && "border-accent bg-accent-fond font-semibold", off ? "text-encre-2 cursor-not-allowed" : "cursor-pointer")}>
                        <input
                          type="radio"
                          name={`${sheetFormId}-type`}
                          className="accent-accent size-4"
                          checked={on}
                          disabled={off}
                          {...(k === "decant" && draftSource === null ? { "data-field": `variants.${draftIndex}.decantSourceId` } : {})}
                          onChange={() => chooseType(k)}
                        />
                        {t(k === "decant" ? "productEdit.typeDecant" : "productEdit.typeBottle")}
                      </label>
                    );
                  })}
                </div>
                {decantBlocked && <p id={`${sheetFormId}-type-why`} className="text-encre-2 text-xs">{t(draftFeeds > 0 ? "productEdit.decantWhyFeeds" : "productEdit.decantWhyNoBottle")}</p>}
              </fieldset>
              {draftSource !== null && (
                <Field label={t("productEdit.pouredFromLabel")} hint={t("productEdit.decantHint")}>
                  {(id, d) => (
                    <Select id={id} aria-describedby={d} data-field={`variants.${draftIndex}.decantSourceId`} value={String(draftSource)} onChange={(e) => chooseDraftSource(e.target.value)}>
                      {!draftBottles.some(({ j }) => j === draftSource) && form.variants[draftSource] && (
                        <option value={draftSource}>{bottleLabel(form.variants[draftSource])}</option>
                      )}
                      {draftBottles.map(({ v: b, j }) => <option key={j} value={j}>{bottleLabel(b)}</option>)}
                    </Select>
                  )}
                </Field>
              )}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1.5fr_1fr_1fr]">
                <div className="max-sm:col-span-2">{variantField.concentration(draft, draftIndex, patchDraft, draftSource !== null)}</div>
                {variantField.size(draft, draftIndex, patchDraft, tried && problems.size ? t("productEdit.sizeInvalid") : undefined)}
                {variantField.unit(draft, draftIndex, patchDraft, draftSource !== null)}
              </div>
              {tried && duplicate && <p role="alert" className="text-alerte text-xs font-medium">{t("productEdit.duplicate", { name: sizeLabel(duplicate) })}</p>}
            </SheetGroup>

            <SheetGroup title={t("productEdit.groupPrice")}>
              <div className="grid grid-cols-2 gap-3">
                {variantField.price(draft, draftIndex, patchDraft, tried && problems.price ? t("productEdit.priceMissing") : undefined)}
                <Field label={t("productEdit.compareAt")} hint={t("productEdit.optional")}>
                  {(id, d) => <NumberInput id={id} aria-describedby={d} data-field={`variants.${draftIndex}.compareAtDa`} max={LIMITS.priceMax} value={draft.compareAtDa} onValue={(n) => patchDraft({ compareAtDa: n })} />}
                </Field>
              </div>
              <PricePreview v={draft} />
            </SheetGroup>

            <SheetGroup title={t("productEdit.groupStock")}>
              <div className="grid grid-cols-2 gap-3">
                {draftSource !== null && form.variants[draftSource] ? (
                  <p className="text-encre-2 col-span-2 text-sm">
                    {savedVariant(form.variants[draftSource]?.id) ? (
                      <Trans t={t} i18nKey="productEdit.drawnFrom" values={{ bottle: bottleLabel(form.variants[draftSource]), ml: fmt.size(savedVariant(form.variants[draftSource]?.id)?.openMl ?? 0, "ML") }} components={[<Num key="n" className="text-encre font-semibold">{""}</Num>]} />
                    ) : (
                      <Trans t={t} i18nKey="productEdit.drawnFromNew" values={{ bottle: bottleLabel(form.variants[draftSource]) }} components={[<Num key="n" className="text-encre font-semibold">{""}</Num>]} />
                    )}
                    {/* D-084: a saved size that becomes a décant here hands its units to the bottle, as ml, on save. */}
                    {convertFrom && convertFrom.reserved > 0 && (
                      <span role="alert" className="text-alerte mt-1.5 block font-medium">
                        <Trans t={t} i18nKey="productEdit.convertHeld" values={{ count: convertFrom.reserved }} components={[<Num key="n">{""}</Num>]} />
                      </span>
                    )}
                    {convertFrom && convertFrom.reserved === 0 && convertFrom.stock > 0 && (
                      <span className="text-encre mt-1.5 block">
                        <Trans t={t} i18nKey="productEdit.convert" values={{ units: convertFrom.stock, ml: fmt.size(convertFrom.stock * draft.size, "ML") }} components={[<Num key="n" className="font-semibold">{""}</Num>]} />
                      </span>
                    )}
                  </p>
                ) : editing.original.id ? (
                  <p className="col-span-2 text-sm">
                    <span className="num font-semibold">{t("productEdit.inStock", { count: draft.stock })}</span>
                    <span className="text-encre-2"> · {t("productEdit.stockElsewhere")}</span>
                  </p>
                ) : (
                  variantField.stock(draft, draftIndex, patchDraft)
                )}
                <Field label={t("productEdit.lowAlert")}>
                  {(id) => <NumberInput id={id} data-field={`variants.${draftIndex}.lowStockThreshold`} max={LIMITS.stockMax} value={draft.lowStockThreshold} onValue={(n) => patchDraft({ lowStockThreshold: orZero(n) })} />}
                </Field>
              </div>
            </SheetGroup>

            <div className="border-trait border-t pt-5">{variantField.barcodes(draft, draftIndex, patchDraft)}</div>

            <div className="border-trait border-t pt-5">
              <Switch label={t("productEdit.onSale")} hint={t("productEdit.onSaleHint")} checked={draft.isActive} onChange={(isActive) => patchDraft({ isActive })} />
            </div>
          </fieldset>
        </form>
      )}
    </Sheet>
    {poolOf && <PoolSheet key={poolOf.id} target={poolOf} onClose={() => setPoolOf(null)} />}
    </>
  );
}

/** A group of the size sheet: a hairline above, its own heading (Format, Prix, Stock). */
function SheetGroup({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="border-trait grid gap-3 border-t pt-5 first-of-type:border-t-0 first-of-type:pt-0">
      <h3 id={id} className="text-sm font-bold">{title}</h3>
      {children}
    </section>
  );
}

/** What the shop will show for this price: the struck price and its badge, or why there is none. */
function PricePreview({ v }: { v: VariantInput }) {
  const { t, fmt } = useAdminI18n();
  const pct = discountPercent(v.priceDa, v.compareAtDa);
  if (pct && v.compareAtDa != null) {
    return (
      <p className="bg-papier border-trait flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xs border px-3 py-2 text-sm" aria-live="polite">
        <span className="text-encre-2 text-xs">{t("productEdit.preview")}</span>
        <s className="text-encre-2"><Num>{fmt.money(v.compareAtDa)}</Num></s>
        <Num className="font-semibold">{fmt.money(v.priceDa)}</Num>
        <Badge><Num>{`−${pct} %`}</Num></Badge>
      </p>
    );
  }
  if (v.compareAtDa != null && v.compareAtDa > 0 && v.priceDa > 0) return <p className="text-avis text-xs" aria-live="polite">{t("productEdit.compareAtLow")}</p>;
  return null;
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
      <span className="text-small font-semibold">{label}</span>
      <ul className="flex min-h-8 flex-wrap gap-1">
        {value.map((id) => {
          const n = all.find((x) => x.id === id);
          return (
            <li key={id} className="bg-papier border-trait inline-flex items-center gap-1 rounded-xs border ps-2 text-xs">
              {n ? pick(n.nameFr, n.nameAr) : "?"}
              {!disabled && <button type="button" className="text-encre-2 hover:text-alerte min-w-7 self-stretch px-1.5 text-sm pointer-coarse:min-h-10 pointer-coarse:min-w-10" onClick={() => onChange(value.filter((x) => x !== id))} aria-label={t("productEdit.removeNote", { name: n ? pick(n.nameFr, n.nameAr) : "" })}>×</button>}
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
            className="h-9 pointer-coarse:h-10"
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
      <legend className="mb-2 text-small font-semibold">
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
              className={cx("h-8 rounded-xs border px-3 text-small transition-colors pointer-coarse:h-10", on ? "border-accent bg-accent-fond text-accent font-semibold shadow-[inset_0_0_0_1px_var(--color-accent)]" : "border-trait-fort bg-nacre hover:border-encre")}
            >
              {pick(v.labelFr, v.labelAr)}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
