import { Fragment, useState } from "react";
import { Link, useSearchParams } from "react-router";
import type { Route } from "./+types/activity";
import { users } from "~/services/admin";
import { AUDIT_FAMILIES, auditActionLabel, formatDateTime } from "~/components/admin/labels";
import { Button, EmptyState, Input, PageHeader, Select, cx } from "~/components/admin/ui";
import { formatDA } from "~/lib/format";
import type { AuditEntry } from "~/types/admin";

export const meta: Route.MetaFunction = () => [{ title: "Journal d’activité — Amir Parfume" }];

const FILTERS = ["userId", "action", "from", "to", "page"] as const;

/** Every admin write, newest first (SECURITY.md). Customer data never appears here (D-040). */
export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const url = new URL(request.url);
  const params = Object.fromEntries(FILTERS.map((k) => [k, url.searchParams.get(k) || undefined]));
  const [log, staff] = await Promise.all([users.audit({ ...params, pageSize: 50 }), users.list()]);
  return { log, staff };
}

/** Where an entry's target can be opened, when it still has a page of its own. */
function targetLink(e: AuditEntry): string | null {
  if (!e.entityId || /^(auth|owner)\./.test(e.action)) return null;
  switch (e.entity) {
    case "Order": return `/admin/commandes/${e.entityId}`;
    case "Product": return `/admin/produits/${e.entityId}`;
    case "Page": return `/admin/pages/${e.entityId}`;
    case "User": return "/admin/utilisateurs";
    case "Wilaya": return "/admin/livraison";
    case "Category": return "/admin/categories";
    case "Brand": return "/admin/marques";
    case "Attribute": case "AttributeValue": return "/admin/attributs";
    case "Note": return "/admin/notes";
    case "Variant": return "/admin/stock";
    default: return null;
  }
}

/** Field names as they read in the forms; amounts (…Da) shown in dinars. */
const FIELDS: Record<string, string> = {
  priceDa: "Prix", compareAtDa: "Prix barré", totalDa: "Total", subtotalDa: "Sous-total", deliveryFeeDa: "Frais de livraison", lines: "Lignes", count: "Nombre",
  nameFr: "Nom (FR)", nameAr: "Nom (AR)", name: "Nom", slug: "Adresse", status: "Statut", role: "Rôle", isActive: "Actif", username: "Identifiant",
  number: "N° de commande", reason: "Motif", quantity: "Quantité", delta: "Écart", codes: "Wilayas", homeFeeDa: "Domicile", deskFeeDa: "Stop-desk", homeDa: "Domicile", deskDa: "Stop-desk",
  filters: "Filtres", ids: "Produits", adjust: "Ajustement", set: "Nouvelle valeur", qty: "Quantités", phone: "Téléphone", note: "Note", cancelReason: "Motif d’annulation", lowStockThreshold: "Seuil de stock bas",
};
const shown = (v: unknown, key = "") =>
  v === null || v === undefined || v === ""
    ? "vide"
    : typeof v === "number" && key.endsWith("Da") ? formatDA(v)
    : typeof v === "boolean" ? (v ? "oui" : "non")
    : typeof v === "string" ? v
    : JSON.stringify(v);
/** No account left behind the entry: a background job, or an account deleted since. */
const nobody = (action: string) => (/^(auth|user)\./.test(action) ? "Compte supprimé" : "Système");
/** Lists that happen to hold two items are not a before → after pair. */
const LISTS = new Set(["codes", "ids"]);
const isChange = (v: unknown, key: string): v is [unknown, unknown] => Array.isArray(v) && v.length === 2 && !LISTS.has(key);
/** One level of nesting ({ homeDa: 50 }, { "EDP 100 ml": [1, 2] }) as readable text. */
const nested = (v: unknown) =>
  v && typeof v === "object" && !Array.isArray(v)
    ? Object.entries(v as Record<string, unknown>).map(([k, x]) => `${FIELDS[k] ?? k} : ${isChange(x, k) ? `${shown(x[0], k)} → ${shown(x[1], k)}` : shown(x, k)}`).join(" · ")
    : null;

/** { field: [before, after] } as "before → after"; anything else as key: value. */
function Diff({ diff }: { diff: unknown }) {
  if (!diff || typeof diff !== "object" || Array.isArray(diff)) return <p className="text-encre-2">Pas de détail enregistré.</p>;
  const entries = Object.entries(diff as Record<string, unknown>);
  if (!entries.length) return <p className="text-encre-2">Pas de détail enregistré.</p>;
  return (
    <dl className="grid grid-cols-[minmax(8rem,auto)_1fr] gap-x-4 gap-y-1">
      {entries.map(([k, v]) => (
        <Fragment key={k}>
          <dt className="text-encre-2 font-semibold">{FIELDS[k] ?? k}</dt>
          <dd className="min-w-0 break-words">
            {isChange(v, k) ? (
              <>
                <span className="text-encre-2 line-through decoration-trait-fort">{shown(v[0], k)}</span> <span aria-label="devient">→</span> <span>{shown(v[1], k)}</span>
              </>
            ) : (
              nested(v) ?? (Array.isArray(v) ? v.map((x) => shown(x)).join(", ") : shown(v, k))
            )}
          </dd>
        </Fragment>
      ))}
    </dl>
  );
}

export default function Activity({ loaderData }: Route.ComponentProps) {
  const { log, staff } = loaderData;
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState<string | null>(null);
  const setParam = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    if (k !== "page") next.delete("page");
    setParams(next, { preventScrollReset: true });
  };
  const filtered = FILTERS.some((k) => k !== "page" && params.get(k));
  const page = log.page;

  return (
    <div>
      <PageHeader title="Journal d’activité" description="Qui a fait quoi dans l’administration, du plus récent au plus ancien. Les données des clients n’y figurent pas." />

      <div className="mb-4 flex flex-wrap items-end gap-2">
        <Select aria-label="Personne" value={params.get("userId") ?? ""} onChange={(e) => setParam("userId", e.target.value)} className="sm:w-52">
          <option value="">Toute l’équipe</option>
          {staff.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </Select>
        <Select aria-label="Domaine" value={params.get("action") ?? ""} onChange={(e) => setParam("action", e.target.value)} className="sm:w-52">
          <option value="">Tous les domaines</option>
          {AUDIT_FAMILIES.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
        </Select>
        <Input type="date" aria-label="Du" value={params.get("from") ?? ""} onChange={(e) => setParam("from", e.target.value)} className="num w-40" />
        <Input type="date" aria-label="Au" value={params.get("to") ?? ""} onChange={(e) => setParam("to", e.target.value)} className="num w-40" />
        {filtered && <Button variant="ghost" onClick={() => setParams(new URLSearchParams(), { preventScrollReset: true })}>Effacer les filtres</Button>}
      </div>

      <div className="border-trait bg-blanc rounded-xs border">
        {log.items.length === 0 ? (
          <EmptyState title={filtered ? "Aucune action pour ces filtres" : "Aucune activité pour l’instant"} body={filtered ? "Élargissez la période ou choisissez une autre personne." : undefined} />
        ) : (
          <ol className="divide-trait divide-y text-sm">
            {log.items.map((e) => {
              const to = targetLink(e);
              const expanded = open === e.id;
              return (
                <li key={e.id} className="px-4 py-2.5">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <time dateTime={e.createdAt} className="text-encre-2 num w-36 shrink-0 text-xs">{formatDateTime(e.createdAt)}</time>
                    <p className="min-w-0 flex-1">
                      <strong>{e.user?.name ?? nobody(e.action)}</strong> {auditActionLabel(e.action)}
                      {to && (
                        <>
                          {" · "}
                          <Link to={to} className="text-or-fonce font-semibold">Ouvrir</Link>
                        </>
                      )}
                    </p>
                    <button
                      type="button"
                      aria-expanded={expanded}
                      onClick={() => setOpen(expanded ? null : e.id)}
                      className={cx("text-encre-2 hover:text-encre text-xs underline", !e.diff && "invisible")}
                    >
                      {expanded ? "Masquer le détail" : "Détail"}
                    </button>
                  </div>
                  {expanded && (
                    <div className="bg-papier mt-2 rounded-xs px-3 py-2.5 text-[13px] sm:ms-39">
                      <Diff diff={e.diff} />
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {log.pages > 1 && (
        <nav aria-label="Pagination" className="mt-4 flex items-center justify-between gap-4 text-sm">
          <Button size="sm" disabled={page <= 1} onClick={() => setParam("page", String(page - 1))}>Plus récentes</Button>
          <span className="text-encre-2 num">Page {page} sur {log.pages} · {log.total} actions</span>
          <Button size="sm" disabled={page >= log.pages} onClick={() => setParam("page", String(page + 1))}>Plus anciennes</Button>
        </nav>
      )}
    </div>
  );
}
