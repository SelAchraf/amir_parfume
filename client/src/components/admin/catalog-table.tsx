import type { ReactNode } from "react";
import { imageUrl } from "~/lib/image";
import { Button, cx, useToast } from "./ui";
import { useAdminI18n } from "./i18n";

/**
 * Catalogue tables (categories, brands, attributes, notes) share one row model:
 * the whole row opens the edit sheet, through a real button in the name cell whose hit area is
 * stretched over the row (`ROW_OPEN`); buttons and chips in the row sit above it (`ABOVE`),
 * so they keep their own action and a click on them never opens the row. Only the controls are
 * lifted, never a whole cell, so the empty space around them still opens the row.
 */
export const TABLE = "w-full text-sm";
export const TH = "px-3 py-2.5 text-start font-semibold";
export const ROW = "hover:bg-papier relative cursor-pointer transition-colors";
export const ROW_OPEN =
  "cursor-pointer text-start font-semibold after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:outline-solid focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-accent";
export const ABOVE = "relative z-10";

/** Edit + delete at the end of a row. Delete is refused with the reason while products use the item. */
export function RowActions({ onEdit, onDelete, used, blockedMessage, label }: { onEdit: () => void; onDelete: () => void; used: number; blockedMessage: string; label: string }) {
  const { t } = useAdminI18n();
  const toast = useToast();
  const blocked = used > 0;
  return (
    <span className={cx(ABOVE, "inline-flex gap-1")}>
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
    <span className={cx("size-10 shrink-0 overflow-hidden rounded-xs", fit === "contain" ? "border-trait bg-nacre border p-1" : "bg-poudre")}>
      <img src={imageUrl(src, 80)} alt="" width={40} height={40} loading="lazy" decoding="async" className={cx("size-full", fit === "contain" ? "object-contain" : "object-cover")} />
    </span>
  );
}
