import { useState } from "react";
import { catalog } from "~/services/admin";
import type { ProductImage, StagedImage } from "~/types/admin";
import { Button, Input, cx, useConfirm, useToast } from "./ui";
import { useAdminI18n } from "./i18n";
import { ImageDropzone } from "./image-dropzone";
import { uploadEach } from "./upload-each";
import { errorMessage } from "~/components/admin/form-errors";

export const MAX_PRODUCT_IMAGES = 12;

/** A photo of a product that does not exist yet: uploaded, held by the form until its first save (D-059). */
const pendingImage = (img: StagedImage, sort: number): ProductImage => ({ ...img, altFr: null, altAr: null, sort });

/**
 * Upload (multi-file, drag & drop), reorder (drag or arrow buttons), alt text, delete. First image = cover.
 *
 * With a `productId`, every change is saved at once. Without one (the create form), the same
 * actions only change the list the form holds: files are uploaded as pending images, and the
 * form's first save attaches them, in this order and with this alt text.
 */
/**
 * `fallbackAlt`: what the shop shows for a photo with no alt (« Lattafa Khamrah »), as the field's placeholder (SEO P4).
 */
export function ImageManager({ productId, images, onChange, disabled, fallbackAlt }: { productId?: string; images: ProductImage[]; onChange: (imgs: ProductImage[]) => void; disabled?: boolean; fallbackAlt?: string }) {
  const toast = useToast();
  const confirm = useConfirm();
  const { t } = useAdminI18n();
  const [busy, setBusy] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);

  const upload = async (files: File[]) => {
    if (!files.length) return;
    if (images.length + files.length > MAX_PRODUCT_IMAGES) {
      toast("error", t("images.tooMany", { max: MAX_PRODUCT_IMAGES }));
      return;
    }
    setBusy(true);
    // One request per photo (security audit S14): each appears as soon as it is stored.
    let list = images;
    const { sent, error } = await uploadEach(
      files,
      async (file) =>
        productId
          ? (await catalog.uploadImages(productId, [file])).items
          : [...list, ...(await catalog.stageImages("product", [file])).map((img, i) => pendingImage(img, list.length + i))],
      (next) => {
        list = next;
        onChange(next);
      },
    );
    if (sent) toast("success", t("images.added", { count: sent }));
    if (error) toast("error", errorMessage(error));
    setBusy(false);
  };

  const reorder = async (ids: string[]) => {
    const prev = images;
    onChange(ids.map((id) => images.find((i) => i.id === id)).filter((i): i is ProductImage => Boolean(i)));
    if (!productId) return;
    try {
      onChange((await catalog.orderImages(productId, ids)).items);
    } catch (err) {
      onChange(prev);
      toast("error", errorMessage(err));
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
    if (!productId) {
      onChange(images.filter((i) => i.id !== img.id));
      void catalog.discardStaged(img.id);
      return;
    }
    try {
      await catalog.deleteImage(img.id);
      onChange(images.filter((i) => i.id !== img.id));
    } catch (err) {
      toast("error", errorMessage(err));
    }
  };
  const saveAlt = async (img: ProductImage, altFr: string) => {
    if ((img.altFr ?? "") === altFr) return;
    if (!productId) {
      onChange(images.map((i) => (i.id === img.id ? { ...i, altFr: altFr || null } : i)));
      return;
    }
    try {
      const updated = await catalog.saveImageAlt(img.id, { altFr: altFr || null, altAr: img.altAr });
      onChange(images.map((i) => (i.id === img.id ? updated : i)));
    } catch (err) {
      toast("error", errorMessage(err));
    }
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
              className={cx("border-trait bg-nacre grid grid-cols-1 gap-2 rounded-xs border p-2", dragId === img.id && "opacity-50")}
            >
              <div className="bg-poudre relative aspect-[4/5] overflow-hidden rounded-xs">
                <img src={img.url} alt={img.altFr ?? ""} className="size-full object-contain" loading="lazy" />
                {i === 0 && <span className="bg-nacre text-encre border-trait absolute inset-s-1.5 top-1.5 border rounded-xs px-1.5 py-0.5 text-micro font-semibold">{t("images.cover")}</span>}
              </div>
              <Input defaultValue={img.altFr ?? ""} onBlur={(e) => saveAlt(img, e.target.value.trim())} placeholder={fallbackAlt || t("images.alt")} aria-label={t("images.altOf", { n: i + 1 })} className="h-8 text-xs pointer-coarse:h-10" disabled={disabled} />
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
      {!disabled && <ImageDropzone multiple busy={busy} onFiles={(files) => void upload(files)} hint={productId ? t("images.hint") : `${t("images.hint")} ${t("images.pendingNote")}`} />}
    </div>
  );
}
