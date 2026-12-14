import { useState } from "react";
import { useRevalidator } from "react-router";
import type { Route } from "./+types/brands";
import { catalog, toApiError } from "~/services/admin";
import { NoArabicBadge, noArabic } from "~/components/admin/no-arabic";
import type { Brand } from "~/types/admin";
import { imageUrl } from "~/lib/image";
import { Badge, Button, Check, Counter, EmptyState, ListPanel, ErrorNote, Field, Input, NumberInput, ListSearch, ListStatus, PageHeader, Pager, SEO_DESC_MAX, SEO_TITLE_MAX, Sheet, Textarea, cx, useListParams, useToast, useConfirm, SheetCancel, FieldErrors, useFieldErrors } from "~/components/admin/ui";
import { listQuery, pastLastPage } from "~/components/admin/list-page";
import { adminTitle, useAdminI18n } from "~/components/admin/i18n";
import { useDirty } from "~/components/admin/use-dirty";
import { usePendingImage } from "~/components/admin/use-pending-image";
import { ImageDropTarget, ImageDropzone } from "~/components/admin/image-dropzone";
import { ROW, RowActions, TABLE, TD_NUM, TH, TH_NUM, Thumb } from "~/components/admin/catalog-table";
import { useCan } from "./layout";
import { errorMessage, summaryOf } from "~/components/admin/form-errors";

export const meta: Route.MetaFunction = () => adminTitle("brands.title");

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const query = listQuery(request);
  const list = await catalog.brandsPage(query);
  const back = pastLastPage(request, list);
  if (back) throw back;
  return { list, q: query.q ?? "" };
}

type Draft = Partial<Brand>;
const blank: Draft = { name: "", nameAr: null, country: null, descriptionFr: null, descriptionAr: null, sort: 0, isActive: true };
const n = (s: string) => (s.trim() === "" ? null : s);

export default function Brands({ loaderData }: Route.ComponentProps) {
  const writable = useCan()("catalog:write");
  const toast = useToast();
  const confirm = useConfirm();
  const { t } = useAdminI18n();
  const revalidator = useRevalidator();
  const { list, q } = loaderData;
  const { setParams, setParam, loading } = useListParams();
  const [editing, setEditing] = useState<Draft | null>(null);
  // What the sheet opened with: Save stays off until the draft differs from it.
  const [opened, setOpened] = useState<Draft | null>(null);
  const { dirty } = useDirty(opened, editing);
  const open = (d: Draft) => { setError(null); fe.clear(); setOpened(d); setEditing(d); };
  const [error, setError] = useState<string | null>(null);
  const fe = useFieldErrors();
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const pendingImage = usePendingImage("brand");
  const close = () => { pendingImage.discard(); setEditing(null); };
  const set = (patch: Draft) => setEditing((d) => ({ ...d, ...patch }));

  const save = async () => {
    if (!editing) return;
    setBusy(true);
    setError(null); fe.clear();
    try {
      const { id, _count: _c, logoUrl: _l, ...body } = editing;
      // A new one takes the picture uploaded in the form (D-059); an existing one saved it already.
      await catalog.saveBrand(id ? body : { ...body, imageId: pendingImage.id() }, id);
      pendingImage.attached();
      toast("success", t("brands.saved"));
      setEditing(null);
      revalidator.revalidate();
    } catch (err) {
      const e = toApiError(err);
      fe.take(e);
      setError(summaryOf(e));
    } finally {
      setBusy(false);
    }
  };
  const upload = async (file: File | undefined) => {
    if (!file || !editing) return;
    setUploading(true);
    try {
      if (!editing.id) {
        // Not created yet: the picture waits for the first save, so it is a change to save.
        const img = await pendingImage.stage(file);
        if (img) set({ logoUrl: img.url });
        return;
      }
      const updated = await catalog.uploadBrandLogo(editing.id, file);
      // The logo is saved at once, so it is part of the baseline, not a pending change.
      set({ logoUrl: updated.logoUrl });
      setOpened((o) => ({ ...o, logoUrl: updated.logoUrl }));
      revalidator.revalidate();
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setUploading(false);
    }
  };
  const remove = async (b: Brand) => {
    if (!(await confirm({ title: t("brands.deleteConfirm", { name: b.name }), danger: true, confirmLabel: t("common.delete") }))) return;
    try {
      await catalog.deleteBrand(b.id);
      toast("success", t("brands.deleted"));
      setEditing(null);
      revalidator.revalidate();
    } catch (err) {
      toast("error", errorMessage(err));
    }
  };

  return (
    <FieldErrors value={fe.fields}>
    <div>
      <PageHeader
        title={t("brands.title")}
        description={t("brands.description")}
        actions={writable && <Button variant="primary" onClick={() => open(blank)}>{t("brands.new")}</Button>}
      />
      <ListSearch placeholder={t("brands.search")} />
      <ListStatus total={list.total} />
      <ListPanel loading={loading}>
        {list.items.length === 0 ? (
          q ? (
            <EmptyState title={t("brands.noMatch", { q })} action={<Button onClick={() => setParams(new URLSearchParams())}>{t("common.clearSearch")}</Button>} />
          ) : (
            <EmptyState title={t("brands.empty")} body={t("brands.emptyBody")} />
          )
        ) : (
          <table className={cx(TABLE, "min-w-160")}>
            <thead className="border-trait text-encre-2 border-b text-xs">
              <tr>
                <th className={TH}>{t("brands.brand")}</th>
                <th className={TH}>{t("brands.country")}</th>
                <th className={TH_NUM}>{t("common.products")}</th>
                <th className={TH}>{t("common.state")}</th>
                <th className={TH}><span className="sr-only">{t("common.actions")}</span></th>
              </tr>
            </thead>
            <tbody className="divide-trait divide-y">
              {list.items.map((b) => (
                <tr key={b.id} className={ROW}>
                  <td className="px-3 py-2">
                    <span className="flex items-center gap-3">
                      <Thumb src={b.logoUrl} name={b.name} fit="contain" />
                      <span className="font-semibold">{b.name}</span>
                      {noArabic(b.descriptionFr, b.descriptionAr) && <NoArabicBadge />}
                    </span>
                  </td>
                  <td className="text-encre-2 px-3 py-2">{b.country ?? "—"}</td>
                  <td className={cx(TD_NUM, "px-3 py-2")}>{b._count?.products ?? 0}</td>
                  <td className="px-3 py-2">{b.isActive ? <Badge tone="success">{t("common.visible")}</Badge> : <Badge>{t("common.hiddenF")}</Badge>}</td>
                  <td className="px-3 py-2 text-end">
                    <RowActions readOnly={!writable} label={b.name} used={b._count?.products ?? 0} blockedMessage={t("brands.inUse", { count: b._count?.products ?? 0 })} onEdit={() => open(b)} onDelete={() => remove(b)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </ListPanel>
      <Pager page={list.page} pages={list.pages} total={list.total} pageSize={list.pageSize} onPage={(p) => setParam("page", String(p))} />

      <Sheet
        open={editing !== null}
        onClose={close}
        dirty={dirty}
        busy={busy}
        title={editing?.id ? t("brands.editTitle", { name: editing.name }) : t("brands.new")}
        footer={writable && editing && (
          <>
            {editing.id && <Button variant="danger" className="me-auto" onClick={() => remove(editing as Brand)}>{t("common.delete")}</Button>}
            <SheetCancel />
            <Button variant="primary" busy={busy} pristine={!dirty} onClick={save}>{t("common.save")}</Button>
          </>
        )}
      >
        {editing && (
          <fieldset disabled={!writable} className="grid gap-4">
            {error && <ErrorNote>{error}</ErrorNote>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field name="name" label={t("brands.name")} required>{(id) => <Input id={id} dir="ltr" value={editing.name ?? ""} onChange={(e) => set({ name: e.target.value })} />}</Field>
              <Field name="nameAr" label={t("brands.nameAr")} hint={t("brands.nameArHint")}>{(id, d) => <Input id={id} dir="rtl" lang="ar" aria-describedby={d} value={editing.nameAr ?? ""} onChange={(e) => set({ nameAr: n(e.target.value) })} />}</Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field name="country" label={t("brands.country")}>{(id) => <Input id={id} value={editing.country ?? ""} onChange={(e) => set({ country: n(e.target.value) })} />}</Field>
            </div>
            <Field name="descriptionFr" label={t("brands.descriptionFr")}>{(id) => <Textarea id={id} rows={3} dir="ltr" lang="fr" value={editing.descriptionFr ?? ""} onChange={(e) => set({ descriptionFr: n(e.target.value) })} />}</Field>
            <Field name="descriptionAr" label={t("brands.descriptionAr")}>{(id) => <Textarea id={id} rows={3} dir="rtl" lang="ar" value={editing.descriptionAr ?? ""} onChange={(e) => set({ descriptionAr: n(e.target.value) })} />}</Field>
            {/* The brand page's own title and description (SEO audit G16); empty uses the generated ones. */}
            <details className="border-trait rounded-xs border px-4 py-3">
              <summary className="cursor-pointer text-sm font-semibold">{t("common.seo")}</summary>
              <div className="mt-3 grid gap-3">
                <Field name="seoTitleFr" label={t("common.seoTitleFr")} hint={<Counter value={editing.seoTitleFr} max={SEO_TITLE_MAX} />}>{(id) => <Input id={id} dir="ltr" lang="fr" value={editing.seoTitleFr ?? ""} onChange={(e) => set({ seoTitleFr: n(e.target.value) })} />}</Field>
                <Field name="seoDescFr" label={t("common.seoDescFr")} hint={<Counter value={editing.seoDescFr} max={SEO_DESC_MAX} />}>{(id) => <Textarea id={id} rows={2} dir="ltr" lang="fr" value={editing.seoDescFr ?? ""} onChange={(e) => set({ seoDescFr: n(e.target.value) })} />}</Field>
                <Field name="seoTitleAr" label={t("common.seoTitleAr")} hint={<Counter value={editing.seoTitleAr} max={SEO_TITLE_MAX} />}>{(id) => <Input id={id} dir="rtl" lang="ar" value={editing.seoTitleAr ?? ""} onChange={(e) => set({ seoTitleAr: n(e.target.value) })} />}</Field>
                <Field name="seoDescAr" label={t("common.seoDescAr")} hint={<Counter value={editing.seoDescAr} max={SEO_DESC_MAX} />}>{(id) => <Textarea id={id} rows={2} dir="rtl" lang="ar" value={editing.seoDescAr ?? ""} onChange={(e) => set({ seoDescAr: n(e.target.value) })} />}</Field>
              </div>
            </details>
            <div className="grid gap-4 sm:grid-cols-2">
              {editing.id && <Field name="slug" label={t("common.slug")} required hint={t("common.slugHint")}>{(id) => <Input id={id} dir="ltr" className="num" value={editing.slug ?? ""} onChange={(e) => set({ slug: e.target.value.toLowerCase() })} />}</Field>}
              <Field name="sort" label={t("common.displayOrder")}>{(id) => <NumberInput id={id} max={9999} className="w-28" value={editing.sort ?? 0} onValue={(n) => set({ sort: n ?? 0 })} />}</Field>
            </div>
            <Check label={t("common.visibleInShop")} checked={editing.isActive ?? true} onChange={(e) => set({ isActive: e.target.checked })} />
            <div className="grid gap-2">
              <span className="text-[13px] font-semibold">{t("brands.logo")}</span>
              {editing.logoUrl ? (
                <ImageDropTarget busy={uploading} disabled={!writable} onFiles={([f]) => void upload(f)}>
                  {(pick) => (
                    <div className="flex flex-wrap items-center gap-4">
                      <span className="border-trait bg-papier grid h-16 w-32 place-items-center overflow-hidden rounded-xs border"><img src={imageUrl(editing.logoUrl ?? "", 256)} alt="" width={128} height={64} className="max-h-full max-w-full object-contain" /></span>
                      <Button size="sm" busy={uploading} onClick={pick}>{t("common.replace")}</Button>
                      <p className="text-encre-2 basis-full text-xs">{t("images.dropToReplace")}</p>
                    </div>
                  )}
                </ImageDropTarget>
              ) : (
                <ImageDropzone busy={uploading} disabled={!writable} onFiles={([f]) => void upload(f)} />
              )}
            </div>
          </fieldset>
        )}
      </Sheet>
    </div>
    </FieldErrors>
  );
}
