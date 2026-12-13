import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import type { Route } from "./+types/product-import";
import { catalog, stock } from "~/services/admin";
import { Badge, Button, PageHeader, Spinner, buttonClass, useToast, NUM_COL, cx } from "~/components/admin/ui";
import type { ImportReport } from "~/types/admin";
import { Trans } from "react-i18next";
import { adminTitle, useAdminI18n } from "~/components/admin/i18n";
import { AdminIcon } from "~/components/admin/icons";
import { ImageDropTarget, ImageDropzone } from "~/components/admin/image-dropzone";
import { errorMessage } from "~/components/admin/form-errors";

export const meta: Route.MetaFunction = () => adminTitle("import.title");

export async function clientLoader() {
  return { categories: await catalog.categories() };
}

/** Columns of the model, in its order (server: TEMPLATE_HEADER); the model itself is built by the server. */
const COLUMNS = ["marque", "nom", "nom_ar", "categorie", "genre", "concentration", "contenance", "unite", "prix", "prix_barre", "stock", "seuil", "codes_barres", "inspire_de", "description", "description_ar", "statut"];
const REQUIRED = ["marque", "nom", "categorie", "genre", "contenance", "prix"];
const OPTIONAL = COLUMNS.filter((c) => !REQUIRED.includes(c));
/** French labels offered by the model's « concentration » list (short forms such as EDP are accepted too). */
const CONCENTRATIONS = ["Extrait de parfum", "Parfum", "Eau de parfum", "Eau de toilette", "Eau de cologne", "Huile parfumée", "Brume parfumée"];
const ACCEPT = ".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv";

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** File line numbers as short runs: [2, 4, 5, 6] → « 2, 4–6 ». */
function lineRuns(lines: number[]) {
  const sorted = [...lines].sort((a, b) => a - b);
  const runs: string[] = [];
  let start = sorted[0];
  sorted.forEach((n, i) => {
    const next = sorted[i + 1];
    if (next === n + 1) return;
    runs.push(n === start ? `${n}` : `${start}–${n}`);
    start = next;
  });
  return runs.join(", ");
}

/** Count strings have a « …One » twin for exactly one (both dictionaries keep the same keys, D-054). */
const one = (key: string, n: number) => (n === 1 ? `${key}One` : key);

/**
 * A column name or an accepted value: data the file must contain as written, so always a LTR run.
 * Required column names carry the control border, optional ones a hairline, values no border at all.
 */
const TOKEN = {
  required: "bg-nacre border-trait-fort text-encre font-semibold",
  optional: "bg-nacre border-trait text-encre font-medium",
  value: "bg-papier border-transparent text-encre",
} as const;
function Token({ children, kind = "value" }: { children: ReactNode; kind?: keyof typeof TOKEN }) {
  return (
    <bdi dir="ltr" className={cx("inline-block rounded-xs border px-1.5 py-px text-[12px] leading-snug whitespace-nowrap", TOKEN[kind])}>
      {children}
    </bdi>
  );
}

const Values = ({ list }: { list: string[] }) => (
  <span className="mt-1 flex flex-wrap gap-1">
    {list.map((v) => <Token key={v}>{v}</Token>)}
  </span>
);

export default function StockImport({ loaderData }: Route.ComponentProps) {
  const toast = useToast();
  const { t } = useAdminI18n();
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [busy, setBusy] = useState<"check" | "import" | null>(null);
  const [error, setError] = useState<{ message: string; dryRun: boolean } | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [reporting, setReporting] = useState(false);

  const downloadTemplate = async () => {
    setDownloading(true);
    try {
      saveBlob(await stock.template(), "modele-import-produits.xlsx");
    } catch {
      toast("error", t("import.templateError"));
    } finally {
      setDownloading(false);
    }
  };

  // The owner's own file back, with the errors in it: fixed in place, then dropped here again (D-093).
  const downloadReport = async () => {
    if (!file) return;
    setReporting(true);
    try {
      saveBlob(await stock.importReport(file), `${file.name.replace(/\.(xlsx|csv|txt)$/i, "")}-erreurs.xlsx`);
    } catch (err) {
      toast("error", errorMessage(err) || t("import.reportError"));
    } finally {
      setReporting(false);
    }
  };

  const run = async (f: File, dryRun: boolean) => {
    setBusy(dryRun ? "check" : "import");
    setError(null);
    try {
      const r = await stock.import(f, dryRun);
      setReport(r);
      if (r.committed) toast("success", t(one("import.created", r.created), { count: r.created }));
    } catch (err) {
      setError({ message: errorMessage(err), dryRun });
    } finally {
      setBusy(null);
    }
  };
  // Checking writes nothing, so it runs as soon as a file is chosen.
  const choose = (f: File | undefined) => {
    if (!f) return;
    setFile(f);
    setReport(null);
    void run(f, true);
  };
  const reset = () => {
    setFile(null);
    setReport(null);
    setError(null);
  };

  const toCreate = report?.products.filter((p) => p.action === "create") ?? [];
  const existing = (report?.products.length ?? 0) - toCreate.length;
  const errorLines = new Set(report?.errors.map((e) => e.line));
  const canImport = !!report && !report.committed && report.errors.length === 0 && toCreate.length > 0;
  const inspiredCats = loaderData.categories.filter((c) => c.allowsInspiredBy).map((c) => c.slug);

  const columnHelp: Record<string, ReactNode> = {
    marque: t("import.col.marque"),
    nom: t("import.col.nom"),
    nom_ar: t("import.col.nom_ar"),
    categorie: <>{t("import.col.categorie")}<Values list={loaderData.categories.map((c) => c.slug)} /></>,
    genre: <Values list={["homme", "femme", "mixte"]} />,
    concentration: <>{t("import.col.concentration")}<Values list={CONCENTRATIONS} /></>,
    contenance: t("import.col.contenance"),
    unite: <>{t("import.col.unite")}<Values list={["ml", "g"]} /></>,
    prix: t("import.col.prix"),
    prix_barre: t("import.col.prix_barre"),
    stock: t("import.col.stock"),
    seuil: t("import.col.seuil"),
    codes_barres: t("import.col.codes_barres"),
    inspire_de: inspiredCats.length ? <>{t("import.col.inspire_de")}<Values list={inspiredCats} /></> : t("import.col.inspire_deNone"),
    description: t("import.col.description"),
    description_ar: t("import.col.description_ar"),
    statut: <>{t("import.col.statut")}<Values list={["brouillon", "en ligne"]} /></>,
  };
  const columnGroup = (kind: "required" | "optional", cols: string[]) => (
    <section aria-labelledby={`import-${kind}`} className={cx(kind === "optional" && "border-trait border-t")}>
      <header className="bg-papier border-trait flex items-start justify-between gap-3 border-b px-5 py-3">
        <div>
          <h3 id={`import-${kind}`} className="text-encre font-sans! text-[13px] font-bold">{t(`import.${kind}`)}</h3>
          <p className="text-encre-2 mt-0.5 text-xs">{t(`import.${kind}Hint`)}</p>
        </div>
        <span className="border-trait bg-nacre text-encre-2 rounded-xs border px-1.5 py-px text-xs font-semibold tabular-nums">
          <bdi dir="ltr">{cols.length}</bdi>
        </span>
      </header>
      <dl className="divide-trait divide-y px-5">
      {cols.map((c) => (
        <div key={c} className="grid gap-1 py-2.5 sm:grid-cols-[8.5rem_minmax(0,1fr)] sm:gap-3 lg:grid-cols-1 lg:gap-1 xl:grid-cols-[8.5rem_minmax(0,1fr)] xl:gap-3">
          <dt><Token kind={kind}>{c}</Token></dt>
          <dd className="text-encre-2 text-[13px] leading-relaxed">{columnHelp[c]}</dd>
        </div>
      ))}
      </dl>
    </section>
  );

  const status = !report
    ? null
    : report.committed
      ? { tone: "success" as const, title: t(one("import.doneTitle", report.created), { count: report.created }), body: t("import.doneBody") }
      : report.errors.length
        ? { tone: "error" as const, title: t(one("import.fixTitle", report.errors.length), { count: report.errors.length }), body: t("import.fixBody") }
        : toCreate.length
          ? { tone: "ready" as const, title: t(one("import.readyTitle", toCreate.length), { count: toCreate.length }), body: existing ? t(one("import.skipNote", existing), { count: existing }) : t("import.readyBody") }
          : { tone: "empty" as const, title: t("import.nothingTitle"), body: t("import.nothingBody") };

  return (
    <div>
      <Link to="/admin/produits" className={cx(buttonClass("ghost", "sm"), "-ms-2 mb-3 gap-1 px-2")}>
        <AdminIcon name="chevron-start" className="size-4 rtl:-scale-x-100" />
        {t("products.title")}
      </Link>
      <PageHeader title={t("import.title")} description={t("import.intro")} />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,22rem)] xl:grid-cols-[minmax(0,1fr)_minmax(20rem,25rem)]">
        <section aria-labelledby="import-file" className="border-trait bg-nacre min-w-0 rounded-xs border">
          <header className="border-trait flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5">
            <h2 id="import-file" className="text-[15px] font-bold">{t("import.fileTitle")}</h2>
            <Button size="sm" busy={downloading} onClick={downloadTemplate}>
              {!downloading && <AdminIcon name="download" className="size-4" />}
              {t("import.template")}
            </Button>
          </header>

          <div className="grid gap-4 p-5">
            {!file ? (
              <>
                <ImageDropzone
                  accept={ACCEPT}
                  icon="document"
                  title={t("import.drop")}
                  rules={<Trans t={t} i18nKey="import.fileRules" components={[<bdi dir="ltr" className="num" />]} />}
                  onFiles={([f]) => choose(f)}
                />
                <p className="text-encre-2 text-[13px]">{t("import.templateHint")}</p>
              </>
            ) : (
              <ImageDropTarget accept={ACCEPT} busy={!!busy} onFiles={([f]) => choose(f)}>
                {(pick) => (
                  <div className="border-trait flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xs border px-3 py-2.5">
                    <span className="bg-papier text-encre grid size-10 shrink-0 place-items-center rounded-xs">
                      <AdminIcon name="document" className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold"><bdi>{file.name}</bdi></p>
                      <p className="text-encre-2 flex items-center gap-1.5 text-xs">
                        <bdi dir="ltr" className="num">{t("import.kb", { n: Math.max(1, Math.round(file.size / 1024)) })}</bdi>
                        {busy === "check" && <><span aria-hidden>·</span><Spinner className="size-3" />{t("import.checking")}</>}
                        {busy === "import" && <><span aria-hidden>·</span><Spinner className="size-3" />{t("import.importing")}</>}
                      </p>
                    </div>
                    <Button size="sm" variant="ghost" disabled={!!busy} onClick={pick}>{t("import.change")}</Button>
                  </div>
                )}
              </ImageDropTarget>
            )}

            {error && (
              <div role="alert" className="border-alerte/30 bg-alerte-fond text-alerte flex flex-wrap items-center justify-between gap-3 rounded-xs border px-4 py-3 text-sm">
                <span>{error.message}</span>
                {file && <Button size="sm" variant="danger" disabled={!!busy} onClick={() => run(file, error.dryRun)}>{t("import.retry")}</Button>}
              </div>
            )}

            <div aria-live="polite" className="grid gap-4 empty:hidden">
              {report && status && (
                <>
                  <div
                    className={cx(
                      "flex flex-wrap items-start gap-x-4 gap-y-3 rounded-xs border px-4 py-3.5",
                      status.tone === "error" && "border-alerte/30 bg-alerte-fond",
                      status.tone === "success" && "border-succes/25 bg-succes-fond",
                      (status.tone === "ready" || status.tone === "empty") && "border-trait bg-papier",
                    )}
                  >
                    <div className="flex min-w-[min(100%,16rem)] flex-1 gap-3">
                      <AdminIcon
                        name={status.tone === "error" ? "alert" : status.tone === "empty" ? "document" : "check-circle"}
                        className={cx("mt-px size-5 shrink-0", status.tone === "error" ? "text-alerte" : status.tone === "empty" ? "text-encre-2" : "text-succes")}
                      />
                      <div>
                        <h3 className={cx("text-[15px] font-sans! font-bold", status.tone === "error" ? "text-alerte" : status.tone === "success" ? "text-succes" : "text-encre")}>{status.title}</h3>
                        <p className={cx("mt-0.5 text-[13px]", status.tone === "error" ? "text-alerte" : status.tone === "success" ? "text-succes" : "text-encre-2")}>{status.body}</p>
                      </div>
                    </div>
                    {canImport && (
                      <Button variant="primary" busy={busy === "import"} disabled={!!busy} onClick={() => file && run(file, false)}>
                        {t(one("import.runCount", toCreate.length), { count: toCreate.length })}
                      </Button>
                    )}
                    {report.committed && (
                      <div className="flex flex-wrap gap-2">
                        <Button onClick={reset}>{t("import.another")}</Button>
                        <Link to="/admin/produits?sort=created" className={buttonClass("primary")}>{t("import.see")}</Link>
                      </div>
                    )}
                  </div>

                  {report.errors.length > 0 && !report.committed && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                      <Button size="sm" busy={reporting} disabled={!!busy} onClick={downloadReport}>
                        {!reporting && <AdminIcon name="download" className="size-4" />}
                        {t("import.report")}
                      </Button>
                      <p className="text-encre-2 min-w-[min(100%,16rem)] flex-1 text-xs">{t("import.reportHint")}</p>
                    </div>
                  )}

                  {report.errors.length > 0 && (
                    <ul className="border-alerte/30 divide-alerte/15 max-h-80 divide-y overflow-y-auto rounded-xs border">
                      {[...report.errors].sort((a, b) => a.line - b.line).map((e, i) => (
                        <li key={i} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3 px-4 py-2.5 text-sm">
                          <span className="text-alerte font-semibold whitespace-nowrap">
                            {t("import.lineLabel")} <bdi dir="ltr" className="num">{e.line}</bdi>
                          </span>
                          {/* Server messages are French (D-054): their own direction, so punctuation stays put in Arabic. */}
                          <span dir="auto" className="text-encre text-start">{e.message}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="grid gap-2">
                    <dl className="border-trait bg-trait grid grid-cols-3 gap-px overflow-hidden rounded-xs border">
                      {[
                        [t("import.statRows"), report.rows],
                        [t("import.statCreate"), report.committed ? report.created : toCreate.length],
                        [t("import.statExisting"), existing],
                      ].map(([label, value]) => (
                        <div key={label} className="bg-nacre px-4 py-2.5">
                          <dt className="text-encre-2 text-xs">{label}</dt>
                          <dd className="num text-lg font-semibold tabular-nums">{value}</dd>
                        </div>
                      ))}
                    </dl>
                    {report.examples > 0 && <p className="text-encre-2 text-xs">{t(one("import.examplesSkipped", report.examples), { count: report.examples })}</p>}
                  </div>

                  {report.products.length > 0 && (
                    <div className="border-trait max-h-128 overflow-y-auto rounded-xs border">
                      <table className="w-full text-sm">
                        <caption className="sr-only">{t("import.productsCaption")}</caption>
                        <thead className="bg-nacre text-encre-2 sticky top-0 text-xs shadow-[inset_0_-1px_0_var(--color-trait)]">
                          <tr>
                            <th className="px-4 py-2.5 text-start font-semibold">{t("order.items.product")}</th>
                            <th className={cx(NUM_COL, "hidden px-4 py-2.5 font-semibold sm:table-cell")}>{t("import.lines")}</th>
                            <th className={cx(NUM_COL, "hidden px-4 py-2.5 font-semibold sm:table-cell")}>{t("import.variants")}</th>
                            <th className="px-4 py-2.5 text-end font-semibold">{t("import.action")}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-trait divide-y">
                          {report.products.map((p) => {
                            const broken = !report.committed && p.action === "create" && p.lines.some((l) => errorLines.has(l));
                            return (
                              <tr key={`${p.brand}|${p.name}`} className="align-top">
                                <td className="px-4 py-2.5">
                                  <span className="text-encre-2 block text-xs">{p.brand}</span>
                                  <span className="font-semibold">{p.name}</span>
                                  <span className="text-encre-2 mt-0.5 block text-xs sm:hidden">
                                    {t("import.lines")} <bdi dir="ltr" className="num">{lineRuns(p.lines)}</bdi> · {t(one("import.variantCount", p.variants), { count: p.variants })}
                                  </span>
                                </td>
                                <td className={cx(NUM_COL, "text-encre-2 hidden px-4 py-2.5 sm:table-cell")}><bdi dir="ltr" className="num">{lineRuns(p.lines)}</bdi></td>
                                <td className={cx(NUM_COL, "hidden px-4 py-2.5 sm:table-cell")}>{p.variants}</td>
                                <td className="px-4 py-2.5 text-end">
                                  {p.action === "skip" ? (
                                    <Badge>{t("import.exists")}</Badge>
                                  ) : broken ? (
                                    <Badge tone="danger">{t("import.toFix")}</Badge>
                                  ) : (
                                    <Badge tone={report.committed ? "success" : "info"}>{t(report.committed ? "import.wasCreated" : "import.toCreate")}</Badge>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </section>

        <section aria-labelledby="import-format" className="border-trait bg-nacre rounded-xs border">
          <header className="border-trait border-b px-5 py-3.5">
            <h2 id="import-format" className="text-[15px] font-bold">{t("import.formatTitle")}</h2>
            <p className="text-encre-2 mt-0.5 text-xs">{t("import.formatIntro")}</p>
          </header>
          {columnGroup("required", REQUIRED)}
          {columnGroup("optional", OPTIONAL)}
          <div className="border-trait border-t px-5 pt-4 pb-5">
            <ul className="text-encre-2 grid list-disc gap-1.5 ps-4 text-[13px] leading-relaxed">
              <li>{t("import.noteLists")}</li>
              <li>{t("import.noteExisting")}</li>
              <li>{t("import.noteExcel")}</li>
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
