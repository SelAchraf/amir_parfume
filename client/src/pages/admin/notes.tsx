import { useState } from "react";
import { useRevalidator } from "react-router";
import type { Route } from "./+types/notes";
import { catalog, toApiError } from "~/services/admin";
import { NoArabicBadge, noArabic } from "~/components/admin/no-arabic";
import type { Note } from "~/types/admin";
import { imageUrl } from "~/lib/image";
import { Button, EmptyState, ListPanel, ErrorNote, Field, Input, ListSearch, ListStatus, PageHeader, Pager, Sheet, cx, useListParams, useToast, useConfirm, SheetCancel, FieldErrors, useFieldErrors } from "~/components/admin/ui";
import { listQuery, pastLastPage } from "~/components/admin/list-page";
import { ROW, RowActions, TABLE, TD_NUM, TH, TH_NUM, Thumb } from "~/components/admin/catalog-table";
import { adminTitle, useAdminI18n } from "~/components/admin/i18n";
import { useDirty } from "~/components/admin/use-dirty";
import { usePendingImage } from "~/components/admin/use-pending-image";
import { ImageDropTarget, ImageDropzone } from "~/components/admin/image-dropzone";
import { useCan } from "./layout";
import { errorMessage, summaryOf } from "~/components/admin/form-errors";

export const meta: Route.MetaFunction = () => adminTitle("notes.title");

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const query = listQuery(request);
  const list = await catalog.notesPage(query);
  const back = pastLastPage(request, list);
  if (back) throw back;
  return { list, q: query.q ?? "" };
}

type Draft = Partial<Note>;
const blank: Draft = { nameFr: "", nameAr: "" };
// The picture counts too: on a new note it is only kept by saving (on an existing one it saves at once).
const names = (d: Draft | null) => d && { nameFr: d.nameFr ?? "", nameAr: d.nameAr ?? "", imageUrl: d.imageUrl ?? null };

/** The notes library: names in both languages and an optional picture, uploaded by hand only (D-056, D-014). */
export default function Notes({ loaderData }: Route.ComponentProps) {
  const writable = useCan()("catalog:write");
  const toast = useToast();
  const confirm = useConfirm();
  const { t, pick } = useAdminI18n();
  const revalidator = useRevalidator();
  const { list, q } = loaderData;
  const { setParams, setParam, loading } = useListParams();
  const [editing, setEditing] = useState<Draft | null>(null);
  // What the sheet opened with: Save stays off until the draft differs from it.
  const [opened, setOpened] = useState<Draft | null>(null);
  const { dirty } = useDirty(names(opened), names(editing));
  const [error, setError] = useState<string | null>(null);
  const fe = useFieldErrors();
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const pendingImage = usePendingImage("note");
  const close = () => { pendingImage.discard(); setEditing(null); };
  const open = (d: Draft) => { setError(null); fe.clear(); setOpened(d); setEditing(d); };
  const set = (patch: Draft) => setEditing((d) => ({ ...d, ...patch }));

  const save = async () => {
    if (!editing) return;
    setBusy(true);
    setError(null); fe.clear();
    try {
      const body = { nameFr: editing.nameFr?.trim(), nameAr: editing.nameAr?.trim() };
      // A new note takes the picture uploaded in the form (D-059); an existing one saved it already.
      const saved = await catalog.saveNote(editing.id ? body : { ...body, imageId: pendingImage.id() }, editing.id);
      pendingImage.attached();
      revalidator.revalidate();
      if (editing.id) {
        toast("success", t("notes.saved"));
        setEditing(null);
      } else {
        // A new note stays open as an edit sheet, with its picture if one was added.
        toast("success", t("notes.added"));
        open(saved);
      }
    } catch (err) {
      const e = toApiError(err);
      fe.take(e);
      setError(summaryOf(e));
    } finally {
      setBusy(false);
    }
  };
  /** `null` removes the picture; a cancelled file picker (`undefined`) does nothing. */
  const image = async (file: File | null | undefined) => {
    if (!editing || file === undefined) return;
    if (!editing.id) {
      // Not created yet: the picture waits for the first save, so it is a change to save.
      if (!file) {
        pendingImage.discard();
        set({ imageUrl: null });
        return;
      }
      setUploading(true);
      try {
        const img = await pendingImage.stage(file);
        if (img) set({ imageUrl: img.url });
      } catch (err) {
        toast("error", errorMessage(err));
      } finally {
        setUploading(false);
      }
      return;
    }
    setUploading(true);
    try {
      const updated = file ? await catalog.uploadNoteImage(editing.id, file) : await catalog.removeNoteImage(editing.id);
      // The picture is saved at once, so it is part of the baseline, not a pending change.
      set({ imageUrl: updated.imageUrl });
      setOpened((o) => ({ ...o, imageUrl: updated.imageUrl }));
      revalidator.revalidate();
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setUploading(false);
    }
  };
  const remove = async (n: Draft & { id: string }) => {
    if (!(await confirm({ title: t("notes.deleteConfirm", { name: pick(n.nameFr ?? "", n.nameAr ?? "") }), danger: true, confirmLabel: t("common.delete") }))) return;
    try {
      await catalog.deleteNote(n.id);
      toast("success", t("notes.deleted"));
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
        title={t("notes.title")}
        description={<span className="num">{t(q ? "notes.countFiltered" : "notes.description", { count: list.total })}</span>}
        actions={writable && <Button variant="primary" onClick={() => open(blank)}>{t("notes.new")}</Button>}
      />
      <ListSearch placeholder={t("notes.search")} />
      <ListStatus total={list.total} />
      <ListPanel loading={loading}>
        {list.items.length === 0 ? (
          q ? (
            <EmptyState title={t("notes.noMatch", { q })} action={<Button onClick={() => setParams(new URLSearchParams())}>{t("common.clearSearch")}</Button>} />
          ) : (
            <EmptyState title={t("notes.empty")} body={t("notes.emptyBody")} />
          )
        ) : (
          <table className={cx(TABLE, "min-w-120")}>
            <thead className="border-trait text-encre-2 border-b text-xs">
              <tr>
                <th className={cx(TH, "w-16")}>{t("notes.image")}</th>
                <th className={TH}>{t("notes.note")}</th>
                <th className={TH_NUM}>{t("common.products")}</th>
                <th className={TH}><span className="sr-only">{t("common.actions")}</span></th>
              </tr>
            </thead>
            <tbody className="divide-trait divide-y">
              {list.items.map((n) => {
                const name = pick(n.nameFr, n.nameAr);
                const used = n._count?.products ?? 0;
                return (
                  <tr key={n.id} className={ROW}>
                    <td className="px-3 py-2"><Thumb src={n.imageUrl} name={name} /></td>
                    <td className="px-3 py-2">
                      <span className="font-semibold">{name}</span>
                      {noArabic(n.nameFr, n.nameAr) && <span className="ms-2"><NoArabicBadge /></span>}
                    </td>
                    <td className={cx(TD_NUM, "px-3 py-2")}>{used}</td>
                    <td className="px-3 py-2 text-end">
                      <RowActions readOnly={!writable} label={name} used={used} blockedMessage={t("notes.inUse", { count: used })} onEdit={() => open(n)} onDelete={() => remove(n)} />
                    </td>
                  </tr>
                );
              })}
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
        title={editing?.id ? t("notes.editTitle", { name: pick(opened?.nameFr ?? "", opened?.nameAr ?? "") }) : t("notes.new")}
        footer={writable && editing && (
          <>
            {editing.id && <Button variant="danger" className="me-auto" onClick={() => remove(editing as Draft & { id: string })}>{t("common.delete")}</Button>}
            <SheetCancel>{editing.id ? t("common.close") : t("common.cancel")}</SheetCancel>
            <Button variant="primary" busy={busy} pristine={!dirty || !editing.nameFr?.trim() || !editing.nameAr?.trim()} onClick={save}>{t(editing.id ? "common.save" : "notes.addButton")}</Button>
          </>
        )}
      >
        {editing && (
          <fieldset disabled={!writable} className="grid gap-4">
            {error && <ErrorNote>{error}</ErrorNote>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field name="nameFr" label={t("common.nameFr")} required>{(id) => <Input id={id} dir="ltr" lang="fr" value={editing.nameFr ?? ""} onChange={(e) => set({ nameFr: e.target.value })} autoFocus={!editing.id} />}</Field>
              <Field name="nameAr" label={t("common.nameAr")} required>{(id) => <Input id={id} dir="rtl" lang="ar" value={editing.nameAr ?? ""} onChange={(e) => set({ nameAr: e.target.value })} />}</Field>
            </div>
            <div className="grid gap-2">
              <span className="text-[13px] font-semibold">{t("notes.image")}</span>
              {editing.imageUrl ? (
                <ImageDropTarget busy={uploading} disabled={!writable} onFiles={([f]) => void image(f)}>
                  {(pick) => (
                    <div className="flex flex-wrap items-center gap-4">
                      <span className="bg-poudre size-20 overflow-hidden rounded-xs">
                        <img src={imageUrl(editing.imageUrl ?? "", 160)} alt="" width={80} height={80} className="size-full object-cover" />
                      </span>
                      <Button size="sm" busy={uploading} onClick={pick}>{t("common.replace")}</Button>
                      <Button size="sm" variant="ghost" className="hover:text-alerte" disabled={uploading} onClick={() => void image(null)}>{t("notes.removeImage")}</Button>
                      <p className="text-encre-2 basis-full text-xs">{t("images.dropToReplace")} {t("notes.imageHint")}</p>
                    </div>
                  )}
                </ImageDropTarget>
              ) : (
                <ImageDropzone busy={uploading} disabled={!writable} onFiles={([f]) => void image(f)} hint={t("notes.imageHint")} />
              )}
            </div>
          </fieldset>
        )}
      </Sheet>
    </div>
    </FieldErrors>
  );
}
