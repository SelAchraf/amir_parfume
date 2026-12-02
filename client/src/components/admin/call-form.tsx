import { useState } from "react";
import { orders, toApiError } from "~/services/admin";
import type { CallOutcome, OrderDetail } from "~/types/admin";
import { Button, Field, Input, Textarea, cx, useToast } from "./ui";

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
const SLOTS = [
  ["1h", "Dans 1 h"],
  ["3h", "Dans 3 h"],
  ["evening", "Ce soir 19 h"],
  ["tomorrow", "Demain 10 h"],
] as const;

const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

/**
 * One tap per call outcome. « Confirmée » confirms the order; « Annulée » and « Faux numéro »
 * cancel it and release the stock (server side, D-009). « À rappeler » asks when.
 */
export function CallForm({ orderId, onDone, compact }: { orderId: string; onDone: (o: OrderDetail) => void; compact?: boolean }) {
  const toast = useToast();
  const [mode, setMode] = useState<null | "RAPPELER" | "ANNULEE">(null);
  const [note, setNote] = useState("");
  const [when, setWhen] = useState(() => localInput(slot("1h")));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState<CallOutcome | null>(null);

  const send = async (outcome: CallOutcome, extra: { callbackAt?: string; cancelReason?: string } = {}) => {
    setBusy(outcome);
    try {
      const o = await orders.logCall(orderId, { outcome, ...(note.trim() ? { note: note.trim() } : {}), ...extra });
      toast("success", outcome === "CONFIRMEE" ? `Commande ${o.number} confirmée.` : outcome === "ANNULEE" || outcome === "FAUX_NUMERO" ? `Commande ${o.number} annulée, stock libéré.` : "Appel enregistré.");
      setMode(null);
      setNote("");
      setReason("");
      onDone(o);
    } catch (err) {
      toast("error", toApiError(err).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="grid gap-3">
      <div className={cx("grid gap-2", compact ? "grid-cols-2 sm:grid-cols-5" : "grid-cols-2 sm:grid-cols-3 xl:grid-cols-5")}>
        <Button variant="primary" className="col-span-2 sm:col-span-1" busy={busy === "CONFIRMEE"} disabled={!!busy} onClick={() => send("CONFIRMEE")}>
          Confirmée
        </Button>
        <Button busy={busy === "PAS_DE_REPONSE"} disabled={!!busy} onClick={() => send("PAS_DE_REPONSE")}>Pas de réponse</Button>
        <Button aria-expanded={mode === "RAPPELER"} disabled={!!busy} onClick={() => setMode(mode === "RAPPELER" ? null : "RAPPELER")}>À rappeler</Button>
        <Button variant="danger" aria-expanded={mode === "ANNULEE"} disabled={!!busy} onClick={() => setMode(mode === "ANNULEE" ? null : "ANNULEE")}>Annulée</Button>
        <Button variant="danger" busy={busy === "FAUX_NUMERO"} disabled={!!busy} onClick={() => send("FAUX_NUMERO")}>Faux numéro</Button>
      </div>

      {mode === "RAPPELER" && (
        <div className="border-trait bg-papier grid gap-3 rounded-xs border p-3">
          <div className="flex flex-wrap gap-2">
            {SLOTS.map(([k, label]) => (
              <Button key={k} size="sm" onClick={() => setWhen(localInput(slot(k)))}>{label}</Button>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <Field label="Rappeler le" className="min-w-52 flex-1">
              {(id) => <Input id={id} type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />}
            </Field>
            <Button variant="primary" busy={busy === "RAPPELER"} disabled={!when} onClick={() => send("RAPPELER", { callbackAt: new Date(when).toISOString() })}>
              Planifier le rappel
            </Button>
          </div>
        </div>
      )}

      {mode === "ANNULEE" && (
        <div className="border-alerte/30 bg-alerte-fond grid gap-3 rounded-xs border p-3">
          <Field label="Motif d’annulation" required hint="Visible dans l’historique de la commande.">
            {(id, d) => <Input id={id} aria-describedby={d} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex. : a commandé ailleurs, prix trop élevé" />}
          </Field>
          <div>
            <Button variant="danger" busy={busy === "ANNULEE"} disabled={reason.trim().length < 2} onClick={() => send("ANNULEE", { cancelReason: reason.trim() })}>
              Annuler la commande
            </Button>
          </div>
        </div>
      )}

      <Field label="Note d’appel (facultatif)">
        {(id) => <Textarea id={id} value={note} onChange={(e) => setNote(e.target.value)} rows={2} className="min-h-0" placeholder="Ex. : préfère être livré après 17 h" />}
      </Field>
    </div>
  );
}
