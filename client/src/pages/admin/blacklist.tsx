import { useState } from "react";
import { useRevalidator } from "react-router";
import type { Route } from "./+types/blacklist";
import { blacklist, toApiError } from "~/services/admin";
import { Button, EmptyState, ErrorNote, Field, Input, PageHeader, Panel, useToast } from "~/components/admin/ui";
import { formatDateTime } from "~/components/admin/labels";
import { isAlgerianMobile } from "~/lib/phone";

export const meta: Route.MetaFunction = () => [{ title: "Numéros bloqués — Amir Parfume" }];

export async function clientLoader() {
  return { items: await blacklist.list() };
}

export default function Blacklist({ loaderData }: Route.ComponentProps) {
  const { items } = loaderData;
  const toast = useToast();
  const revalidator = useRevalidator();
  const [phone, setPhone] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const add = async () => {
    setBusy("add");
    setError(null);
    try {
      await blacklist.add(phone, reason);
      toast("success", "Numéro bloqué.");
      setPhone("");
      setReason("");
      void revalidator.revalidate();
    } catch (err) {
      const e = toApiError(err);
      setError(e.details?.map((d) => d.message).join(" · ") || e.message);
    } finally {
      setBusy(null);
    }
  };
  const remove = async (p: string) => {
    setBusy(p);
    try {
      await blacklist.remove(p);
      toast("success", "Numéro débloqué.");
      void revalidator.revalidate();
    } catch (err) {
      toast("error", toApiError(err).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="max-w-4xl">
      <PageHeader title="Numéros bloqués" description="Ces numéros ne peuvent plus commander sur le site ; le client est invité à vous écrire sur WhatsApp." />
      <div className="grid gap-5">
        <Panel title="Bloquer un numéro">
          {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
          <form
            className="grid items-end gap-3 sm:grid-cols-[14rem_1fr_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              void add();
            }}
          >
            <Field label="Téléphone mobile" required>{(id) => <Input id={id} inputMode="tel" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0661 23 45 67" />}</Field>
            <Field label="Motif">{(id) => <Input id={id} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex. : trois colis refusés" />}</Field>
            <Button type="submit" variant="danger" busy={busy === "add"} disabled={!isAlgerianMobile(phone)}>Bloquer</Button>
          </form>
        </Panel>
        <div className="border-trait bg-blanc rounded-xs border">
          {items.length === 0 ? (
            <EmptyState title="Aucun numéro bloqué" body="Bloquez un numéro depuis une commande (« Ce numéro ») ou avec le formulaire ci-dessus." />
          ) : (
            <ul className="divide-trait divide-y">
              {items.map((b) => (
                <li key={b.phoneNormalized} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
                  <span>
                    <span className="num font-semibold" dir="ltr">{b.phoneDisplay}</span>
                    {b.reason && <span className="text-encre-2"> · {b.reason}</span>}
                    <span className="text-encre-2 block text-xs">
                      <span className="num">{formatDateTime(b.createdAt)}</span>
                      {b.createdBy ? ` · ${b.createdBy.name}` : ""}
                    </span>
                  </span>
                  <Button size="sm" busy={busy === b.phoneNormalized} onClick={() => remove(b.phoneNormalized)}>Débloquer</Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
