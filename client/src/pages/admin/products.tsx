import { useState } from "react";
import { Form, Link, useNavigation, useRevalidator, useSearchParams } from "react-router";
import type { Route } from "./+types/products";
import { catalog, toApiError } from "~/services/admin";
import { formatDA } from "~/lib/format";
import { Badge, Button, EmptyState, Input, PageHeader, Select, useToast, cx, buttonClass } from "~/components/admin/ui";
import { GENDERS, STATUSES, formatDateTime } from "~/components/admin/labels";
import type { ProductRow } from "~/types/admin";
import { useCan } from "./layout";

const FILTERS = ["q", "status", "categoryId", "brandId", "gender", "lowStock", "sort", "page"] as const;

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const url = new URL(request.url);
  const params = Object.fromEntries(FILTERS.map((k) => [k, url.searchParams.get(k) || undefined]));
  const [list, categories, brands] = await Promise.all([catalog.products({ ...params, pageSize: 25 }), catalog.categories(), catalog.brands()]);
  return { list, categories, brands };
}

const priceRange = (p: ProductRow) => {
  const prices = p.variants.filter((v) => v.isActive).map((v) => v.priceDa);
  if (!prices.length) return "—";
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return min === max ? formatDA(min) : `${formatDA(min)} – ${formatDA(max)}`;
};

const BULK_ACTIONS: { value: string; label: string }[] = [
  { value: "activate", label: "Mettre en ligne" },
  { value: "draft", label: "Repasser en brouillon" },
  { value: "archive", label: "Archiver" },
  { value: "flagNew", label: "Marquer « Nouveauté »" },
  { value: "unflagNew", label: "Retirer « Nouveauté »" },
  { value: "flagBestSeller", label: "Marquer « Meilleure vente »" },
  { value: "unflagBestSeller", label: "Retirer « Meilleure vente »" },
  { value: "flagFeatured", label: "Mettre en avant (accueil)" },
  { value: "unflagFeatured", label: "Retirer de l’accueil" },
];

export default function Products({ loaderData }: Route.ComponentProps) {
  const { list, categories, brands } = loaderData;
  const [params, setParams] = useSearchParams();
  const can = useCan();
  const toast = useToast();
  const revalidator = useRevalidator();
  const navigation = useNavigation();
  // Selection belongs to the list it was made on: a new page or filter starts empty.
  const [selection, setSelection] = useState<{ list: unknown; ids: Set<string> }>({ list, ids: new Set() });
  const selected = selection.list === list ? selection.ids : new Set<string>();
  const setSelected = (next: Set<string> | ((s: Set<string>) => Set<string>)) =>
    setSelection({ list, ids: typeof next === "function" ? next(selected) : next });
  const [action, setAction] = useState("");
  const [busy, setBusy] = useState(false);
  const writable = can("catalog:write");


  const setParam = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    if (k !== "page") next.delete("page");
    setParams(next, { preventScrollReset: true });
  };
  const allOnPage = list.items.length > 0 && list.items.every((p) => selected.has(p.id));
  const toggleAll = () => setSelected(allOnPage ? new Set() : new Set(list.items.map((p) => p.id)));
  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const runBulk = async () => {
    if (!action || selected.size === 0) return;
    setBusy(true);
    try {
      const { updated } = await catalog.bulk([...selected], action);
      toast("success", `${updated} produit(s) mis à jour.`);
      setAction("");
      revalidator.revalidate();
    } catch (err) {
      toast("error", toApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const loading = navigation.state === "loading" && navigation.location.pathname === "/admin/produits";
  const filtered = FILTERS.some((k) => k !== "page" && k !== "sort" && params.get(k));

  return (
    <div>
      <PageHeader
        title="Produits"
        description={<span className="num">{list.total} produit(s){filtered ? " correspondant aux filtres" : ""}</span>}
        actions={writable && <Link to="/admin/produits/nouveau" className={buttonClass("primary")}>Nouveau produit</Link>}
      />

      <Form role="search" className="mb-4 grid gap-2 sm:grid-cols-[minmax(220px,2fr)_repeat(5,minmax(0,1fr))]" onSubmit={(e) => { e.preventDefault(); setParam("q", String(new FormData(e.currentTarget).get("q") ?? "").trim()); }}>
        <Input name="q" type="search" placeholder="Nom, marque, SKU ou code-barres" defaultValue={params.get("q") ?? ""} aria-label="Rechercher" />
        <Select aria-label="Statut" value={params.get("status") ?? ""} onChange={(e) => setParam("status", e.target.value)}>
          <option value="">Tous statuts</option>
          {Object.entries(STATUSES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
        <Select aria-label="Catégorie" value={params.get("categoryId") ?? ""} onChange={(e) => setParam("categoryId", e.target.value)}>
          <option value="">Toutes catégories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.nameFr}</option>)}
        </Select>
        <Select aria-label="Marque" value={params.get("brandId") ?? ""} onChange={(e) => setParam("brandId", e.target.value)}>
          <option value="">Toutes marques</option>
          {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </Select>
        <Select aria-label="Genre" value={params.get("gender") ?? ""} onChange={(e) => setParam("gender", e.target.value)}>
          <option value="">Tous genres</option>
          {Object.entries(GENDERS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
        <Select aria-label="Tri" value={params.get("sort") ?? "updated"} onChange={(e) => setParam("sort", e.target.value)}>
          <option value="updated">Modifiés récemment</option>
          <option value="created">Créés récemment</option>
          <option value="name">Nom A → Z</option>
        </Select>
      </Form>

      {writable && selected.size > 0 && (
        <div className="bg-accent-fond border-accent/30 text-encre mb-3 flex flex-wrap items-center gap-3 rounded-xs border px-4 py-2.5 text-sm" role="region" aria-label="Actions groupées">
          <span className="num font-semibold">{selected.size} sélectionné(s)</span>
          <select value={action} onChange={(e) => setAction(e.target.value)} className="border-trait-fort bg-nacre text-encre h-8 rounded-xs border px-2 text-sm" aria-label="Action">
            <option value="">Choisir une action…</option>
            {BULK_ACTIONS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
          </select>
          <Button size="sm" variant="secondary" onClick={runBulk} busy={busy} disabled={!action}>Appliquer</Button>
          <button type="button" className="text-encre-2 hover:text-encre ms-auto min-h-8 text-xs underline" onClick={() => setSelected(new Set())}>Annuler la sélection</button>
        </div>
      )}

      <div className={cx("border-trait bg-nacre overflow-x-auto rounded-xs border transition-opacity", loading && "opacity-60")}>
        {list.items.length === 0 ? (
          <EmptyState
            title={filtered ? "Aucun produit ne correspond à ces filtres" : "Aucun produit pour l’instant"}
            body={filtered ? "Élargissez la recherche ou retirez un filtre." : "Créez votre premier parfum : nom, marque, contenances et prix suffisent pour commencer."}
            action={filtered ? <Button onClick={() => setParams(new URLSearchParams())}>Effacer les filtres</Button> : writable && <Link to="/admin/produits/nouveau" className="text-accent font-semibold">Créer un produit</Link>}
          />
        ) : (
          <table className="w-full min-w-215 text-sm">
            <thead className="border-trait text-encre-2 border-b text-start text-xs">
              <tr>
                {writable && <th className="w-10 px-3 py-2.5"><input type="checkbox" className="accent-accent size-4" checked={allOnPage} onChange={toggleAll} aria-label="Tout sélectionner" /></th>}
                <th className="px-3 py-2.5 text-start font-semibold">Produit</th>
                <th className="px-3 py-2.5 text-start font-semibold">Catégorie</th>
                <th className="px-3 py-2.5 text-start font-semibold">Contenances</th>
                <th className="px-3 py-2.5 text-end font-semibold">Prix</th>
                <th className="px-3 py-2.5 text-end font-semibold">Stock dispo</th>
                <th className="px-3 py-2.5 text-start font-semibold">Statut</th>
                <th className="px-3 py-2.5 text-start font-semibold">Modifié</th>
              </tr>
            </thead>
            <tbody className="divide-trait divide-y">
              {list.items.map((p) => {
                const avail = p.variants.filter((v) => v.isActive).reduce((s, v) => s + v.stock - v.reserved, 0);
                const low = p.variants.some((v) => v.isActive && v.stock - v.reserved <= v.lowStockThreshold);
                return (
                  <tr key={p.id} className={cx("hover:bg-papier", selected.has(p.id) && "bg-accent-fond")}>
                    {writable && <td className="px-3 py-2"><input type="checkbox" className="accent-accent size-4" checked={selected.has(p.id)} onChange={() => toggle(p.id)} aria-label={`Sélectionner ${p.nameFr}`} /></td>}
                    <td className="px-3 py-2">
                      <Link to={`/admin/produits/${p.id}`} className="flex items-center gap-3 no-underline">
                        <span className="bg-poudre size-11 shrink-0 overflow-hidden rounded-xs">
                          {p.images[0] && <img src={p.images[0].url} alt="" width={44} height={44} loading="lazy" className="size-full object-cover" />}
                        </span>
                        <span>
                          <span className="text-encre-2 block text-micro font-semibold">{p.brand.name}</span>
                          <span className="font-semibold hover:underline">{p.nameFr}</span>
                          <span className="ms-2 inline-flex gap-1 align-middle">
                            {p.isNew && <Badge>Nouveau</Badge>}
                            {p.isBestSeller && <Badge>Best-seller</Badge>}
                            {p.isFeatured && <Badge tone="info">Accueil</Badge>}
                          </span>
                        </span>
                      </Link>
                    </td>
                    <td className="text-encre-2 px-3 py-2">{p.category.nameFr} · {GENDERS[p.gender]}</td>
                    <td className="num text-encre-2 px-3 py-2">{p.variants.filter((v) => v.isActive).map((v) => `${v.size} ${v.sizeUnit === "G" ? "g" : "ml"}`).join(" · ") || "—"}</td>
                    <td className="num px-3 py-2 text-end whitespace-nowrap">{priceRange(p)}</td>
                    <td className={cx("num px-3 py-2 text-end font-semibold", low && "text-alerte")}>{avail}</td>
                    <td className="px-3 py-2"><Badge tone={p.status === "ACTIVE" ? "success" : p.status === "DRAFT" ? "warning" : "neutral"}>{STATUSES[p.status]}</Badge></td>
                    <td className="text-encre-2 px-3 py-2 text-xs whitespace-nowrap">{formatDateTime(p.updatedAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {list.pages > 1 && (
        <nav aria-label="Pagination" className="mt-4 flex items-center justify-between text-sm">
          <span className="num text-encre-2">Page {list.page} sur {list.pages}</span>
          <div className="flex gap-2">
            <Button size="sm" disabled={list.page <= 1} onClick={() => setParam("page", String(list.page - 1))}>Précédente</Button>
            <Button size="sm" disabled={list.page >= list.pages} onClick={() => setParam("page", String(list.page + 1))}>Suivante</Button>
          </div>
        </nav>
      )}
    </div>
  );
}
