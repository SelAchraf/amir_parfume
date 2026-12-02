import { useRef, useState } from "react";
import { useRevalidator } from "react-router";
import type { Route } from "./+types/categories";
import { catalog, toApiError } from "~/services/admin";
import type { Category } from "~/types/admin";
import { Badge, Button, Check, Counter, EmptyState, ErrorNote, Field, Input, PageHeader, Sheet, Textarea, useToast } from "~/components/admin/ui";
import { useCan } from "./layout";

export async function clientLoader() {
  return { items: await catalog.categories() };
}

type Draft = Partial<Category>;
const blank: Draft = { nameFr: "", nameAr: "", descriptionFr: null, descriptionAr: null, sort: 0, isActive: true, seoTitleFr: null, seoDescFr: null, seoTitleAr: null, seoDescAr: null };
const n = (s: string) => (s.trim() === "" ? null : s);

export default function Categories({ loaderData }: Route.ComponentProps) {
  const writable = useCan()("catalog:write");
  const toast = useToast();
  const revalidator = useRevalidator();
  const [editing, setEditing] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (patch: Draft) => setEditing((d) => ({ ...d, ...patch }));

  const save = async () => {
    if (!editing) return;
    setBusy(true);
    setError(null);
    try {
      const { id, _count: _c, imageUrl: _i, ...body } = editing;
      await catalog.saveCategory(body, id);
      toast("success", "Catégorie enregistrée.");
      setEditing(null);
      revalidator.revalidate();
    } catch (err) {
      const e = toApiError(err);
      setError(e.details?.map((d) => d.message).join(" · ") || e.message);
    } finally {
      setBusy(false);
    }
  };
  const upload = async (file: File | undefined) => {
    if (!file || !editing?.id) return;
    try {
      const updated = await catalog.uploadCategoryImage(editing.id, file);
      set({ imageUrl: updated.imageUrl });
      revalidator.revalidate();
    } catch (err) {
      toast("error", toApiError(err).message);
    }
  };
  const remove = async (c: Category) => {
    if (!window.confirm(`Supprimer la catégorie « ${c.nameFr} » ?`)) return;
    try {
      await catalog.deleteCategory(c.id);
      toast("success", "Catégorie supprimée.");
      setEditing(null);
      revalidator.revalidate();
    } catch (err) {
      toast("error", toApiError(err).message);
    }
  };

  return (
    <div>
      <PageHeader
        title="Catégories"
        description="Les rayons de la boutique : Orientaux, Inspirés, Designer, Niche, Bakhoor…"
        actions={writable && <Button variant="primary" onClick={() => { setError(null); setEditing(blank); }}>Nouvelle catégorie</Button>}
      />
      <div className="border-trait bg-blanc overflow-x-auto rounded-xs border">
        {loaderData.items.length === 0 ? (
          <EmptyState title="Aucune catégorie" body="Créez au moins une catégorie avant d’ajouter des produits." />
        ) : (
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-trait text-encre-2 border-b text-[12px]">
              <tr>
                <th className="px-3 py-2.5 text-start font-semibold">Catégorie</th>
                <th className="px-3 py-2.5 text-start font-semibold">Arabe</th>
                <th className="px-3 py-2.5 text-start font-semibold">Adresse</th>
                <th className="px-3 py-2.5 text-end font-semibold">Produits</th>
                <th className="px-3 py-2.5 text-end font-semibold">Ordre</th>
                <th className="px-3 py-2.5 text-start font-semibold">État</th>
              </tr>
            </thead>
            <tbody className="divide-trait divide-y">
              {loaderData.items.map((c) => (
                <tr key={c.id} className="hover:bg-papier">
                  <td className="px-3 py-2">
                    <button type="button" className="flex items-center gap-3 text-start font-semibold hover:underline" onClick={() => { setError(null); setEditing(c); }}>
                      <span className="bg-noir size-10 shrink-0 overflow-hidden rounded-xs">{c.imageUrl && <img src={c.imageUrl} alt="" className="size-full object-cover" loading="lazy" />}</span>
                      {c.nameFr}
                    </button>
                  </td>
                  <td className="px-3 py-2" dir="rtl" lang="ar">{c.nameAr}</td>
                  <td className="num text-encre-2 px-3 py-2">/rayon/{c.slug}</td>
                  <td className="num px-3 py-2 text-end">{c._count?.products ?? 0}</td>
                  <td className="num px-3 py-2 text-end">{c.sort}</td>
                  <td className="px-3 py-2">{c.isActive ? <Badge tone="success">Visible</Badge> : <Badge>Masquée</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Sheet
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing?.id ? `Modifier « ${editing.nameFr} »` : "Nouvelle catégorie"}
        footer={writable && editing && (
          <>
            {editing.id && <Button variant="danger" className="me-auto" onClick={() => remove(editing as Category)}>Supprimer</Button>}
            <Button onClick={() => setEditing(null)}>Annuler</Button>
            <Button variant="primary" busy={busy} onClick={save}>Enregistrer</Button>
          </>
        )}
      >
        {editing && (
          <fieldset disabled={!writable} className="grid gap-4">
            {error && <ErrorNote>{error}</ErrorNote>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nom (français)" required>{(id) => <Input id={id} value={editing.nameFr ?? ""} onChange={(e) => set({ nameFr: e.target.value })} />}</Field>
              <Field label="Nom (arabe)" required>{(id) => <Input id={id} dir="rtl" lang="ar" value={editing.nameAr ?? ""} onChange={(e) => set({ nameAr: e.target.value })} />}</Field>
            </div>
            <Field label="Description (français)">{(id) => <Textarea id={id} rows={3} value={editing.descriptionFr ?? ""} onChange={(e) => set({ descriptionFr: n(e.target.value) })} />}</Field>
            <Field label="Description (arabe)">{(id) => <Textarea id={id} rows={3} dir="rtl" lang="ar" value={editing.descriptionAr ?? ""} onChange={(e) => set({ descriptionAr: n(e.target.value) })} />}</Field>
            <div className="grid gap-4 sm:grid-cols-2">
              {editing.id && <Field label="Adresse" hint="Changer l’adresse redirige l’ancienne.">{(id) => <Input id={id} className="num" value={editing.slug ?? ""} onChange={(e) => set({ slug: e.target.value.toLowerCase() })} />}</Field>}
              <Field label="Ordre d’affichage">{(id) => <Input id={id} type="number" min={0} className="num" value={editing.sort ?? 0} onChange={(e) => set({ sort: Number(e.target.value) })} />}</Field>
            </div>
            <Check label="Visible dans la boutique" checked={editing.isActive ?? true} onChange={(e) => set({ isActive: e.target.checked })} />
            {editing.id && (
              <div className="grid gap-2">
                <span className="text-[13px] font-semibold">Image de la catégorie</span>
                <div className="flex items-center gap-4">
                  <span className="bg-noir size-20 overflow-hidden rounded-xs">{editing.imageUrl && <img src={editing.imageUrl} alt="" className="size-full object-cover" />}</span>
                  <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/avif" hidden onChange={(e) => upload(e.target.files?.[0])} />
                  <Button size="sm" onClick={() => fileRef.current?.click()}>{editing.imageUrl ? "Remplacer" : "Ajouter une image"}</Button>
                </div>
              </div>
            )}
            <details className="border-trait rounded-xs border px-4 py-3">
              <summary className="cursor-pointer text-sm font-semibold">Référencement (SEO)</summary>
              <div className="mt-3 grid gap-3">
                <Field label="Titre (FR)" hint={<Counter value={editing.seoTitleFr} max={70} />}>{(id) => <Input id={id} value={editing.seoTitleFr ?? ""} onChange={(e) => set({ seoTitleFr: n(e.target.value) })} />}</Field>
                <Field label="Description (FR)" hint={<Counter value={editing.seoDescFr} max={160} />}>{(id) => <Textarea id={id} rows={2} value={editing.seoDescFr ?? ""} onChange={(e) => set({ seoDescFr: n(e.target.value) })} />}</Field>
                <Field label="Titre (AR)" hint={<Counter value={editing.seoTitleAr} max={70} />}>{(id) => <Input id={id} dir="rtl" lang="ar" value={editing.seoTitleAr ?? ""} onChange={(e) => set({ seoTitleAr: n(e.target.value) })} />}</Field>
                <Field label="Description (AR)" hint={<Counter value={editing.seoDescAr} max={160} />}>{(id) => <Textarea id={id} rows={2} dir="rtl" lang="ar" value={editing.seoDescAr ?? ""} onChange={(e) => set({ seoDescAr: n(e.target.value) })} />}</Field>
              </div>
            </details>
          </fieldset>
        )}
      </Sheet>
    </div>
  );
}
