import { useMemo, useState, type FormEvent } from "react";
import { useRevalidator } from "react-router";
import type { Route } from "./+types/notes";
import { catalog, toApiError } from "~/services/admin";
import type { Note } from "~/types/admin";
import { Button, ErrorNote, Field, Input, PageHeader, Panel, useToast } from "~/components/admin/ui";
import { useCan } from "./layout";

export async function clientLoader() {
  return { items: await catalog.notes() };
}

export default function Notes({ loaderData }: Route.ComponentProps) {
  const writable = useCan()("catalog:write");
  const toast = useToast();
  const revalidator = useRevalidator();
  const [q, setQ] = useState("");
  const [fr, setFr] = useState("");
  const [ar, setAr] = useState("");
  const [editing, setEditing] = useState<Note | null>(null);
  const [error, setError] = useState<string | null>(null);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? loaderData.items.filter((n) => n.nameFr.toLowerCase().includes(s) || n.nameAr.includes(q.trim())) : loaderData.items;
  }, [q, loaderData.items]);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await catalog.saveNote({ nameFr: fr.trim(), nameAr: ar.trim() });
      setFr(""); setAr("");
      toast("success", "Note ajoutée.");
      revalidator.revalidate();
    } catch (err) {
      setError(toApiError(err).message);
    }
  };
  const saveEdit = async () => {
    if (!editing) return;
    try {
      await catalog.saveNote({ nameFr: editing.nameFr, nameAr: editing.nameAr }, editing.id);
      setEditing(null);
      revalidator.revalidate();
    } catch (err) {
      toast("error", toApiError(err).message);
    }
  };
  const remove = async (n: Note) => {
    if (!window.confirm(`Supprimer la note « ${n.nameFr} » ?`)) return;
    try {
      await catalog.deleteNote(n.id);
      revalidator.revalidate();
    } catch (err) {
      toast("error", toApiError(err).message);
    }
  };

  return (
    <div className="max-w-4xl">
      <PageHeader title="Notes olfactives" description={<span className="num">{loaderData.items.length} notes dans la bibliothèque, utilisées pour les pyramides de tête, cœur et fond.</span>} />
      {writable && (
        <Panel title="Ajouter une note" className="mb-6">
          <form onSubmit={add} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <Field label="Nom (français)">{(id) => <Input id={id} value={fr} onChange={(e) => setFr(e.target.value)} />}</Field>
            <Field label="Nom (arabe)">{(id) => <Input id={id} dir="rtl" lang="ar" value={ar} onChange={(e) => setAr(e.target.value)} />}</Field>
            <Button type="submit" variant="primary" disabled={!fr.trim() || !ar.trim()}>Ajouter</Button>
            {error && <div className="sm:col-span-3"><ErrorNote>{error}</ErrorNote></div>}
          </form>
        </Panel>
      )}
      <Input type="search" placeholder="Rechercher une note" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Rechercher une note" className="mb-3 max-w-sm" />
      <div className="border-trait bg-nacre rounded-xs border">
        <ul className="divide-trait divide-y">
          {shown.map((n) =>
            editing?.id === n.id ? (
              <li key={n.id} className="grid items-center gap-2 px-4 py-2 sm:grid-cols-[1fr_1fr_auto]">
                <Input value={editing.nameFr} onChange={(e) => setEditing({ ...editing, nameFr: e.target.value })} aria-label="Nom français" className="h-9" />
                <Input dir="rtl" lang="ar" value={editing.nameAr} onChange={(e) => setEditing({ ...editing, nameAr: e.target.value })} aria-label="Nom arabe" className="h-9" />
                <div className="flex gap-2"><Button size="sm" onClick={() => setEditing(null)}>Annuler</Button><Button size="sm" variant="primary" onClick={saveEdit}>Enregistrer</Button></div>
              </li>
            ) : (
              <li key={n.id} className="grid items-center gap-2 px-4 py-2.5 text-sm sm:grid-cols-[1fr_1fr_80px_auto]">
                <span className="font-semibold">{n.nameFr}</span>
                <span dir="rtl" lang="ar" className="text-start">{n.nameAr}</span>
                <span className="num text-encre-2 text-xs">{n._count?.products ?? 0} produit(s)</span>
                {writable && (
                  <span className="flex gap-1">
                    <Button size="sm" variant="ghost" onClick={() => setEditing(n)}>Modifier</Button>
                    <Button size="sm" variant="ghost" className="hover:text-alerte" onClick={() => remove(n)}>Supprimer</Button>
                  </span>
                )}
              </li>
            ),
          )}
          {shown.length === 0 && <li className="text-encre-2 px-4 py-6 text-sm">Aucune note ne correspond.</li>}
        </ul>
      </div>
    </div>
  );
}
