import { useEffect, useState } from "react";
import { Link, useBlocker, useNavigate } from "react-router";
import type { Route } from "./+types/page-edit";
import { pages, toApiError } from "~/services/admin";
import { Button, Check, Counter, ErrorNote, Field, Input, PageHeader, Panel, Textarea, useToast } from "~/components/admin/ui";
import { RichText } from "~/components/admin/rich-text";
import type { CmsPage } from "~/types/admin";

export const meta: Route.MetaFunction = ({ loaderData }) => [{ title: `${loaderData?.page?.titleFr ?? "Nouvelle page"} — Amir Parfume` }];

export async function clientLoader({ params }: Route.ClientLoaderArgs) {
  return { page: params.id ? await pages.get(params.id) : null };
}

type Draft = Pick<CmsPage, "slug" | "titleFr" | "titleAr" | "bodyFr" | "bodyAr" | "seoTitleFr" | "seoTitleAr" | "seoDescFr" | "seoDescAr" | "isPublished">;
const blank: Draft = { slug: "", titleFr: "", titleAr: "", bodyFr: "", bodyAr: "", seoTitleFr: null, seoTitleAr: null, seoDescFr: null, seoDescAr: null, isPublished: false };

export default function PageEdit({ loaderData }: Route.ComponentProps) {
  const { page } = loaderData;
  const navigate = useNavigate();
  const toast = useToast();
  const [saved, setSaved] = useState<Draft>(() => (page ? { ...blank, ...page } : blank));
  const [d, setD] = useState<Draft>(saved);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(d) !== JSON.stringify(saved);

  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !busy && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    if (window.confirm("Des modifications ne sont pas enregistrées. Quitter quand même ?")) blocker.proceed();
    else blocker.reset();
  }, [blocker]);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const { slug, ...rest } = d;
      const r = await pages.save({ ...rest, ...(slug ? { slug } : {}) }, page?.id);
      const next = { ...blank, ...r };
      setSaved(next);
      setD(next);
      toast("success", d.isPublished ? "Page enregistrée et publiée." : "Brouillon enregistré.");
      if (!page) navigate(`/admin/pages/${r.id}`, { replace: true });
    } catch (err) {
      const e = toApiError(err);
      setError(e.details?.map((x) => `${x.path.replace("body.", "")} : ${x.message}`).join(" · ") || e.message);
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!page || !window.confirm(`Supprimer définitivement « ${page.titleFr} » ?`)) return;
    try {
      await pages.remove(page.id);
      setSaved(d); // nothing left to protect
      toast("success", "Page supprimée.");
      navigate("/admin/pages");
    } catch (err) {
      toast("error", toApiError(err).message);
    }
  };
  const seo = (k: "seoTitleFr" | "seoTitleAr" | "seoDescFr" | "seoDescAr", label: string, max: number, ar = false) => (
    <Field label={label} hint={<Counter value={d[k]} max={max} />}>
      {(id, h) =>
        k.startsWith("seoDesc") ? (
          <Textarea id={id} aria-describedby={h} rows={2} className="min-h-0" dir={ar ? "rtl" : undefined} value={d[k] ?? ""} onChange={(e) => setD({ ...d, [k]: e.target.value || null })} />
        ) : (
          <Input id={id} aria-describedby={h} dir={ar ? "rtl" : undefined} value={d[k] ?? ""} onChange={(e) => setD({ ...d, [k]: e.target.value || null })} />
        )
      }
    </Field>
  );

  return (
    <div>
      <PageHeader
        title={page ? page.titleFr : "Nouvelle page"}
        description={
          page ? (
            <span className="flex flex-wrap gap-3">
              <a href={`/page/${saved.slug}`} target="_blank" rel="noopener" className="text-or-fonce font-semibold">Voir en français</a>
              <a href={`/ar/page/${saved.slug}`} target="_blank" rel="noopener" className="text-or-fonce font-semibold">Voir en arabe</a>
              {!saved.isPublished && <span>(brouillon : visible seulement une fois publiée)</span>}
            </span>
          ) : undefined
        }
        actions={
          <>
            <Link to="/admin/pages" className="text-encre-2 self-center text-sm">Toutes les pages</Link>
            <Button variant="primary" busy={busy} disabled={!dirty && !!page} onClick={save}>Enregistrer</Button>
          </>
        }
      />
      {page?.needsReview && (
        <p className="bg-avis-fond text-encre mb-5 rounded-xs px-4 py-3 text-sm">
          Texte rédigé automatiquement : relisez-le (surtout les conditions de retour et la confidentialité) puis enregistrez pour retirer la mention « À relire ».
        </p>
      )}
      {error && <div className="mb-5"><ErrorNote>{error}</ErrorNote></div>}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="grid gap-5 2xl:grid-cols-2">
          <Panel title="Français">
            <div className="grid gap-4">
              <Field label="Titre" required>{(id) => <Input id={id} value={d.titleFr} onChange={(e) => setD({ ...d, titleFr: e.target.value })} />}</Field>
              <div className="grid gap-1.5">
                <span className="text-[13px] font-semibold">Contenu</span>
                <RichText id="body-fr" label="Contenu en français" value={saved.bodyFr} key={`fr-${page?.id ?? "new"}`} onChange={(html) => setD((x) => ({ ...x, bodyFr: html }))} />
              </div>
            </div>
          </Panel>
          <Panel title="العربية">
            <div className="grid gap-4">
              <Field label="Titre (AR)" required>{(id) => <Input id={id} dir="rtl" lang="ar" value={d.titleAr} onChange={(e) => setD({ ...d, titleAr: e.target.value })} />}</Field>
              <div className="grid gap-1.5">
                <span className="text-[13px] font-semibold">Contenu (AR)</span>
                <RichText id="body-ar" label="Contenu en arabe" dir="rtl" lang="ar" value={saved.bodyAr} key={`ar-${page?.id ?? "new"}`} onChange={(html) => setD((x) => ({ ...x, bodyAr: html }))} />
              </div>
            </div>
          </Panel>
        </div>

        <div className="grid gap-5">
          <Panel title="Publication">
            <div className="grid gap-4">
              <Check label="Publiée sur le site" checked={d.isPublished} onChange={(e) => setD({ ...d, isPublished: e.target.checked })} />
              <Field label="Adresse" hint={page?.system ? "Utilisée par le pied de page : elle ne peut pas changer." : "Laissez vide pour la générer depuis le titre."}>
                {(id, h) => <Input id={id} aria-describedby={h} dir="ltr" value={d.slug} disabled={page?.system} onChange={(e) => setD({ ...d, slug: e.target.value.toLowerCase() })} />}
              </Field>
              {page && !page.system && <div><Button variant="danger" size="sm" onClick={remove}>Supprimer la page</Button></div>}
            </div>
          </Panel>
          <Panel title="Référencement" description="Laissez vide pour utiliser le titre.">
            <div className="grid gap-4">
              {seo("seoTitleFr", "Titre Google (FR)", 70)}
              {seo("seoDescFr", "Description Google (FR)", 160)}
              {seo("seoTitleAr", "Titre Google (AR)", 70, true)}
              {seo("seoDescAr", "Description Google (AR)", 160, true)}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
