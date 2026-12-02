import { useState } from "react";
import { Link } from "react-router";
import type { Route } from "./+types/stock-import";
import { catalog, stock, toApiError } from "~/services/admin";
import { Badge, Button, ErrorNote, PageHeader, Panel, useToast } from "~/components/admin/ui";
import type { ImportReport } from "~/types/admin";

export const meta: Route.MetaFunction = () => [{ title: "Importer des produits — Amir Parfume" }];

export async function clientLoader() {
  return { categories: await catalog.categories() };
}

const HEADER = ["marque", "nom", "nom_ar", "categorie", "genre", "concentration", "contenance", "unite", "prix", "prix_barre", "stock", "seuil", "codes_barres", "inspire_de", "description", "description_ar", "statut"];
const EXAMPLE = [
  ["Lattafa", "Khamrah", "خمرة", "orientaux", "mixte", "EDP", "100", "ml", "6900", "", "5", "2", "6291108730515", "", "Cannelle, datte et praline.", "", "brouillon"],
  ["Lattafa", "Khamrah", "", "orientaux", "mixte", "EDP", "10", "ml", "1200", "", "8", "", "", "", "", "", ""],
];

/** Template in the format French Excel opens directly: UTF-8 with BOM, semicolons. */
function downloadTemplate() {
  const csv = `\uFEFF${[HEADER, ...EXAMPLE].map((r) => r.join(";")).join("\r\n")}\r\n`;
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: "modele-import-produits.csv" });
  a.click();
  URL.revokeObjectURL(url);
}

export default function StockImport({ loaderData }: Route.ComponentProps) {
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [busy, setBusy] = useState<"check" | "import" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (dryRun: boolean) => {
    if (!file) return;
    setBusy(dryRun ? "check" : "import");
    setError(null);
    try {
      const r = await stock.import(file, dryRun);
      setReport(r);
      if (r.committed) toast("success", `${r.created} produit(s) créé(s).`);
    } catch (err) {
      setError(toApiError(err).message);
    } finally {
      setBusy(null);
    }
  };
  const toCreate = report?.products.filter((p) => p.action === "create") ?? [];
  const canImport = report && !report.committed && report.errors.length === 0 && toCreate.length > 0;

  return (
    <div className="max-w-4xl">
      <PageHeader title="Importer des produits" description="Un fichier CSV, une ligne par contenance. Rien n’est écrit avant la vérification." />
      <div className="grid gap-5">
        <Panel title="1. Préparer le fichier">
          <div className="grid gap-3 text-sm">
            <p>
              Les lignes qui ont la même <strong>marque</strong> et le même <strong>nom</strong> forment un seul produit avec plusieurs contenances. Colonnes obligatoires :
              marque, nom, categorie, genre, contenance, prix. Les marques absentes sont créées ; les catégories doivent exister.
            </p>
            <ul className="text-encre-2 grid gap-1 text-xs">
              <li><strong className="text-encre">categorie</strong> : {loaderData.categories.map((c) => c.slug).join(", ")}</li>
              <li><strong className="text-encre">genre</strong> : homme, femme ou mixte · <strong className="text-encre">unite</strong> : ml ou g (vide = ml)</li>
              <li><strong className="text-encre">concentration</strong> : EDP, EDT, Extrait, Parfum, EDC, Huile, Brume, ou vide (bakhoor)</li>
              <li><strong className="text-encre">prix, stock</strong> : nombres entiers en DA · <strong className="text-encre">codes_barres</strong> : séparés par un espace</li>
              <li><strong className="text-encre">statut</strong> : brouillon (par défaut) ou en ligne · un produit déjà au catalogue est ignoré, jamais écrasé</li>
            </ul>
            <div><Button onClick={downloadTemplate}>Télécharger le modèle</Button></div>
          </div>
        </Panel>

        <Panel title="2. Vérifier puis importer">
          <div className="grid gap-4">
            <label className="grid gap-1.5 text-sm">
              <span className="text-[13px] font-semibold">Fichier CSV (1 Mo maximum)</span>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => {
                  setFile(e.target.files?.[0] ?? null);
                  setReport(null);
                }}
                className="file:border-trait-fort file:bg-blanc file:text-encre text-sm file:me-3 file:h-10 file:rounded-xs file:border file:px-4 file:font-semibold"
              />
            </label>
            {error && <ErrorNote>{error}</ErrorNote>}
            <div className="flex flex-wrap gap-2">
              <Button busy={busy === "check"} disabled={!file || !!busy} onClick={() => run(true)}>Vérifier le fichier</Button>
              <Button variant="primary" busy={busy === "import"} disabled={!canImport || !!busy} onClick={() => run(false)}>
                {canImport ? `Importer ${toCreate.length} produit(s)` : "Importer"}
              </Button>
            </div>
          </div>
        </Panel>

        {report && (
          <Panel
            title={report.committed ? "Import terminé" : report.errors.length ? "Corrigez le fichier" : "Prêt à importer"}
            description={
              <span className="num">
                {report.rows} ligne(s) lue(s) · {toCreate.length} produit(s) à créer · {report.products.length - toCreate.length} déjà au catalogue
                {report.newBrands.length ? ` · nouvelles marques : ${report.newBrands.join(", ")}` : ""}
              </span>
            }
          >
            {report.committed && (
              <p className="mb-4 text-sm">
                {report.created} produit(s) créé(s), stock initial enregistré comme réception.{" "}
                <Link to="/admin/produits?sort=created" className="text-or-fonce font-semibold">Voir les produits</Link>
              </p>
            )}
            {report.errors.length > 0 && (
              <ul className="border-alerte/30 bg-alerte-fond text-alerte mb-4 grid gap-1 rounded-xs border px-4 py-3 text-sm">
                {report.errors.map((e, i) => (
                  <li key={i}><span className="num font-semibold">Ligne {e.line}</span> : {e.message}</li>
                ))}
              </ul>
            )}
            {report.products.length > 0 && (
              <table className="w-full text-sm">
                <thead className="text-encre-2 text-xs">
                  <tr>
                    <th className="pb-2 text-start font-semibold">Produit</th>
                    <th className="pb-2 text-start font-semibold">Lignes</th>
                    <th className="pb-2 text-end font-semibold">Contenances</th>
                    <th className="pb-2 text-end font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-trait divide-y">
                  {report.products.map((p) => (
                    <tr key={`${p.brand}|${p.name}`}>
                      <td className="py-2">{p.brand} <strong>{p.name}</strong>{p.newBrand && <span className="ms-2"><Badge tone="warning">Nouvelle marque</Badge></span>}</td>
                      <td className="num text-encre-2 py-2">{p.lines.join(", ")}</td>
                      <td className="num py-2 text-end">{p.variants}</td>
                      <td className="py-2 text-end">{p.action === "create" ? <Badge tone={report.committed ? "success" : "dark"}>{report.committed ? "Créé" : "À créer"}</Badge> : <Badge>Déjà présent</Badge>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
        )}
      </div>
    </div>
  );
}
