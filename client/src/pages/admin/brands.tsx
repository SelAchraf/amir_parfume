import { useRef, useState } from "react";
import { useRevalidator } from "react-router";
import type { Route } from "./+types/brands";
import { catalog, toApiError } from "~/services/admin";
import type { Brand } from "~/types/admin";
import { Badge, Button, Check, EmptyState, ErrorNote, Field, Input, PageHeader, Sheet, Textarea, useToast } from "~/components/admin/ui";
import { useCan } from "./layout";

export async function clientLoader() {
  return { items: await catalog.brands() };
}

type Draft = Partial<Brand>;
const blank: Draft = { name: "", country: null, descriptionFr: null, descriptionAr: null, sort: 0, isActive: true };
const n = (s: string) => (s.trim() === "" ? null : s);

export default function Brands({ loaderData }: Route.ComponentProps) {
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
      const { id, _count: _c, logoUrl: _l, ...body } = editing;
      await catalog.saveBrand(body, id);
      toast("success", "Marque enregistrée.");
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
      const updated = await catalog.uploadBrandLogo(editing.id, file);
      set({ logoUrl: updated.logoUrl });
      revalidator.revalidate();
    } catch (err) {
      toast("error", toApiError(err).message);
    }
  };
  const remove = async (b: Brand) => {
    if (!window.confirm(`Supprimer la marque « ${b.name} » ?`)) return;
    try {
      await catalog.deleteBrand(b.id);
      toast("success", "Marque supprimée.");
      setEditing(null);
      revalidator.revalidate();
    } catch (err) {
      toast("error", toApiError(err).message);
    }
  };

  return (
    <div>
      <PageHeader
        title="Marques"
        description="Les logos de marque ne sont affichés que si vous disposez de leurs fichiers officiels."
        actions={writable && <Button variant="primary" onClick={() => { setError(null); setEditing(blank); }}>Nouvelle marque</Button>}
      />
      <div className="border-trait bg-blanc overflow-x-auto rounded-xs border">
        {loaderData.items.length === 0 ? (
          <EmptyState title="Aucune marque" body="Ajoutez les maisons que vous vendez : Lattafa, Ard Al Zaafaran…" />
        ) : (
          <table className="w-full min-w-[600px] text-sm">
            <thead className="border-trait text-encre-2 border-b text-[12px]">
              <tr>
                <th className="px-3 py-2.5 text-start font-semibold">Marque</th>
                <th className="px-3 py-2.5 text-start font-semibold">Pays</th>
                <th className="px-3 py-2.5 text-start font-semibold">Adresse</th>
                <th className="px-3 py-2.5 text-end font-semibold">Produits</th>
                <th className="px-3 py-2.5 text-start font-semibold">État</th>
              </tr>
            </thead>
            <tbody className="divide-trait divide-y">
              {loaderData.items.map((b) => (
                <tr key={b.id} className="hover:bg-papier">
                  <td className="px-3 py-2">
                    <button type="button" className="font-semibold hover:underline" onClick={() => { setError(null); setEditing(b); }}>{b.name}</button>
                  </td>
                  <td className="text-encre-2 px-3 py-2">{b.country ?? "—"}</td>
                  <td className="num text-encre-2 px-3 py-2">/marques/{b.slug}</td>
                  <td className="num px-3 py-2 text-end">{b._count?.products ?? 0}</td>
                  <td className="px-3 py-2">{b.isActive ? <Badge tone="success">Visible</Badge> : <Badge>Masquée</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Sheet
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing?.id ? `Modifier « ${editing.name} »` : "Nouvelle marque"}
        footer={writable && editing && (
          <>
            {editing.id && <Button variant="danger" className="me-auto" onClick={() => remove(editing as Brand)}>Supprimer</Button>}
            <Button onClick={() => setEditing(null)}>Annuler</Button>
            <Button variant="primary" busy={busy} onClick={save}>Enregistrer</Button>
          </>
        )}
      >
        {editing && (
          <fieldset disabled={!writable} className="grid gap-4">
            {error && <ErrorNote>{error}</ErrorNote>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nom" required>{(id) => <Input id={id} value={editing.name ?? ""} onChange={(e) => set({ name: e.target.value })} />}</Field>
              <Field label="Pays">{(id) => <Input id={id} value={editing.country ?? ""} onChange={(e) => set({ country: n(e.target.value) })} />}</Field>
            </div>
            <Field label="Présentation (français)">{(id) => <Textarea id={id} rows={3} value={editing.descriptionFr ?? ""} onChange={(e) => set({ descriptionFr: n(e.target.value) })} />}</Field>
            <Field label="Présentation (arabe)">{(id) => <Textarea id={id} rows={3} dir="rtl" lang="ar" value={editing.descriptionAr ?? ""} onChange={(e) => set({ descriptionAr: n(e.target.value) })} />}</Field>
            <div className="grid gap-4 sm:grid-cols-2">
              {editing.id && <Field label="Adresse" hint="Changer l’adresse redirige l’ancienne.">{(id) => <Input id={id} className="num" value={editing.slug ?? ""} onChange={(e) => set({ slug: e.target.value.toLowerCase() })} />}</Field>}
              <Field label="Ordre d’affichage">{(id) => <Input id={id} type="number" min={0} className="num" value={editing.sort ?? 0} onChange={(e) => set({ sort: Number(e.target.value) })} />}</Field>
            </div>
            <Check label="Visible dans la boutique" checked={editing.isActive ?? true} onChange={(e) => set({ isActive: e.target.checked })} />
            {editing.id && (
              <div className="grid gap-2">
                <span className="text-[13px] font-semibold">Logo officiel</span>
                <div className="flex items-center gap-4">
                  <span className="border-trait bg-papier grid h-16 w-32 place-items-center overflow-hidden rounded-xs border">{editing.logoUrl ? <img src={editing.logoUrl} alt="" className="max-h-full max-w-full object-contain" /> : <span className="text-encre-2 text-xs">Aucun</span>}</span>
                  <input ref={fileRef} type="file" accept="image/png,image/webp,image/avif,image/jpeg" hidden onChange={(e) => upload(e.target.files?.[0])} />
                  <Button size="sm" onClick={() => fileRef.current?.click()}>{editing.logoUrl ? "Remplacer" : "Ajouter le logo"}</Button>
                </div>
              </div>
            )}
          </fieldset>
        )}
      </Sheet>
    </div>
  );
}
