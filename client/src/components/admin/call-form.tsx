import { useState } from "react";
import { orders } from "~/services/admin";
import type { CallOutcome, OrderDetail } from "~/types/admin";
import { Badge, Button, Field, Input, Textarea, cx, useConfirm, useToast } from "./ui";
import { useAdminI18n } from "./i18n";
import { errorMessage } from "~/components/admin/form-errors";

/** Quick callback slots, in Algiers time (the shop's clock). */
function slot(kind: "1h" | "3h" | "evening" | "tomorrow"): Date {
  const d = new Date();
  if (kind === "1h") return new Date(d.getTime() + 3_600_000);
  if (kind === "3h") return new Date(d.getTime() + 3 * 3_600_000);
  const t = new Date(d);
  if (kind === "tomorrow") t.setDate(t.getDate() + 1);
  t.setHours(kind === "evening" ? 19 : 10, 0, 0, 0);
  return t;
}
const SLOTS = ["1h", "3h", "evening", "tomorrow"] as const;

const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

/**
 * One tap per call outcome. « Confirmée » confirms the order; « Annulée » (with a reason) and
 * « Faux numéro » (after a question) cancel it and release the stock (server side, D-009). « À rappeler » asks when.
 */
export function CallForm({ orderId, onDone, compact }: { orderId: string; onDone: (o: OrderDetail) => void; compact?: boolean }) {
  const toast = useToast();
  const confirm = useConfirm();
  const { t } = useAdminI18n();
  const [mode, setMode] = useState<null | "RAPPELER" | "ANNULEE">(null);
  const [note, setNote] = useState("");
  const [reasonError, setReasonError] = useState<string>();
  const [when, setWhen] = useState(() => localInput(slot("1h")));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState<CallOutcome | null>(null);

  const send = async (outcome: CallOutcome, extra: { callbackAt?: string; cancelReason?: string } = {}) => {
    setBusy(outcome);
    try {
      const o = await orders.logCall(orderId, { outcome, ...(note.trim() ? { note: note.trim() } : {}), ...extra });
      toast("success", t(outcome === "CONFIRMEE" ? "call.confirmed" : outcome === "ANNULEE" || outcome === "FAUX_NUMERO" ? "call.cancelled" : "call.logged", { number: o.number }));
      setMode(null);
      setNote("");
      setReason("");
      onDone(o);
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  // Cancels the order for good, so it asks first like « Annulée » asks for a reason.
  const wrongNumber = async () => {
    const ok = await confirm({ title: t("call.wrongNumberAsk.title"), body: t("call.wrongNumberAsk.body"), danger: true, confirmLabel: t("enum.statusAction.ANNULEE"), cancelLabel: t("call.wrongNumberAsk.keep") });
    if (ok) await send("FAUX_NUMERO");
  };

  return (
    <div className="grid gap-3">
      <div className={cx("grid gap-2", compact ? "grid-cols-2 sm:grid-cols-5" : "grid-cols-2 sm:grid-cols-3 2xl:grid-cols-5")}>
        <Button variant={mode ? "secondary" : "primary"} className="col-span-2 sm:col-span-1" busy={busy === "CONFIRMEE"} disabled={!!busy} onClick={() => send("CONFIRMEE")}>
          {t("call.btn.confirmed")}
        </Button>
        <Button busy={busy === "PAS_DE_REPONSE"} disabled={!!busy} onClick={() => send("PAS_DE_REPONSE")}>{t("call.btn.noAnswer")}</Button>
        <Button aria-expanded={mode === "RAPPELER"} disabled={!!busy} onClick={() => setMode(mode === "RAPPELER" ? null : "RAPPELER")}>{t("call.btn.callback")}</Button>
        <Button variant="danger" aria-expanded={mode === "ANNULEE"} disabled={!!busy} onClick={() => setMode(mode === "ANNULEE" ? null : "ANNULEE")}>{t("call.btn.cancelled")}</Button>
        <Button variant="danger" busy={busy === "FAUX_NUMERO"} disabled={!!busy} onClick={wrongNumber}>{t("call.btn.wrongNumber")}</Button>
      </div>

      {mode === "RAPPELER" && (
        <div className="border-trait bg-papier grid gap-3 rounded-xs border p-3">
          <div className="flex flex-wrap gap-2">
            {SLOTS.map((k) => (
              <Button key={k} size="sm" onClick={() => setWhen(localInput(slot(k)))}>{t(`call.slot.${k}`)}</Button>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <Field label={t("call.when")} required className="min-w-52 flex-1">
              {(id) => <Input id={id} type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />}
            </Field>
            <Button variant="primary" busy={busy === "RAPPELER"} disabled={!when} onClick={() => send("RAPPELER", { callbackAt: new Date(when).toISOString() })}>
              {t("call.schedule")}
            </Button>
          </div>
        </div>
      )}

      {mode === "ANNULEE" && (
        <div className="border-alerte/30 bg-alerte-fond grid gap-3 rounded-xs border p-3">
          <Field label={t("call.reason")} required hint={t("call.reasonHint")} error={reasonError}>
            {(id, d) => <Input id={id} aria-describedby={d} value={reason} onChange={(e) => { setReason(e.target.value); setReasonError(undefined); }} placeholder={t("call.reasonPlaceholder")} />}
          </Field>
          <div>
            <Button variant="danger" busy={busy === "ANNULEE"} onClick={() => {
                // Say why instead of a dead button (D-092): the server wants a reason of 2 characters or more.
                if (reason.trim().length < 2) return setReasonError(reason.trim() ? t("errors.TOO_SHORT", { min: 2 }) : t("errors.REQUIRED"));
                void send("ANNULEE", { cancelReason: reason.trim() });
              }}>
              {t("enum.statusAction.ANNULEE")}
            </Button>
          </div>
        </div>
      )}

      <Field label={t("call.note")}>
        {(id) => <Textarea id={id} value={note} onChange={(e) => setNote(e.target.value)} rows={2} className="min-h-0" placeholder={t("call.notePlaceholder")} />}
      </Field>
    </div>
  );
}

/** « À rappeler » (D-009): red once the time has come, amber while it is still ahead. */
export function CallbackBadge({ at }: { at: string }) {
  const { t, fmt } = useAdminI18n();
  const [now] = useState(() => Date.now());
  const due = new Date(at).getTime() <= now;
  return <Badge tone={due ? "danger" : "warning"}>{t(due ? "order.callback.due" : "order.callback.later", { at: fmt.short(at) })}</Badge>;
}
