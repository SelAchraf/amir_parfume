import { useEffect, useState, type FormEvent } from "react";
import { Link, useBlocker, useNavigate } from "react-router";
import type { Route } from "./+types/product-edit";
import { catalog, toApiError, type ApiError } from "~/services/admin";
import type { Attribute, Note, NoteLayer, ProductDetail, ProductImage, ProductInput, VariantInput } from "~/types/admin";
import { discountPercent, formatDA } from "~/lib/format";
import { Badge, Button, Check, Counter, ErrorNote, Field, Input, PageHeader, Panel, Select, Textarea, cx, useToast } from "~/components/admin/ui";
import { CONCENTRATIONS, GENDERS, LAYERS, STATUSES } from "~/components/admin/labels";
import { BarcodeInput } from "~/components/admin/barcode-input";
import { ImageManager } from "~/components/admin/image-manager";
import { useCan } from "./layout";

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
  const navigate = useNavigate();

  const [initial] = useState(() => toInput(product, categories[0]?.id, brands[0]?.id));
  const [form, setForm] = useState<ProductInput>(initial);
  const [saved, setSaved] = useState(initial);
  const [images, setImages] = useState<ProductImage[]>(product?.images ?? []);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !busy && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    if (window.confirm("Des modifications ne sont pas enregistrées. Quitter quand même ?")) blocker.proceed();
    else blocker.reset();
  }, [blocker]);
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
      const result = await catalog.saveProduct(form, product?.id);
      const next = toInput(result);
      setForm(next);
      setSaved(next);
      toast("success", product ? "Produit enregistré." : "Produit créé. Ajoutez maintenant ses photos.");
      if (!product) navigate(`/admin/produits/${result.id}`, { replace: true });
    } catch (err) {
      setError(toApiError(err));
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!product || !window.confirm(`Supprimer « ${product.nameFr} » ? Il disparaîtra de la boutique (les commandes passées restent intactes).`)) return;
    try {
      await catalog.deleteProduct(product.id);
      setSaved(form);
      toast("success", "Produit supprimé.");
      navigate("/admin/produits");
    } catch (err) {
      toast("error", toApiError(err).message);
    }
  };

  const brandName = brands.find((b) => b.id === form.brandId)?.name ?? "";
  const seoTitleFallback = `${form.nameFr} – ${brandName} | Amir Parfume`;

  return (
    <form onSubmit={save} className="pb-24" noValidate>
      <PageHeader
        title={product ? product.nameFr : "Nouveau produit"}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Link to="/admin/produits" className="text-encre-2">← Produits</Link>
            {product && <Badge tone={product.status === "ACTIVE" ? "success" : product.status === "DRAFT" ? "warning" : "neutral"}>{STATUSES[product.status]}</Badge>}
            {product && <span className="num">/{product.slug}</span>}
          </span>
        }
        actions={product && !readOnly && <Button variant="danger" onClick={remove}>Supprimer</Button>}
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
      {readOnly && <p className="bg-avis-fond text-avis mb-4 rounded-xs px-4 py-2.5 text-sm">Lecture seule : votre rôle permet de consulter le catalogue, pas de le modifier.</p>}

      <fieldset disabled={readOnly} className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid min-w-0 gap-6">
          <Panel title="Informations">
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Nom (français)" required>{(id) => <Input id={id} value={form.nameFr} onChange={(e) => set("nameFr", e.target.value)} />}</Field>
              <Field label="Nom (arabe)" hint="Laisser vide pour réutiliser le nom français.">
                {(id) => <Input id={id} dir="rtl" lang="ar" value={form.nameAr ?? ""} onChange={(e) => set("nameAr", str(e.target.value))} />}
              </Field>
              <Field label="Marque" required>
                {(id) => <Select id={id} value={form.brandId} onChange={(e) => set("brandId", e.target.value)}>{brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select>}
              </Field>
              <Field label="Catégorie" required>
                {(id) => <Select id={id} value={form.categoryId} onChange={(e) => set("categoryId", e.target.value)}>{categories.map((c) => <option key={c.id} value={c.id}>{c.nameFr}</option>)}</Select>}
              </Field>
              <Field label="Genre" required>
                {(id) => <Select id={id} value={form.gender} onChange={(e) => set("gender", e.target.value as ProductInput["gender"])}>{Object.entries(GENDERS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>}
              </Field>
              <Field label="Inspiré de" hint="Nom de l’original en texte simple, ex. « Baccarat Rouge 540 — Maison Francis Kurkdjian ». Jamais « copie ».">
                {(id) => <Input id={id} value={form.inspiredByName ?? ""} onChange={(e) => set("inspiredByName", str(e.target.value))} />}
              </Field>
              <Field label="Description (français)" className="md:col-span-2">
                {(id) => <Textarea id={id} rows={4} value={form.descriptionFr ?? ""} onChange={(e) => set("descriptionFr", str(e.target.value))} />}
              </Field>
              <Field label="Description (arabe)" className="md:col-span-2">
                {(id) => <Textarea id={id} rows={4} dir="rtl" lang="ar" value={form.descriptionAr ?? ""} onChange={(e) => set("descriptionAr", str(e.target.value))} />}
              </Field>
            </div>
          </Panel>

          <Panel
            title="Contenances et prix"
            description="Une ligne par format vendu (ex. EDP 100 ml, décant 10 ml). Prix en dinars, sans centimes."
            actions={!readOnly && <Button size="sm" onClick={() => set("variants", [...form.variants, { ...emptyVariant(), concentration: form.variants[0]?.concentration ?? "EDP", size: 10 }])}>Ajouter une contenance</Button>}
          >
            {/* Variants are separated by a hairline the legend sits on, not boxed inside the panel (no card in a card). */}
            <div className="divide-trait grid divide-y">
              {form.variants.map((v, i) => {
                const pct = discountPercent(v.priceDa, v.compareAtDa);
                const isNew = !v.id;
                return (
                  <fieldset key={v.id ?? `new-${i}`} className={cx("grid gap-3 pt-2 pb-5 last:pb-0", !v.isActive && "text-encre-2")}>
                    <legend className="text-encre-2 pe-2 text-xs font-semibold">
                      {v.sku ? <span className="num">{v.sku}</span> : "Nouvelle contenance"}
                      {!v.isActive && " · désactivée"}
                    </legend>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_.8fr_.7fr_1fr_1fr]">
                      <Field label="Concentration">
                        {(id) => (
                          <Select id={id} value={v.concentration ?? ""} onChange={(e) => setVariant(i, { concentration: (e.target.value || null) as VariantInput["concentration"] })}>
                            {CONCENTRATIONS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                            <option value="">Sans (bakhoor…)</option>
                          </Select>
                        )}
                      </Field>
                      <Field label="Taille">{(id) => <Input id={id} type="number" min={0} step="0.5" inputMode="decimal" className="num" value={v.size} onChange={(e) => setVariant(i, { size: Number(e.target.value) })} />}</Field>
                      <Field label="Unité">
                        {(id) => <Select id={id} value={v.sizeUnit} onChange={(e) => setVariant(i, { sizeUnit: e.target.value as VariantInput["sizeUnit"] })}><option value="ML">ml</option><option value="G">g</option></Select>}
                      </Field>
                      <Field label="Prix (DA)" required>{(id) => <Input id={id} type="number" min={0} step={50} inputMode="numeric" className="num" value={v.priceDa || ""} onChange={(e) => setVariant(i, { priceDa: int(e.target.value) })} />}</Field>
                      <Field label="Prix barré (DA)" hint={pct ? `Badge −${pct} %` : "Optionnel"}>
                        {(id) => <Input id={id} type="number" min={0} step={50} inputMode="numeric" className="num" value={v.compareAtDa ?? ""} onChange={(e) => setVariant(i, { compareAtDa: e.target.value === "" ? null : int(e.target.value) })} />}
                      </Field>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_.7fr_2fr]">
                      {isNew ? (
                        <Field label="Stock initial" hint="Ensuite, le stock se gère dans Stock.">{(id) => <Input id={id} type="number" min={0} inputMode="numeric" className="num" value={v.stock || ""} onChange={(e) => setVariant(i, { stock: int(e.target.value) })} />}</Field>
                      ) : (
                        <div className="grid content-start gap-1.5">
                          <span className="text-[13px] font-semibold">Stock</span>
                          <span className="num flex h-10 items-center text-sm">{v.stock} en stock</span>
                        </div>
                      )}
                      <Field label="Alerte stock bas">{(id) => <Input id={id} type="number" min={0} inputMode="numeric" className="num" value={v.lowStockThreshold} onChange={(e) => setVariant(i, { lowStockThreshold: int(e.target.value) })} />}</Field>
                      <div className="grid content-start gap-1.5">
                        <span className="text-[13px] font-semibold">Codes-barres</span>
                        <BarcodeInput value={v.barcodes} onChange={(barcodes) => setVariant(i, { barcodes })} disabled={readOnly} label={`Codes-barres de la contenance ${i + 1}`} />
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Check label="En vente" checked={v.isActive} onChange={(e) => setVariant(i, { isActive: e.target.checked })} />
                      <span className="num text-encre-2 text-xs">{v.priceDa > 0 && formatDA(v.priceDa)}</span>
                      {!readOnly && form.variants.length > 1 && (
                        <Button size="sm" variant="ghost" className="hover:text-alerte" onClick={() => set("variants", form.variants.filter((_, j) => j !== i))}>
                          Retirer cette contenance
                        </Button>
                      )}
                    </div>
                  </fieldset>
                );
              })}
            </div>
          </Panel>

          <Panel title="Pyramide olfactive" description={<>Les notes viennent de la <Link to="/admin/notes">bibliothèque de notes</Link>.</>}>
            <div className="grid gap-4 md:grid-cols-3">
              {(Object.keys(LAYERS) as NoteLayer[]).map((layer) => (
                <NotePicker key={layer} label={LAYERS[layer]} all={notes} value={form.notes[layer]} onChange={(ids) => set("notes", { ...form.notes, [layer]: ids })} disabled={readOnly} />
              ))}
            </div>
          </Panel>

          <Panel title="Attributs" description="Servent aux filtres de la boutique et aux indicateurs de la fiche produit.">
            <div className="grid gap-5">
              {attributes.map((a) => (
                <AttributePicker key={a.id} attribute={a} value={form.attributeValueIds} onChange={(ids) => set("attributeValueIds", ids)} />
              ))}
            </div>
          </Panel>

          <Panel title="Photos">
            {product ? (
              <ImageManager productId={product.id} images={images} onChange={setImages} disabled={readOnly} />
            ) : (
              <p className="text-encre-2 text-sm">Enregistrez le produit une première fois pour pouvoir ajouter ses photos.</p>
            )}
          </Panel>
        </div>

        <div className="grid content-start gap-6">
          <Panel title="Publication">
            <div className="grid gap-4">
              <Field label="Statut">
                {(id) => <Select id={id} value={form.status} onChange={(e) => set("status", e.target.value as ProductInput["status"])}>{Object.entries(STATUSES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>}
              </Field>
              <div className="grid gap-2">
                <Check label="Nouveauté" checked={form.isNew} onChange={(e) => set("isNew", e.target.checked)} />
                <Check label="Meilleure vente" checked={form.isBestSeller} onChange={(e) => set("isBestSeller", e.target.checked)} />
                <Check label="Mis en avant sur l’accueil" checked={form.isFeatured} onChange={(e) => set("isFeatured", e.target.checked)} />
              </div>
              {product && (
                <Field label="Adresse de la page" hint="Changer l’adresse redirige automatiquement l’ancienne (301).">
                  {(id) => <Input id={id} className="num" value={form.slug ?? ""} onChange={(e) => set("slug", e.target.value.toLowerCase())} />}
                </Field>
              )}
            </div>
          </Panel>

          <Panel title="Référencement (SEO)" description="Laisser vide pour utiliser le texte généré automatiquement.">
            <div className="grid gap-4">
              <Field label="Titre (FR)" hint={<span className="flex justify-between gap-2"><span className="truncate">{seoTitleFallback}</span><Counter value={form.seoTitleFr} max={70} /></span>}>
                {(id, d) => <Input id={id} aria-describedby={d} value={form.seoTitleFr ?? ""} placeholder={seoTitleFallback} onChange={(e) => set("seoTitleFr", str(e.target.value))} />}
              </Field>
              <Field label="Description (FR)" hint={<Counter value={form.seoDescFr} max={160} />}>
                {(id, d) => <Textarea id={id} aria-describedby={d} rows={3} value={form.seoDescFr ?? ""} onChange={(e) => set("seoDescFr", str(e.target.value))} />}
              </Field>
              <Field label="Titre (AR)" hint={<Counter value={form.seoTitleAr} max={70} />}>
                {(id, d) => <Input id={id} aria-describedby={d} dir="rtl" lang="ar" value={form.seoTitleAr ?? ""} onChange={(e) => set("seoTitleAr", str(e.target.value))} />}
              </Field>
              <Field label="Description (AR)" hint={<Counter value={form.seoDescAr} max={160} />}>
                {(id, d) => <Textarea id={id} aria-describedby={d} dir="rtl" lang="ar" rows={3} value={form.seoDescAr ?? ""} onChange={(e) => set("seoDescAr", str(e.target.value))} />}
              </Field>
            </div>
          </Panel>
        </div>
      </fieldset>

      {!readOnly && (
        <div className="border-trait bg-nacre/95 fixed inset-x-0 bottom-0 z-20 border-t backdrop-blur lg:inset-s-59">
          <div className="flex items-center justify-end gap-3 px-4 py-3 sm:px-8">
            <span className="text-encre-2 me-auto text-sm" aria-live="polite">{dirty ? "Modifications non enregistrées" : product ? "Tout est enregistré" : ""}</span>
            {dirty && product && <Button variant="ghost" onClick={() => setForm(saved)}>Annuler les modifications</Button>}
            <Button type="submit" variant="primary" busy={busy} disabled={!dirty && Boolean(product)}>{product ? "Enregistrer" : "Créer le produit"}</Button>
          </div>
        </div>
      )}
    </form>
  );
}

function NotePicker({ label, all, value, onChange, disabled }: { label: string; all: Note[]; value: string[]; onChange: (ids: string[]) => void; disabled?: boolean }) {
  const [q, setQ] = useState("");
  const listId = `notes-${label.replace(/\W/g, "")}`;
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
              {n?.nameFr ?? "?"}
              {!disabled && <button type="button" className="text-encre-2 hover:text-alerte px-1.5 text-sm" onClick={() => onChange(value.filter((x) => x !== id))} aria-label={`Retirer ${n?.nameFr}`}>×</button>}
            </li>
          );
        })}
        {value.length === 0 && <li className="text-encre-2 text-xs">Aucune note</li>}
      </ul>
      {!disabled && (
        <>
          <Input
            list={listId}
            value={q}
            placeholder="Ajouter une note…"
            aria-label={`Ajouter à ${label}`}
            onChange={(e) => { setQ(e.target.value); if (all.some((n) => n.nameFr === e.target.value)) add(e.target.value); }}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(q); } }}
            className="h-9"
          />
          <datalist id={listId}>{all.filter((n) => !value.includes(n.id)).map((n) => <option key={n.id} value={n.nameFr}>{n.nameAr}</option>)}</datalist>
        </>
      )}
    </div>
  );
}

function AttributePicker({ attribute, value, onChange }: { attribute: Attribute; value: string[]; onChange: (ids: string[]) => void }) {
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
        {attribute.nameFr} <span className="text-encre-2 font-normal">· {attribute.type === "SINGLE" ? "un choix" : "plusieurs choix"}</span>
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
              {v.labelFr}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
