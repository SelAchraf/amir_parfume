import { useState } from "react";
import { useRevalidator } from "react-router";
import type { Route } from "./+types/categories";
import { catalog, toApiError } from "~/services/admin";
import { NoArabicBadge, noArabic } from "~/components/admin/no-arabic";
import type { Category } from "~/types/admin";
import { imageUrl } from "~/lib/image";
import { Badge, Button, Check, Counter, EmptyState, ListPanel, ErrorNote, Field, Input, NumberInput, PageHeader, Sheet, Textarea, cx, useToast, useConfirm, SheetCancel, FieldErrors, useFieldErrors, SEO_DESC_MAX, SEO_TITLE_MAX } from "~/components/admin/ui";
import { adminTitle, useAdminI18n } from "~/components/admin/i18n";
import { useDirty } from "~/components/admin/use-dirty";
import { usePendingImage } from "~/components/admin/use-pending-image";
import { ImageDropTarget, ImageDropzone } from "~/components/admin/image-dropzone";
import { ROW, RowActions, TABLE, TD_NUM, TH, TH_NUM, Thumb } from "~/components/admin/catalog-table";
import { useCan } from "./layout";
import { errorMessage, summaryOf } from "~/components/admin/form-errors";

export const meta: Route.MetaFunction = () => adminTitle("categories.title");

export async function clientLoader() {
  return { items: await catalog.categories() };
}

type Draft = Partial<Category>;
const blank: Draft = { nameFr: "", nameAr: "", descriptionFr: null, descriptionAr: null, sort: 0, isActive: true, allowsInspiredBy: false, seoTitleFr: null, seoDescFr: null, seoTitleAr: null, seoDescAr: null };
const n = (s: string) => (s.trim() === "" ? null : s);

export default function Categories({ loaderData }: Route.ComponentProps) {
  const writable = useCan()("catalog:write");
  const toast = useToast();
  const confirm = useConfirm();
  const { t, pick } = useAdminI18n();
  const revalidator = useRevalidator();
  const [editing, setEditing] = useState<Draft | null>(null);
  // What the sheet opened with: Save stays off until the draft differs from it.
  const [opened, setOpened] = useState<Draft | null>(null);
  const { dirty } = useDirty(opened, editing);
  const open = (d: Draft) => { setError(null); fe.clear(); setOpened(d); setEditing(d); };
  const [error, setError] = useState<string | null>(null);
  const fe = useFieldErrors();
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const pendingImage = usePendingImage("category");
  const close = () => { pendingImage.discard(); setEditing(null); };
  const set = (patch: Draft) => setEditing((d) => ({ ...d, ...patch }));

  const save = async () => {
    if (!editing) return;
    setBusy(true);
    setError(null); fe.clear();
    try {
      const { id, _count: _c, imageUrl: _i, ...body } = editing;
      // A new one takes the picture uploaded in the form (D-059); an existing one saved it already.
      await catalog.saveCategory(id ? body : { ...body, imageId: pendingImage.id() }, id);
      pendingImage.attached();
      toast("success", t("categories.saved"));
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
        if (img) set({ imageUrl: img.url });
        return;
      }
      const updated = await catalog.uploadCategoryImage(editing.id, file);
      // The image is saved at once, so it is part of the baseline, not a pending change.
      set({ imageUrl: updated.imageUrl });
      setOpened((o) => ({ ...o, imageUrl: updated.imageUrl }));
      revalidator.revalidate();
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setUploading(false);
    }
  };
  const remove = async (c: Category) => {
    if (!(await confirm({ title: t("categories.deleteConfirm", { name: pick(c.nameFr, c.nameAr) }), danger: true, confirmLabel: t("common.delete") }))) return;
    try {
      await catalog.deleteCategory(c.id);
      toast("success", t("categories.deleted"));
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
        title={t("categories.title")}
        description={t("categories.description")}
        actions={writable && <Button variant="primary" onClick={() => open(blank)}>{t("categories.new")}</Button>}
      />
      <ListPanel>
        {loaderData.items.length === 0 ? (
          <EmptyState title={t("categories.empty")} body={t("categories.emptyBody")} />
        ) : (
          <table className={cx(TABLE, "min-w-160")}>
            <thead className="border-trait text-encre-2 border-b text-xs">
              <tr>
                <th className={TH}>{t("categories.category")}</th>
                <th className={TH_NUM}>{t("common.products")}</th>
                <th className={TH_NUM}>{t("common.order")}</th>
                <th className={TH}>{t("common.state")}</th>
                <th className={TH}><span className="sr-only">{t("common.actions")}</span></th>
              </tr>
            </thead>
            <tbody className="divide-trait divide-y">
              {loaderData.items.map((c) => {
                const name = pick(c.nameFr, c.nameAr);
                return (
                  <tr key={c.id} className={ROW}>
                    <td className="px-3 py-2">
                      <span className="flex items-center gap-3">
                        <Thumb src={c.imageUrl} name={name} />
                        <span className="font-semibold">{name}</span>
                        {(noArabic(c.nameFr, c.nameAr) || noArabic(c.descriptionFr, c.descriptionAr)) && <NoArabicBadge />}
                      </span>
                    </td>
                    <td className={cx(TD_NUM, "px-3 py-2")}>{c._count?.products ?? 0}</td>
                    <td className={cx(TD_NUM, "px-3 py-2")}>{c.sort}</td>
                    <td className="px-3 py-2">{c.isActive ? <Badge tone="success">{t("common.visible")}</Badge> : <Badge>{t("common.hiddenF")}</Badge>}</td>
                    <td className="px-3 py-2 text-end">
                      <RowActions readOnly={!writable} label={name} used={c._count?.products ?? 0} blockedMessage={t("categories.inUse", { count: c._count?.products ?? 0 })} onEdit={() => open(c)} onDelete={() => remove(c)} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </ListPanel>

      <Sheet
        open={editing !== null}
        onClose={close}
        dirty={dirty}
        busy={busy}
        title={editing?.id ? t("categories.editTitle", { name: pick(editing.nameFr, editing.nameAr) }) : t("categories.new")}
        footer={writable && editing && (
          <>
            {editing.id && <Button variant="danger" className="me-auto" onClick={() => remove(editing as Category)}>{t("common.delete")}</Button>}
            <SheetCancel />
            <Button variant="primary" busy={busy} pristine={!dirty} onClick={save}>{t("common.save")}</Button>
          </>
        )}
      >
        {editing && (
          <fieldset disabled={!writable} className="grid gap-4">
            {error && <ErrorNote>{error}</ErrorNote>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field name="nameFr" label={t("common.nameFr")} required>{(id) => <Input id={id} dir="ltr" lang="fr" value={editing.nameFr ?? ""} onChange={(e) => set({ nameFr: e.target.value })} />}</Field>
              <Field name="nameAr" label={t("common.nameAr")} required>{(id) => <Input id={id} dir="rtl" lang="ar" value={editing.nameAr ?? ""} onChange={(e) => set({ nameAr: e.target.value })} />}</Field>
            </div>
            <Field name="descriptionFr" label={t("common.descriptionFr")}>{(id) => <Textarea id={id} rows={3} dir="ltr" lang="fr" value={editing.descriptionFr ?? ""} onChange={(e) => set({ descriptionFr: n(e.target.value) })} />}</Field>
            <Field name="descriptionAr" label={t("common.descriptionAr")}>{(id) => <Textarea id={id} rows={3} dir="rtl" lang="ar" value={editing.descriptionAr ?? ""} onChange={(e) => set({ descriptionAr: n(e.target.value) })} />}</Field>
            <div className="grid gap-4 sm:grid-cols-2">
              {editing.id && <Field name="slug" label={t("common.slug")} required hint={t("common.slugHint")}>{(id) => <Input id={id} dir="ltr" className="num" value={editing.slug ?? ""} onChange={(e) => set({ slug: e.target.value.toLowerCase() })} />}</Field>}
              <Field name="sort" label={t("common.displayOrder")}>{(id) => <NumberInput id={id} max={9999} className="w-28" value={editing.sort ?? 0} onValue={(n) => set({ sort: n ?? 0 })} />}</Field>
            </div>
            <Check label={t("common.visibleInShop")} checked={editing.isActive ?? true} onChange={(e) => set({ isActive: e.target.checked })} />
            <div className="grid gap-1">
              <Check
                label={t("categories.allowsInspiredBy")}
                aria-describedby="category-inspired-hint"
                checked={editing.allowsInspiredBy ?? false}
                onChange={(e) => set({ allowsInspiredBy: e.target.checked })}
              />
              <p id="category-inspired-hint" className="text-encre-2 ps-6 text-xs">{t("categories.allowsInspiredByHint")}</p>
            </div>
            <div className="grid gap-2">
              <span className="text-[13px] font-semibold">{t("categories.image")}</span>
              {editing.imageUrl ? (
                <ImageDropTarget busy={uploading} disabled={!writable} onFiles={([f]) => void upload(f)}>
                  {(pick) => (
                    <div className="flex flex-wrap items-center gap-4">
                      <span className="bg-poudre size-20 overflow-hidden rounded-xs"><img src={imageUrl(editing.imageUrl ?? "", 160)} alt="" width={80} height={80} className="size-full object-cover" /></span>
                      <Button size="sm" busy={uploading} onClick={pick}>{t("common.replace")}</Button>
                      <p className="text-encre-2 basis-full text-xs">{t("images.dropToReplace")}</p>
                    </div>
                  )}
                </ImageDropTarget>
              ) : (
                <ImageDropzone busy={uploading} disabled={!writable} onFiles={([f]) => void upload(f)} />
              )}
            </div>
            <details className="border-trait rounded-xs border px-4 py-3">
              <summary className="cursor-pointer text-sm font-semibold">{t("common.seo")}</summary>
              <div className="mt-3 grid gap-3">
                <Field name="seoTitleFr" label={t("common.seoTitleFr")} hint={<Counter value={editing.seoTitleFr} max={SEO_TITLE_MAX} />}>{(id) => <Input id={id} dir="ltr" lang="fr" value={editing.seoTitleFr ?? ""} onChange={(e) => set({ seoTitleFr: n(e.target.value) })} />}</Field>
                <Field name="seoDescFr" label={t("common.seoDescFr")} hint={<Counter value={editing.seoDescFr} max={SEO_DESC_MAX} />}>{(id) => <Textarea id={id} rows={2} dir="ltr" lang="fr" value={editing.seoDescFr ?? ""} onChange={(e) => set({ seoDescFr: n(e.target.value) })} />}</Field>
                <Field name="seoTitleAr" label={t("common.seoTitleAr")} hint={<Counter value={editing.seoTitleAr} max={SEO_TITLE_MAX} />}>{(id) => <Input id={id} dir="rtl" lang="ar" value={editing.seoTitleAr ?? ""} onChange={(e) => set({ seoTitleAr: n(e.target.value) })} />}</Field>
                <Field name="seoDescAr" label={t("common.seoDescAr")} hint={<Counter value={editing.seoDescAr} max={SEO_DESC_MAX} />}>{(id) => <Textarea id={id} rows={2} dir="rtl" lang="ar" value={editing.seoDescAr ?? ""} onChange={(e) => set({ seoDescAr: n(e.target.value) })} />}</Field>
              </div>
            </details>
          </fieldset>
        )}
      </Sheet>
    </div>
    </FieldErrors>
  );
}
