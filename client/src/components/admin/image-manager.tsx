import { useRef, useState, type DragEvent } from "react";
import { catalog, toApiError } from "~/services/admin";
import type { ProductImage } from "~/types/admin";
import { Button, Input, cx, useConfirm, useToast } from "./ui";
import { useAdminI18n } from "./i18n";

/** Upload (multi-file, drag & drop), reorder (drag or arrow buttons), alt text, delete. First image = cover. */
export function ImageManager({ productId, images, onChange, disabled }: { productId: string; images: ProductImage[]; onChange: (imgs: ProductImage[]) => void; disabled?: boolean }) {
  const toast = useToast();
  const confirm = useConfirm();
  const { t } = useAdminI18n();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropActive, setDropActive] = useState(false);

  const upload = async (files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    try {
      onChange((await catalog.uploadImages(productId, files)).items);
      toast("success", t("images.added", { count: files.length }));
    } catch (err) {
      toast("error", toApiError(err).message);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const reorder = async (ids: string[]) => {
    const prev = images;
    onChange(ids.map((id) => images.find((i) => i.id === id)).filter((i): i is ProductImage => Boolean(i)));
    try {
      onChange((await catalog.orderImages(productId, ids)).items);
    } catch (err) {
      onChange(prev);
      toast("error", toApiError(err).message);
    }
  };
  const move = (id: string, delta: number) => {
    const ids = images.map((i) => i.id);
    const from = ids.indexOf(id);
    const to = from + delta;
    if (to < 0 || to >= ids.length) return;
    ids.splice(to, 0, ...ids.splice(from, 1));
    void reorder(ids);
  };
  const onDropOn = (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    const ids = images.map((i) => i.id);
    ids.splice(ids.indexOf(targetId), 0, ...ids.splice(ids.indexOf(dragId), 1));
    setDragId(null);
    void reorder(ids);
  };
  const remove = async (img: ProductImage) => {
    if (!(await confirm({ title: t("images.deleteConfirm"), danger: true, confirmLabel: t("common.delete") }))) return;
    try {
      await catalog.deleteImage(img.id);
      onChange(images.filter((i) => i.id !== img.id));
    } catch (err) {
      toast("error", toApiError(err).message);
    }
  };
  const saveAlt = async (img: ProductImage, altFr: string) => {
    if ((img.altFr ?? "") === altFr) return;
    try {
      const updated = await catalog.saveImageAlt(img.id, { altFr: altFr || null, altAr: img.altAr });
      onChange(images.map((i) => (i.id === img.id ? updated : i)));
    } catch (err) {
      toast("error", toApiError(err).message);
    }
  };

  const onZoneDrop = (e: DragEvent) => {
    e.preventDefault();
    setDropActive(false);
    if (e.dataTransfer.files.length) void upload([...e.dataTransfer.files]);
  };

  return (
    <div className="grid gap-4">
      {images.length > 0 && (
        <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {images.map((img, i) => (
            <li
              key={img.id}
              draggable={!disabled}
              onDragStart={() => setDragId(img.id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => onDropOn(img.id)}
              className={cx("border-trait bg-nacre grid gap-2 rounded-xs border p-2", dragId === img.id && "opacity-50")}
            >
              <div className="bg-poudre relative aspect-[4/5] overflow-hidden rounded-xs">
                <img src={img.url} alt={img.altFr ?? ""} className="size-full object-contain" loading="lazy" />
                {i === 0 && <span className="bg-nacre text-encre border-trait absolute inset-s-1.5 top-1.5 border rounded-xs px-1.5 py-0.5 text-micro font-semibold">{t("images.cover")}</span>}
              </div>
              <Input defaultValue={img.altFr ?? ""} onBlur={(e) => saveAlt(img, e.target.value.trim())} placeholder={t("images.alt")} aria-label={t("images.altOf", { n: i + 1 })} className="h-8 text-xs" disabled={disabled} />
              {!disabled && (
                <div className="flex items-center justify-between">
                  <div className="flex gap-1">
                    <Button size="sm" variant="ghost" onClick={() => move(img.id, -1)} disabled={i === 0} aria-label={t("images.before")}><span aria-hidden className="rtl:-scale-x-100">←</span></Button>
                    <Button size="sm" variant="ghost" onClick={() => move(img.id, 1)} disabled={i === images.length - 1} aria-label={t("images.after")}><span aria-hidden className="rtl:-scale-x-100">→</span></Button>
                  </div>
                  <Button size="sm" variant="ghost" className="hover:text-alerte" onClick={() => remove(img)}>{t("common.delete")}</Button>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
      {!disabled && (
        <div
          onDragOver={(e) => { e.preventDefault(); setDropActive(true); }}
          onDragLeave={() => setDropActive(false)}
          onDrop={onZoneDrop}
          className={cx("border-trait-fort grid justify-items-start gap-2 rounded-xs border border-dashed px-5 py-6 text-sm", dropActive && "border-accent bg-accent-fond")}
        >
          <p className="font-semibold">{t("images.drop")}</p>
          <p className="text-encre-2 text-xs">{t("images.rules")}</p>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple hidden onChange={(e) => upload([...(e.target.files ?? [])])} />
          <Button size="sm" busy={busy} onClick={() => fileRef.current?.click()}>{t("images.choose")}</Button>
        </div>
      )}
    </div>
  );
}
