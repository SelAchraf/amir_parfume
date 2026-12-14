import { useState } from "react";
import { Link, useBlocker, useNavigate, useRevalidator } from "react-router";
import type { Route } from "./+types/page-edit";
import { pages, toApiError } from "~/services/admin";
import { Button, buttonClass, Check, Counter, ErrorNote, Field, Input, Panel, SaveBar, Textarea, useConfirm, useLeaveGuard, useToast, FieldErrors, useFieldErrors, SEO_DESC_MAX, SEO_TITLE_MAX } from "~/components/admin/ui";
import { RichText } from "~/components/admin/rich-text";
import type { CmsPage } from "~/types/admin";
import { useDirty } from "~/components/admin/use-dirty";
import { adminT, useAdminI18n } from "~/components/admin/i18n";
import { errorMessage } from "~/components/admin/form-errors";

export const meta: Route.MetaFunction = ({ loaderData }) => [{ title: `${loaderData?.page?.titleFr ?? adminT("pages.new")} — Amir Parfume` }];

export async function clientLoader({ params }: Route.ClientLoaderArgs) {
  return { page: params.id ? await pages.get(params.id) : null };
}

type Draft = Pick<CmsPage, "slug" | "titleFr" | "titleAr" | "bodyFr" | "bodyAr" | "seoTitleFr" | "seoTitleAr" | "seoDescFr" | "seoDescAr" | "isPublished">;
const blank: Draft = { slug: "", titleFr: "", titleAr: "", bodyFr: "", bodyAr: "", seoTitleFr: null, seoTitleAr: null, seoDescFr: null, seoDescAr: null, isPublished: false };

// The tabs reuse this route component, so key the editor by page: its draft state is read once on mount.
export default function PageEdit({ loaderData }: Route.ComponentProps) {
  return <PageEditor key={loaderData.page?.id ?? "new"} page={loaderData.page} />;
}

function PageEditor({ page }: { page: Route.ComponentProps["loaderData"]["page"] }) {
  const navigate = useNavigate();
  const revalidator = useRevalidator();
  const toast = useToast();
  const confirm = useConfirm();
  const { t, pick } = useAdminI18n();
  const [saved, setSaved] = useState<Draft>(() => (page ? { ...blank, ...page } : blank));
  const [d, setD] = useState<Draft>(saved);
  const [error, setError] = useState<string | null>(null);
  const fe = useFieldErrors();
  const [busy, setBusy] = useState(false);
  const { dirty } = useDirty(saved, d);

  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !busy && currentLocation.pathname !== nextLocation.pathname);
  useLeaveGuard(blocker);

  const save = async () => {
    setBusy(true);
    setError(null); fe.clear();
    try {
      const { slug, ...rest } = d;
      const r = await pages.save({ ...rest, ...(slug ? { slug } : {}) }, page?.id);
      const next = { ...blank, ...r };
      setSaved(next);
      setD(next);
      toast("success", t(d.isPublished ? "pageEdit.savedPublished" : "pageEdit.savedDraft"));
      // The tab bar (parent route) shows titles and states: refresh it. A new page navigates, which reloads it anyway.
      if (!page) navigate(`/admin/pages/${r.id}`, { replace: true });
      else void revalidator.revalidate();
    } catch (err) {
      const e = toApiError(err);
      fe.take(e);
      setError(e.details?.length ? t("common.errorsIn", { count: e.details.length }) : errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!page || !(await confirm({ title: t("pageEdit.deleteConfirm", { name: pick(page.titleFr, page.titleAr) }), danger: true, confirmLabel: t("common.delete") }))) return;
    try {
      await pages.remove(page.id);
      setSaved(d); // nothing left to protect
      toast("success", t("pageEdit.deleted"));
      navigate("/admin/pages");
    } catch (err) {
      toast("error", errorMessage(err));
    }
  };
  const seo = (k: "seoTitleFr" | "seoTitleAr" | "seoDescFr" | "seoDescAr", label: string, max: number, ar = false) => (
    <Field name={k} label={label} hint={<Counter value={d[k]} max={max} />}>
      {(id, h) =>
        k.startsWith("seoDesc") ? (
          <Textarea id={id} aria-describedby={h} rows={2} className="min-h-0" dir={ar ? "rtl" : "ltr"} lang={ar ? "ar" : "fr"} value={d[k] ?? ""} onChange={(e) => setD({ ...d, [k]: e.target.value || null })} />
        ) : (
          <Input id={id} aria-describedby={h} dir={ar ? "rtl" : "ltr"} lang={ar ? "ar" : "fr"} value={d[k] ?? ""} onChange={(e) => setD({ ...d, [k]: e.target.value || null })} />
        )
      }
    </Field>
  );

  return (
    <FieldErrors value={fe.fields}>
    <div>
      {/* The page's own header under the tab bar: the h1 is « Pages » (parent route). */}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display opsz-40 text-[1.5rem] leading-tight">{page ? pick(page.titleFr, page.titleAr) : t("pages.new")}</h2>
          {page && !saved.isPublished && <p className="text-encre-2 mt-1.5 text-sm">{t("pageEdit.draftNote")}</p>}
        </div>
      </div>
      {page?.needsReview && (
        <p className="bg-avis-fond text-encre mb-5 rounded-xs px-4 py-3 text-sm">
          {t("pageEdit.reviewNote")}
        </p>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="grid gap-5 2xl:grid-cols-2">
          {/* No panel: the editor already has its own frame. */}
          <section className="grid content-start gap-4">
            <h3 className="font-sans text-[15px] font-bold">Français</h3>
              <Field name="titleFr" label={t("pageEdit.titleFr")} required>{(id) => <Input id={id} dir="ltr" lang="fr" value={d.titleFr} onChange={(e) => setD({ ...d, titleFr: e.target.value })} />}</Field>
              <div className="grid gap-1.5">
                <span className="text-[13px] font-semibold">{t("pageEdit.bodyFr")}</span>
                <RichText id="body-fr" label={t("pageEdit.bodyFrLabel")} dir="ltr" lang="fr" value={saved.bodyFr} key={`fr-${page?.id ?? "new"}`} onChange={(html) => setD((x) => ({ ...x, bodyFr: html }))} />
              </div>
          </section>
          <section className="grid content-start gap-4">
            <h3 className="font-sans text-[15px] font-bold">العربية</h3>
              <Field name="titleAr" label={t("pageEdit.titleAr")} required>{(id) => <Input id={id} dir="rtl" lang="ar" value={d.titleAr} onChange={(e) => setD({ ...d, titleAr: e.target.value })} />}</Field>
              <div className="grid gap-1.5">
                <span className="text-[13px] font-semibold">{t("pageEdit.bodyAr")}</span>
                <RichText id="body-ar" label={t("pageEdit.bodyArLabel")} dir="rtl" lang="ar" value={saved.bodyAr} key={`ar-${page?.id ?? "new"}`} onChange={(html) => setD((x) => ({ ...x, bodyAr: html }))} />
              </div>
          </section>
        </div>

        <div className="grid gap-5">
          <Panel title={t("pageEdit.publication")}>
            <div className="grid gap-4">
              <Check label={t("pageEdit.published")} checked={d.isPublished} onChange={(e) => setD({ ...d, isPublished: e.target.checked })} />
              <Field name="slug" label={t("common.slug")} hint={t(page?.system ? "pageEdit.slugSystem" : "pageEdit.slugHint")}>
                {(id, h) => <Input id={id} aria-describedby={h} dir="ltr" value={d.slug} disabled={page?.system} onChange={(e) => setD({ ...d, slug: e.target.value.toLowerCase() })} />}
              </Field>
              {page && !page.system && <div><Button variant="danger" size="sm" onClick={remove}>{t("pageEdit.delete")}</Button></div>}
            </div>
          </Panel>
          <Panel title={t("pageEdit.seo")} description={t("pageEdit.seoHint")}>
            <div className="grid gap-4">
              {seo("seoTitleFr", t("pageEdit.seoTitleFr"), SEO_TITLE_MAX)}
              {seo("seoDescFr", t("pageEdit.seoDescFr"), SEO_DESC_MAX)}
              {seo("seoTitleAr", t("pageEdit.seoTitleAr"), SEO_TITLE_MAX, true)}
              {seo("seoDescAr", t("pageEdit.seoDescAr"), SEO_DESC_MAX, true)}
            </div>
          </Panel>
        </div>
      </div>
      {error && <div className="mt-5"><ErrorNote>{error}</ErrorNote></div>}
      <SaveBar>
        <span className="text-encre-2 me-auto text-sm" aria-live="polite">{dirty ? t("productEdit.unsaved") : page ? t("productEdit.allSaved") : ""}</span>
        {/* New page only: back to the pages (the leave guard asks first if something was typed). */}
        {!page && <Link to="/admin/pages" className={buttonClass("secondary")}>{t("common.cancel")}</Link>}
        <Button variant="primary" busy={busy} pristine={!dirty} onClick={save}>{t("common.save")}</Button>
      </SaveBar>
    </div>
    </FieldErrors>
  );
}
