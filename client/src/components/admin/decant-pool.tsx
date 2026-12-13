import { useState } from "react";
import { useRevalidator } from "react-router";
import { stock } from "~/services/admin";
import { Button, ErrorNote, Field, Input, Num, Sheet, SheetCancel, cx, useConfirm, useToast } from "~/components/admin/ui";
import { useAdminI18n, useLabels } from "~/components/admin/i18n";
import { errorMessage } from "~/components/admin/form-errors";
import { LIMITS, parseMl } from "@shared/rules.js";
import { useErrorText } from "~/components/admin/form-errors";

/**
 * D-082 / D-084: the two actions on an opened bottle, shared by Stock → Décants and the product
 * editor: « Ouvrir un flacon » (behind a confirmation) and the ml sheet (« Ajuster les ml »).
 */

/**
 * DESIGN.md: 44 px targets on touch screens. The admin's small buttons are 32 px (40 px default);
 * on a coarse pointer an invisible pseudo-element extends the new décant controls to 44 px.
 */
export const TOUCH_SM = "relative pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-1.5 pointer-coarse:after:content-['']";
export const TOUCH_MD = "relative pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-0.5 pointer-coarse:after:content-['']";

/** D-082: an opened bottle, as the ml sheet and the history need it. */
export type PoolTarget = { id: string; name: string; openMl: number; reservedMl: number };


type PoolReason = "CASSE" | "INVENTAIRE";

/** D-082: ml lost from an opened bottle, or measured; never below the ml open orders hold. */
export function PoolSheet({ target, onClose, onDone }: { target: PoolTarget; onClose: () => void; onDone?: (r: { openMl: number; reservedMl: number }) => void }) {
  const toast = useToast();
  const { t, fmt } = useAdminI18n();
  const labels = useLabels();
  const revalidator = useRevalidator();
  const [reason, setReason] = useState<PoolReason>("CASSE");
  const [ml, setMl] = useState("");
  const errorText = useErrorText();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Shared parse (D-092): whole ml only, « 2.5 » refused with a message instead of cut to 2.
  const parsed = parseMl(ml);
  const n = parsed.ok ? (parsed.value ?? Number.NaN) : Number.NaN;
  const mlError = errorText.number(parsed, LIMITS.stockMax);
  const valid = parsed.ok && parsed.value !== null && (reason === "INVENTAIRE" ? n >= 0 : n > 0);
  const after = !valid ? null : reason === "INVENTAIRE" ? n : target.openMl - n;
  const belowReserved = after !== null && after < target.reservedMl;

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await stock.adjustOpenMl(reason === "INVENTAIRE" ? { variantId: target.id, reason, counted: n, note } : { variantId: target.id, reason, ml: n, note });
      toast("success", r.deltaMl === 0 ? t("stock.pool.noDiff") : t("stock.pool.done", { ml: r.openMl }));
      onDone?.(r);
      void revalidator.revalidate();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      dirty={ml !== "" || note.trim() !== "" || reason !== "CASSE"}
      busy={busy}
      title={t("stock.pool.title", { name: target.name })}
      footer={
        <>
          <SheetCancel variant="ghost" />
          <Button variant="primary" className={TOUCH_MD} busy={busy} disabled={belowReserved || Boolean(mlError)} pristine={!valid} onClick={save}>{t("common.save")}</Button>
        </>
      }
    >
      <div className="grid gap-5">
        <dl className="border-trait divide-trait grid grid-cols-3 divide-x rounded-xs border text-center rtl:divide-x-reverse">
          {([["stock.dec.col.open", target.openMl], ["stock.dec.col.reserved", target.reservedMl], ["stock.pool.free", target.openMl - target.reservedMl]] as const).map(([l, v]) => (
            <div key={l} className="p-3">
              <dt className="text-encre-2 text-xs">{t(l)}</dt>
              <dd className="text-xl font-bold"><Num>{fmt.size(v, "ML")}</Num></dd>
            </div>
          ))}
        </dl>
        {error && <ErrorNote>{error}</ErrorNote>}
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-[13px] font-semibold">{t("stock.adj.reason")}</legend>
          {(["CASSE", "INVENTAIRE"] as const).map((r) => (
            <label key={r} className={cx("border-trait flex min-h-11 cursor-pointer gap-3 rounded-xs border px-3 py-2.5 text-sm", reason === r && "border-accent bg-accent-fond")}>
              <input type="radio" name="pool-reason" className="accent-accent mt-0.5 size-4" checked={reason === r} onChange={() => setReason(r)} />
              <span>
                <span className="font-semibold">{labels.stockReason(r)}</span>
                <span className="text-encre-2 block text-xs">{t(`stock.pool.help.${r}`)}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <Field
          label={t(reason === "INVENTAIRE" ? "stock.pool.counted" : "stock.pool.removed")}
          error={mlError ?? (belowReserved ? t("stock.pool.belowReserved", { ml: target.reservedMl }) : undefined)}
          hint={after !== null ? <>{t("stock.pool.after")} <strong><Num>{fmt.size(after, "ML")}</Num></strong></> : undefined}
        >
          {(id, d) => <Input id={id} aria-describedby={d} aria-invalid={belowReserved || undefined} inputMode="numeric" dir="ltr" className="num w-32 pointer-coarse:h-11" value={ml} onChange={(e) => setMl(e.target.value)} autoFocus />}
        </Field>
        <Field label={t("order.status.note")} hint={t("stock.adj.noteHint")}>
          {(id, d) => <Input id={id} aria-describedby={d} value={note} onChange={(e) => setNote(e.target.value)} />}
        </Field>
      </div>
    </Sheet>
  );
}


/** « Ouvrir un flacon »: asks first, opens one sealed bottle, refreshes the page's data. Resolves to the server's answer, or null. */
export function useOpenBottle() {
  const { t } = useAdminI18n();
  const toast = useToast();
  const confirm = useConfirm();
  const revalidator = useRevalidator();
  const [opening, setOpening] = useState<string | null>(null);
  const open = async (target: { id: string; name: string; stock: number; size: number }) => {
    if (!(await confirm({
      title: t("stock.dec.openTitle", { name: target.name }),
      body: t("stock.dec.openBody", { stock: target.stock, after: target.stock - 1, ml: target.size }),
      confirmLabel: t("stock.dec.open"),
    }))) return null;
    setOpening(target.id);
    try {
      const r = await stock.openBottle(target.id);
      toast("success", t("stock.dec.opened", { ml: r.ml }));
      void revalidator.revalidate();
      return r;
    } catch (err) {
      toast("error", errorMessage(err));
      return null;
    } finally {
      setOpening(null);
    }
  };
  return { open, opening };
}
