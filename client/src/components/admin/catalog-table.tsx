import type { ReactNode } from "react";
import { imageUrl } from "~/lib/image";
import { Button, NUM_COL, cx, useToast } from "./ui";
import { useAdminI18n } from "./i18n";

/**
 * Catalogue tables (products, categories, brands, attributes, notes) share one row model: a row is
 * read, not clicked. The editor opens from the row's « Modifier » button only (`RowActions`), so a
 * click meant to select text or reach a chip never opens a sheet by accident. Rows keep a hover tint
 * to help the eye follow a line across the columns.
 */
export const TABLE = "w-full text-sm";
export const TH = "px-3 py-2.5 text-start font-semibold";
/** Header of a numeric column; its cells take `TD_NUM`. */
export const TH_NUM = cx("px-3 py-2.5 font-semibold", NUM_COL);
export const TD_NUM = cx("num", NUM_COL);
export const ROW = "hover:bg-papier transition-colors";

/**
 * Edit + delete at the end of a row. Delete is refused with the reason while products use the item.
 * Without `catalog:write` (`readOnly`), one « Voir » button opens the same sheet or page, read-only.
 */
export function RowActions({ onEdit, onDelete, used, blockedMessage, label, readOnly }: { onEdit: () => void; onDelete: () => void; used: number; blockedMessage: string; label: string; readOnly?: boolean }) {
  const { t } = useAdminI18n();
  const toast = useToast();
  const blocked = used > 0;
  if (readOnly) {
    return <Button size="sm" variant="ghost" onClick={onEdit} aria-label={`${t("common.view")} · ${label}`}>{t("common.view")}</Button>;
  }
  return (
    <span className="inline-flex gap-1">
      <Button size="sm" variant="ghost" onClick={onEdit} aria-label={`${t("common.edit")} · ${label}`}>{t("common.edit")}</Button>
      <Button
        size="sm"
        variant="ghost"
        className={blocked ? undefined : "hover:text-alerte"}
        aria-disabled={blocked || undefined}
        aria-label={`${t("common.delete")} · ${label}`}
        title={blocked ? blockedMessage : undefined}
        onClick={() => (blocked ? toast("error", blockedMessage) : onDelete())}
      >
        {t("common.delete")}
      </Button>
    </span>
  );
}

/**
 * A 40 × 40 thumbnail through `lib/image` (Cloudinary f_auto,q_auto at 2× for sharp screens).
 * Without a picture: the item's initial on a neutral ground, so rows keep one rhythm.
 */
export function Thumb({ src, name, fit = "cover" }: { src: string | null | undefined; name: string; fit?: "cover" | "contain" }): ReactNode {
  if (!src) {
    return (
      <span aria-hidden className="bg-poudre text-encre-2 grid size-10 shrink-0 place-items-center rounded-xs text-sm font-semibold uppercase">
        {Array.from(name.trim())[0] ?? "·"}
      </span>
    );
  }
  return (
    <span className={cx("block size-10 shrink-0 overflow-hidden rounded-xs", fit === "contain" ? "border-trait bg-nacre border p-1" : "bg-poudre")}>
      <img src={imageUrl(src, 80)} alt="" width={40} height={40} loading="lazy" decoding="async" className={cx("size-full", fit === "contain" ? "object-contain mix-blend-multiply" : "object-cover")} />
    </span>
  );
}
