import { useState } from "react";
import { useRevalidator } from "react-router";
import type { Route } from "./+types/attributes";
import { catalog, toApiError } from "~/services/admin";
import type { Attribute, AttributeValue } from "~/types/admin";
import { Badge, Button, Check, ErrorNote, Field, Input, PageHeader, Panel, Select, Sheet, useToast } from "~/components/admin/ui";
import { useCan } from "./layout";

export async function clientLoader() {
  return { items: await catalog.attributes() };
}

type AttrDraft = Partial<Attribute>;
type ValueDraft = Partial<AttributeValue> & { attributeId: string };

export default function Attributes({ loaderData }: Route.ComponentProps) {
  const writable = useCan()("catalog:write");
  const toast = useToast();
  const revalidator = useRevalidator();
  const [attr, setAttr] = useState<AttrDraft | null>(null);
  const [value, setValue] = useState<ValueDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<unknown>, done: string, close: () => void) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      toast("success", done);
      close();
      revalidator.revalidate();
    } catch (err) {
      const e = toApiError(err);
      setError(e.details?.map((d) => d.message).join(" · ") || e.message);
    } finally {
      setBusy(false);
    }
  };
  const del = async (label: string, fn: () => Promise<unknown>, close: () => void) => {
    if (!window.confirm(`Supprimer « ${label} » ?`)) return;
    try {
      await fn();
      close();
      revalidator.revalidate();
    } catch (err) {
      toast("error", toApiError(err).message);
    }
  };

  return (
    <div>
      <PageHeader
        title="Attributs"
        description="Famille olfactive, saison, occasion, tenue, sillage… Les attributs « filtrables » apparaissent dans les filtres de la boutique."
        actions={writable && <Button variant="primary" onClick={() => { setError(null); setAttr({ nameFr: "", nameAr: "", type: "MULTI", isFilterable: true, sort: loaderData.items.length + 1 }); }}>Nouvel attribut</Button>}
      />
      <div className="grid gap-4">
        {loaderData.items.map((a) => (
          <Panel
            key={a.id}
            title={a.nameFr}
            description={<span><span dir="rtl" lang="ar">{a.nameAr}</span> · {a.type === "SINGLE" ? "un seul choix" : "plusieurs choix"}{a.isFilterable ? " · filtrable" : ""}</span>}
            actions={writable && (
              <div className="flex gap-2">
                <Button size="sm" variant="ghost" onClick={() => { setError(null); setAttr(a); }}>Modifier</Button>
                <Button size="sm" onClick={() => { setError(null); setValue({ attributeId: a.id, labelFr: "", labelAr: "", sort: a.values.length + 1 }); }}>Ajouter une valeur</Button>
              </div>
            )}
          >
            {a.values.length === 0 ? (
              <p className="text-encre-2 text-sm">Aucune valeur.</p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {a.values.map((v) => (
                  <li key={v.id}>
                    <button
                      type="button"
                      disabled={!writable}
                      onClick={() => { setError(null); setValue({ ...v, attributeId: a.id }); }}
                      className="border-trait-fort bg-blanc enabled:hover:border-encre inline-flex h-8 items-center gap-2 rounded-xs border px-3 text-[13px]"
                    >
                      {v.labelFr}
                      <span className="text-encre-2" dir="rtl" lang="ar">{v.labelAr}</span>
                      {(v._count?.products ?? 0) > 0 && <Badge>{v._count?.products}</Badge>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        ))}
      </div>

      <Sheet
        open={attr !== null}
        onClose={() => setAttr(null)}
        title={attr?.id ? `Modifier « ${attr.nameFr} »` : "Nouvel attribut"}
        footer={attr && (
          <>
            {attr.id && <Button variant="danger" className="me-auto" onClick={() => del(attr.nameFr ?? "", () => catalog.deleteAttribute(attr.id as string), () => setAttr(null))}>Supprimer</Button>}
            <Button onClick={() => setAttr(null)}>Annuler</Button>
            <Button
              variant="primary"
              busy={busy}
              onClick={() => run(() => { const { id, values: _v, ...body } = attr; return catalog.saveAttribute(body, id); }, "Attribut enregistré.", () => setAttr(null))}
            >
              Enregistrer
            </Button>
          </>
        )}
      >
        {attr && (
          <div className="grid gap-4">
            {error && <ErrorNote>{error}</ErrorNote>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nom (français)" required>{(id) => <Input id={id} value={attr.nameFr ?? ""} onChange={(e) => setAttr({ ...attr, nameFr: e.target.value })} />}</Field>
              <Field label="Nom (arabe)" required>{(id) => <Input id={id} dir="rtl" lang="ar" value={attr.nameAr ?? ""} onChange={(e) => setAttr({ ...attr, nameAr: e.target.value })} />}</Field>
              <Field label="Type de choix">
                {(id) => <Select id={id} value={attr.type} onChange={(e) => setAttr({ ...attr, type: e.target.value as Attribute["type"] })}><option value="MULTI">Plusieurs valeurs</option><option value="SINGLE">Une seule valeur</option></Select>}
              </Field>
              <Field label="Ordre">{(id) => <Input id={id} type="number" min={0} className="num" value={attr.sort ?? 0} onChange={(e) => setAttr({ ...attr, sort: Number(e.target.value) })} />}</Field>
            </div>
            <Check label="Proposer comme filtre dans la boutique" checked={attr.isFilterable ?? true} onChange={(e) => setAttr({ ...attr, isFilterable: e.target.checked })} />
          </div>
        )}
      </Sheet>

      <Sheet
        open={value !== null}
        onClose={() => setValue(null)}
        title={value?.id ? `Modifier « ${value.labelFr} »` : "Nouvelle valeur"}
        footer={value && (
          <>
            {value.id && <Button variant="danger" className="me-auto" onClick={() => del(value.labelFr ?? "", () => catalog.deleteValue(value.id as string), () => setValue(null))}>Supprimer</Button>}
            <Button onClick={() => setValue(null)}>Annuler</Button>
            <Button
              variant="primary"
              busy={busy}
              onClick={() => run(() => { const { id, attributeId, _count: _c, ...body } = value; return catalog.saveValue(attributeId, body, id); }, "Valeur enregistrée.", () => setValue(null))}
            >
              Enregistrer
            </Button>
          </>
        )}
      >
        {value && (
          <div className="grid gap-4">
            {error && <ErrorNote>{error}</ErrorNote>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Libellé (français)" required>{(id) => <Input id={id} value={value.labelFr ?? ""} onChange={(e) => setValue({ ...value, labelFr: e.target.value })} />}</Field>
              <Field label="Libellé (arabe)" required>{(id) => <Input id={id} dir="rtl" lang="ar" value={value.labelAr ?? ""} onChange={(e) => setValue({ ...value, labelAr: e.target.value })} />}</Field>
              <Field label="Ordre">{(id) => <Input id={id} type="number" min={0} className="num" value={value.sort ?? 0} onChange={(e) => setValue({ ...value, sort: Number(e.target.value) })} />}</Field>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}
