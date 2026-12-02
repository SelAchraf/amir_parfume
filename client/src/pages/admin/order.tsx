import { useState } from "react";
import { Link, useRevalidator } from "react-router";
import type { Route } from "./+types/order";
import { blacklist, catalog, delivery, orders, toApiError } from "~/services/admin";
import { formatDA } from "~/lib/format";
import { whatsappLink } from "~/lib/phone";
import { Badge, Button, ErrorNote, Field, Input, PageHeader, Panel, Select, Sheet, Textarea, cx, useToast } from "~/components/admin/ui";
import { CallForm } from "~/components/admin/call-form";
import { CALL_OUTCOMES, DELIVERY_MODES, ORDER_STATUSES, STATUS_ACTIONS, STATUS_TONE, concentrationLabel, formatDateTime, formatShort } from "~/components/admin/labels";
import type { Commune, OrderDetail, OrderStatus, ProductRow } from "~/types/admin";
import { useCan } from "./layout";

export const meta: Route.MetaFunction = ({ loaderData }) => [{ title: `${loaderData?.order.number ?? "Commande"} — Amir Parfume` }];

export async function clientLoader({ params }: Route.ClientLoaderArgs) {
  return { order: await orders.get(params.id) };
}

const HOLDING: OrderStatus[] = ["NOUVELLE", "CONFIRMEE", "PREPAREE"];
/** Calls that can still confirm or cancel; once shipped, the outcome buttons would mean nothing. */
const CALLABLE: OrderStatus[] = ["NOUVELLE", "CONFIRMEE", "PREPAREE"];

export default function Order({ loaderData }: Route.ComponentProps) {
  const [order, setOrder] = useState<{ from: OrderDetail; current: OrderDetail }>({ from: loaderData.order, current: loaderData.order });
  // A revalidation (new loader data) wins over the local copy.
  const o = order.from === loaderData.order ? order.current : loaderData.order;
  const update = (next: OrderDetail) => setOrder({ from: loaderData.order, current: next });
  const can = useCan();
  const writable = can("orders:write");
  const editableLines = writable && o.source === "WEB" && HOLDING.includes(o.status);
  const editableCustomer = writable && o.source === "WEB" && HOLDING.includes(o.status);

  return (
    <div>
      <PageHeader
        // Order numbers are data: Manrope tabular figures (Bodoni's hairline hyphen disappears at this size).
        title={<span className="num font-sans text-[1.75rem] font-bold tracking-tight">{o.number}</span>}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={STATUS_TONE[o.status]}>{ORDER_STATUSES[o.status]}</Badge>
            {o.isFlaggedDuplicate && <Badge tone="danger">Doublon possible</Badge>}
            <span className="num">{formatDateTime(o.createdAt)}</span> · {o.source === "WEB" ? "Commande du site" : `Vente boutique${o.seller ? ` (${o.seller.name})` : ""}`}
          </span>
        }
        actions={
          <>
            {o.source === "BOUTIQUE" && (
              <a href={`/admin/caisse/ticket/${o.id}`} target="_blank" rel="noopener" className="border-trait-fort bg-blanc text-encre hover:border-encre inline-flex h-10 items-center rounded-xs border px-4 text-sm font-semibold no-underline">
                Réimprimer le ticket
              </a>
            )}
            <a href={`/admin/commandes/${o.id}/imprimer?doc=commande`} target="_blank" rel="noopener" className="border-trait-fort bg-blanc text-encre hover:border-encre inline-flex h-10 items-center rounded-xs border px-4 text-sm font-semibold no-underline">
              Imprimer la facture
            </a>
            {o.source === "WEB" && (
              <a href={`/admin/commandes/${o.id}/imprimer?doc=livraison`} target="_blank" rel="noopener" className="border-trait-fort bg-blanc text-encre hover:border-encre inline-flex h-10 items-center rounded-xs border px-4 text-sm font-semibold no-underline">
                Bon de livraison
              </a>
            )}
          </>
        }
      />
      {o.status === "ANNULEE" && o.cancelReason && (
        <div className="mb-5">
          <ErrorNote>Commande annulée : {o.cancelReason}</ErrorNote>
        </div>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(320px,1fr)]">
        <div className="grid gap-5">
          <Items order={o} editable={editableLines} onSaved={update} />
          {CALLABLE.includes(o.status) && can("orders:confirm") && (
            <Panel title="Appel de confirmation" description="Chaque appel est enregistré avec son résultat.">
              <CallForm orderId={o.id} onDone={update} />
            </Panel>
          )}
          <Timeline order={o} />
        </div>
        <div className="grid gap-5">
          <StatusPanel key={o.status} order={o} onSaved={update} />
          <Customer order={o} editable={editableCustomer} onSaved={update} />
          <Shipment key={`${o.carrierName}|${o.trackingNumber}`} order={o} editable={writable && !["LIVREE", "RETOURNEE", "ANNULEE"].includes(o.status)} onSaved={update} />
          {o.phoneNormalized && <SamePhone order={o} canBlock={writable} />}
        </div>
      </div>
    </div>
  );
}

// ───────────── Items ─────────────

type Line = { variantId: string; qty: number; label: string; name: string; unitPriceDa: number; max: number };

function Items({ order: o, editable, onSaved }: { order: OrderDetail; editable: boolean; onSaved: (o: OrderDetail) => void }) {
  const toast = useToast();
  const [lines, setLines] = useState<Line[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<ProductRow[]>([]);

  const start = () =>
    setLines(
      o.items
        .filter((i) => i.variantId && i.variant)
        .map((i) => ({
          variantId: i.variantId as string, qty: i.qty, label: i.variantLabelSnapshot, name: i.productNameSnapshot, unitPriceDa: i.unitPriceDa,
          // This order already holds its own units, so they count as available to it.
          max: (i.variant ? i.variant.stock - i.variant.reserved : 0) + i.qty,
        })),
    );
  const find = async () => {
    if (search.trim().length < 2) return;
    try {
      setResults((await catalog.products({ q: search.trim(), status: "ACTIVE", pageSize: 8 })).items);
    } catch (err) {
      toast("error", toApiError(err).message);
    }
  };
  const save = async () => {
    if (!lines) return;
    setBusy(true);
    try {
      onSaved(await orders.setItems(o.id, lines.map(({ variantId, qty }) => ({ variantId, qty }))));
      toast("success", "Articles mis à jour, totaux recalculés.");
      setLines(null);
      setResults([]);
      setSearch("");
    } catch (err) {
      toast("error", toApiError(err).message);
    } finally {
      setBusy(false);
    }
  };
  const total = lines ? lines.reduce((s, l) => s + l.unitPriceDa * l.qty, 0) : o.subtotalDa;

  return (
    <Panel
      title="Articles"
      actions={editable && !lines && <Button size="sm" onClick={start}>Modifier les articles</Button>}
    >
      {!lines ? (
        <table className="w-full text-sm">
          <thead className="text-encre-2 text-xs">
            <tr>
              <th className="pb-2 text-start font-semibold">Produit</th>
              <th className="hidden pb-2 text-end font-semibold sm:table-cell">Prix</th>
              <th className="ps-3 pb-2 text-end font-semibold">Qté</th>
              <th className="pb-2 text-end font-semibold">Total</th>
            </tr>
          </thead>
          <tbody className="divide-trait divide-y">
            {o.items.map((i) => (
              <tr key={i.id}>
                <td className="py-2.5 pe-3">
                  <span className="flex items-center gap-3">
                    <span className="bg-noir size-10 shrink-0 overflow-hidden rounded-xs">
                      {i.variant?.product.images[0] && <img src={i.variant.product.images[0].url} alt="" width={40} height={40} className="size-full object-cover" />}
                    </span>
                    <span>
                      {i.variant ? <Link to={`/admin/produits/${i.variant.product.id}`} className="font-semibold no-underline hover:underline">{i.productNameSnapshot}</Link> : <span className="font-semibold">{i.productNameSnapshot}</span>}
                      <span className="text-encre-2 num block text-xs">
                        {i.variantLabelSnapshot}
                        <span className="hidden sm:inline">{i.variant ? ` · ${i.variant.sku}` : ""}</span>
                        {!i.variant && " · retiré du catalogue"}
                      </span>
                    </span>
                  </span>
                </td>
                <td className="num hidden py-2.5 text-end whitespace-nowrap sm:table-cell">{formatDA(i.unitPriceDa)}</td>
                <td className="num ps-3 py-2.5 text-end">{i.qty}</td>
                <td className="num ps-3 py-2.5 text-end font-semibold whitespace-nowrap">{formatDA(i.lineTotalDa)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="grid gap-4">
          <ul className="divide-trait divide-y">
            {lines.map((l, idx) => (
              <li key={l.variantId} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="font-semibold">{l.name}</span> <span className="text-encre-2 num">{l.label}</span>
                  <span className="text-encre-2 num block text-xs">{formatDA(l.unitPriceDa)} · {l.max} disponible(s)</span>
                </span>
                <Input
                  type="number"
                  min={1}
                  max={Math.min(50, l.max)}
                  value={l.qty}
                  aria-label={`Quantité ${l.name} ${l.label}`}
                  onChange={(e) => setLines(lines.map((x, j) => (j === idx ? { ...x, qty: Math.max(1, Math.trunc(Number(e.target.value) || 1)) } : x)))}
                  className="num w-20 text-end"
                />
                <Button size="sm" variant="ghost" onClick={() => setLines(lines.filter((_, j) => j !== idx))} disabled={lines.length === 1}>
                  Retirer
                </Button>
              </li>
            ))}
          </ul>
          <div className="border-trait grid gap-2 rounded-xs border p-3">
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void find();
              }}
            >
              <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Ajouter un article : nom, marque ou code-barres" aria-label="Rechercher un article à ajouter" />
              <Button type="submit">Chercher</Button>
            </form>
            {results.length > 0 && (
              <ul className="grid gap-1">
                {results.flatMap((p) =>
                  p.variants
                    .filter((v) => v.isActive && !lines.some((l) => l.variantId === v.id))
                    .map((v) => {
                      const avail = v.stock - v.reserved;
                      return (
                        <li key={v.id}>
                          <button
                            type="button"
                            disabled={avail <= 0}
                            onClick={() => setLines([...lines, { variantId: v.id, qty: 1, name: `${p.brand.name} ${p.nameFr}`, label: `${v.concentration ? `${concentrationLabel(v.concentration)} ` : ""}${v.size} ${v.sizeUnit === "G" ? "g" : "ml"}`, unitPriceDa: v.priceDa, max: avail }])}
                            className="hover:bg-papier flex w-full items-center justify-between gap-3 rounded-xs px-2 py-1.5 text-start text-sm disabled:opacity-50"
                          >
                            <span>
                              {p.brand.name} {p.nameFr} <span className="text-encre-2 num">{v.size} {v.sizeUnit === "G" ? "g" : "ml"}</span>
                            </span>
                            <span className="num text-encre-2 text-xs whitespace-nowrap">{avail > 0 ? `${formatDA(v.priceDa)} · ${avail} dispo` : "Rupture"}</span>
                          </button>
                        </li>
                      );
                    }),
                )}
              </ul>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <span className="text-encre-2 me-auto text-xs">Les articles déjà commandés gardent leur prix ; les ajouts prennent le prix actuel. Le stock réservé suit les quantités.</span>
            <Button variant="ghost" onClick={() => setLines(null)}>Annuler</Button>
            <Button variant="primary" busy={busy} onClick={save}>Enregistrer les articles</Button>
          </div>
        </div>
      )}
      <dl className="border-trait mt-4 grid gap-1 border-t pt-3 text-sm sm:ms-auto sm:max-w-xs">
        <div className="flex justify-between"><dt className="text-encre-2">Sous-total</dt><dd className="num">{formatDA(total)}</dd></div>
        {o.source === "WEB" && <div className="flex justify-between"><dt className="text-encre-2">Livraison ({DELIVERY_MODES[o.deliveryMode].toLowerCase()})</dt><dd className="num">{formatDA(o.deliveryFeeDa)}</dd></div>}
        {o.discountDa > 0 && <div className="flex justify-between"><dt className="text-encre-2">Remise</dt><dd className="num">−{formatDA(o.discountDa)}</dd></div>}
        <div className="flex justify-between text-base font-bold"><dt>{o.source === "WEB" ? "À encaisser" : "Total encaissé"}</dt><dd className="num">{formatDA(total - o.discountDa + o.deliveryFeeDa)}</dd></div>
        {o.source === "BOUTIQUE" && o.amountReceivedDa !== null && (
          <>
            <div className="flex justify-between"><dt className="text-encre-2">Espèces reçues</dt><dd className="num">{formatDA(o.amountReceivedDa)}</dd></div>
            <div className="flex justify-between"><dt className="text-encre-2">Rendu</dt><dd className="num">{formatDA(o.amountReceivedDa - o.totalDa)}</dd></div>
          </>
        )}
      </dl>
    </Panel>
  );
}

// ───────────── Status ─────────────

function StatusPanel({ order: o, onSaved }: { order: OrderDetail; onSaved: (o: OrderDetail) => void }) {
  const can = useCan();
  const toast = useToast();
  const [target, setTarget] = useState<OrderStatus | null>(null);
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [carrier, setCarrier] = useState(o.carrierName ?? "");
  const [tracking, setTracking] = useState(o.trackingNumber ?? "");
  const [busy, setBusy] = useState(false);
  // D-015: vendeurs confirm or cancel before preparation; everything else needs orders:write.
  const allowed = o.next.filter((s) => can("orders:write") || ((s === "CONFIRMEE" || s === "ANNULEE") && (o.status === "NOUVELLE" || o.status === "CONFIRMEE")));

  const go = async () => {
    if (!target) return;
    setBusy(true);
    try {
      const next = await orders.setStatus(o.id, {
        status: target,
        ...(note.trim() ? { note: note.trim() } : {}),
        ...(target === "ANNULEE" ? { cancelReason: reason.trim() } : {}),
        ...(target === "EXPEDIEE" ? { carrierName: carrier.trim(), trackingNumber: tracking.trim() } : {}),
      });
      toast("success", `Commande passée en « ${ORDER_STATUSES[target]} ».`);
      setTarget(null);
      setNote("");
      onSaved(next);
    } catch (err) {
      toast("error", toApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const EFFECT: Partial<Record<OrderStatus, string>> = {
    ANNULEE: "Le stock réservé redevient disponible.",
    EXPEDIEE: "Le stock réservé est déduit définitivement.",
    RETOURNEE: "Les articles reviennent en stock (produits scellés uniquement, D-010).",
  };

  return (
    <Panel title="Statut">
      {allowed.length === 0 ? (
        <p className="text-encre-2 text-sm">{o.next.length ? "Votre rôle ne permet pas d’aller plus loin sur cette commande." : "Commande clôturée."}</p>
      ) : (
        <div className="grid gap-3">
          <div className="flex flex-wrap gap-2">
            {allowed.map((s) => (
              <Button key={s} variant={s === "ANNULEE" || s === "RETOURNEE" ? "danger" : target === s || (!target && s === allowed[0]) ? "primary" : "secondary"} aria-pressed={target === s} onClick={() => setTarget(target === s ? null : s)}>
                {STATUS_ACTIONS[s]}
              </Button>
            ))}
          </div>
          {target && (
            <div className="border-trait bg-papier grid gap-3 rounded-xs border p-3">
              {EFFECT[target] && <p className="text-encre-2 text-xs">{EFFECT[target]}</p>}
              {target === "ANNULEE" && (
                <Field label="Motif d’annulation" required>
                  {(id) => <Input id={id} value={reason} onChange={(e) => setReason(e.target.value)} />}
                </Field>
              )}
              {target === "EXPEDIEE" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Transporteur">{(id) => <Input id={id} value={carrier} onChange={(e) => setCarrier(e.target.value)} placeholder="Ex. : Yalidine" />}</Field>
                  <Field label="N° de suivi">{(id) => <Input id={id} value={tracking} onChange={(e) => setTracking(e.target.value)} />}</Field>
                </div>
              )}
              <Field label="Note (facultatif)">{(id) => <Input id={id} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
              <div>
                <Button variant={target === "ANNULEE" || target === "RETOURNEE" ? "danger" : "primary"} busy={busy} disabled={target === "ANNULEE" && reason.trim().length < 2} onClick={go}>
                  Valider : {ORDER_STATUSES[target]}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}

// ───────────── Customer ─────────────

function Customer({ order: o, editable, onSaved }: { order: OrderDetail; editable: boolean; onSaved: (o: OrderDetail) => void }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [wilayas, setWilayas] = useState<{ code: number; nameFr: string; homeFeeDa: number; deskFeeDa: number }[]>([]);
  const [communes, setCommunes] = useState<Commune[]>([]);
  const [draft, setDraft] = useState({ customerName: "", phone: "", wilayaCode: 0, communeId: 0, deliveryMode: "HOME" as "HOME" | "DESK", address: "", note: "", fee: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const edit = async () => {
    setDraft({
      customerName: o.customerName, phone: o.phoneDisplay, wilayaCode: o.wilayaCode ?? 16, communeId: o.communeId ?? 0,
      deliveryMode: o.deliveryMode === "DESK" ? "DESK" : "HOME", address: o.address ?? "", note: o.note ?? "", fee: String(o.deliveryFeeDa),
    });
    setError(null);
    setOpen(true);
    try {
      const [w, c] = await Promise.all([delivery.rates(), delivery.communes(o.wilayaCode ?? 16)]);
      setWilayas(w);
      setCommunes(c);
    } catch (err) {
      setError(toApiError(err).message);
    }
  };
  const pickWilaya = async (code: number) => {
    const w = wilayas.find((x) => x.code === code);
    setDraft((d) => ({ ...d, wilayaCode: code, communeId: 0, fee: w ? String(d.deliveryMode === "HOME" ? w.homeFeeDa : w.deskFeeDa) : d.fee }));
    setCommunes(await delivery.communes(code).catch(() => []));
  };
  const pickMode = (mode: "HOME" | "DESK") => {
    const w = wilayas.find((x) => x.code === draft.wilayaCode);
    setDraft((d) => ({ ...d, deliveryMode: mode, fee: w ? String(mode === "HOME" ? w.homeFeeDa : w.deskFeeDa) : d.fee }));
  };
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const next = await orders.update(o.id, {
        customerName: draft.customerName, phone: draft.phone, wilayaCode: draft.wilayaCode, communeId: draft.communeId, deliveryMode: draft.deliveryMode,
        address: draft.deliveryMode === "HOME" ? draft.address : "", note: draft.note, deliveryFeeDa: Math.max(0, Math.trunc(Number(draft.fee) || 0)),
      });
      onSaved(next);
      toast("success", "Coordonnées enregistrées.");
      setOpen(false);
    } catch (err) {
      const e = toApiError(err);
      setError(e.details?.map((d) => d.message).join(" · ") || e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title={o.source === "BOUTIQUE" ? "Client" : "Client et livraison"} actions={editable && <Button size="sm" onClick={edit}>Modifier</Button>}>
      <dl className="grid gap-3 text-sm">
        <div>
          <dt className="text-encre-2 text-xs">Client</dt>
          <dd className="font-semibold">{o.customerName}</dd>
          {o.phoneNormalized ? (
          <dd className="mt-1 flex flex-wrap gap-3">
            <a href={`tel:${o.phoneNormalized}`} className="num font-semibold" dir="ltr">{o.phoneDisplay}</a>
            <a href={whatsappLink(o.phoneNormalized, `Bonjour, c’est Amir Parfume au sujet de votre commande ${o.number}.`)} target="_blank" rel="noopener noreferrer" className="text-or-fonce font-semibold">WhatsApp</a>
          </dd>
          ) : (
            <dd className="text-encre-2">Sans téléphone (vente au comptoir)</dd>
          )}
        </div>
        <div>
          <dt className="text-encre-2 text-xs">{DELIVERY_MODES[o.deliveryMode]}</dt>
          <dd>
            {o.source === "BOUTIQUE" ? <>Remis en boutique{o.seller ? ` par ${o.seller.name}` : ""}</> : o.wilaya ? <><span className="num">{o.wilaya.code}</span> {o.wilaya.nameFr}</> : "—"}
            {o.commune ? `, ${o.commune.nameFr}` : ""}
            {o.address && <span className="block">{o.address}</span>}
          </dd>
        </div>
        {o.note && (
          <div>
            <dt className="text-encre-2 text-xs">Note du client</dt>
            <dd className="bg-avis-fond rounded-xs px-3 py-2">{o.note}</dd>
          </div>
        )}
      </dl>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Modifier le client et la livraison"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>Annuler</Button>
            <Button variant="primary" busy={busy} onClick={save} disabled={!draft.communeId}>Enregistrer</Button>
          </>
        }
      >
        <div className="grid gap-4">
          {error && <ErrorNote>{error}</ErrorNote>}
          <Field label="Nom" required>{(id) => <Input id={id} value={draft.customerName} onChange={(e) => setDraft({ ...draft, customerName: e.target.value })} />}</Field>
          <Field label="Téléphone mobile" required hint="05, 06 ou 07 suivi de 8 chiffres.">
            {(id, d) => <Input id={id} aria-describedby={d} inputMode="tel" dir="ltr" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} />}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Wilaya" required>
              {(id) => (
                <Select id={id} value={draft.wilayaCode} onChange={(e) => void pickWilaya(Number(e.target.value))}>
                  {wilayas.map((w) => <option key={w.code} value={w.code}>{w.code} · {w.nameFr}</option>)}
                </Select>
              )}
            </Field>
            <Field label="Commune" required>
              {(id) => (
                <Select id={id} value={draft.communeId} onChange={(e) => setDraft({ ...draft, communeId: Number(e.target.value) })}>
                  <option value={0}>Choisir…</option>
                  {communes.map((c) => <option key={c.id} value={c.id}>{c.nameFr}</option>)}
                </Select>
              )}
            </Field>
          </div>
          <fieldset className="grid gap-2">
            <legend className="text-[13px] font-semibold">Mode de livraison</legend>
            <div className="flex gap-4 text-sm">
              {(["HOME", "DESK"] as const).map((m) => (
                <label key={m} className="inline-flex items-center gap-2">
                  <input type="radio" name="mode" className="accent-encre size-4" checked={draft.deliveryMode === m} onChange={() => pickMode(m)} />
                  {DELIVERY_MODES[m]}
                </label>
              ))}
            </div>
          </fieldset>
          {draft.deliveryMode === "HOME" && (
            <Field label="Adresse" required>{(id) => <Textarea id={id} rows={2} className="min-h-0" value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} />}</Field>
          )}
          <Field label="Frais de livraison (DA)" hint="Pré-rempli avec le tarif de la wilaya ; modifiable (geste commercial, tarif négocié).">
            {(id, d) => <Input id={id} aria-describedby={d} type="number" min={0} className="num" value={draft.fee} onChange={(e) => setDraft({ ...draft, fee: e.target.value })} />}
          </Field>
          <Field label="Note du client">{(id) => <Textarea id={id} rows={2} className="min-h-0" value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />}</Field>
        </div>
      </Sheet>
    </Panel>
  );
}

// ───────────── Shipment ─────────────

function Shipment({ order: o, editable, onSaved }: { order: OrderDetail; editable: boolean; onSaved: (o: OrderDetail) => void }) {
  const toast = useToast();
  const [carrier, setCarrier] = useState(o.carrierName ?? "");
  const [tracking, setTracking] = useState(o.trackingNumber ?? "");
  const [busy, setBusy] = useState(false);
  const dirty = carrier !== (o.carrierName ?? "") || tracking !== (o.trackingNumber ?? "");
  if (o.source !== "WEB") return null;
  const save = async () => {
    setBusy(true);
    try {
      onSaved(await orders.update(o.id, { carrierName: carrier, trackingNumber: tracking }));
      toast("success", "Suivi enregistré.");
    } catch (err) {
      toast("error", toApiError(err).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Panel title="Expédition" description="Saisie manuelle tant qu’aucun transporteur n’est relié (D-007). Le client voit ces informations sur la page Suivi.">
      {editable ? (
        <div className="grid gap-3">
          <Field label="Transporteur">{(id) => <Input id={id} value={carrier} onChange={(e) => setCarrier(e.target.value)} placeholder="Ex. : Yalidine, ZR Express" />}</Field>
          <Field label="N° de suivi">{(id) => <Input id={id} value={tracking} onChange={(e) => setTracking(e.target.value)} />}</Field>
          <div><Button size="sm" busy={busy} disabled={!dirty} onClick={save}>Enregistrer le suivi</Button></div>
        </div>
      ) : (
        <p className="text-sm">{o.carrierName || o.trackingNumber ? <>{o.carrierName ?? "—"} · <span className="num">{o.trackingNumber ?? "—"}</span></> : <span className="text-encre-2">Aucun suivi saisi.</span>}</p>
      )}
    </Panel>
  );
}

// ───────────── Same phone & blacklist ─────────────

function SamePhone({ order: o, canBlock }: { order: OrderDetail; canBlock: boolean }) {
  const toast = useToast();
  const revalidator = useRevalidator();
  const [reason, setReason] = useState("");
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    setBusy(true);
    try {
      if (o.blacklist) await blacklist.remove(o.phoneNormalized);
      else await blacklist.add(o.phoneNormalized, reason.trim());
      toast("success", o.blacklist ? "Numéro débloqué." : "Numéro bloqué : il ne pourra plus commander sur le site.");
      setAsking(false);
      void revalidator.revalidate();
    } catch (err) {
      toast("error", toApiError(err).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Panel title="Ce numéro">
      {o.blacklist && (
        <p className="text-alerte mb-3 text-sm font-semibold">
          Bloqué depuis le <span className="num">{formatShort(o.blacklist.createdAt)}</span>{o.blacklist.reason ? ` : ${o.blacklist.reason}` : ""}
        </p>
      )}
      {o.otherOrders.length === 0 ? (
        <p className="text-encre-2 text-sm">Aucune autre commande avec ce numéro.</p>
      ) : (
        <ul className="divide-trait divide-y text-sm">
          {o.otherOrders.map((x) => (
            <li key={x.id} className="flex items-center justify-between gap-2 py-2">
              <Link to={`/admin/commandes/${x.id}`} className="num font-semibold no-underline hover:underline">{x.number}</Link>
              <span className="flex items-center gap-2">
                <span className="num text-encre-2 text-xs">{formatDA(x.totalDa)}</span>
                <Badge tone={STATUS_TONE[x.status]}>{ORDER_STATUSES[x.status]}</Badge>
              </span>
            </li>
          ))}
        </ul>
      )}
      {canBlock && (
        <div className={cx("mt-4", asking && "grid gap-2")}>
          {asking && !o.blacklist && (
            <Field label="Motif (facultatif)">{(id) => <Input id={id} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex. : colis refusés à répétition" />}</Field>
          )}
          {o.blacklist ? (
            <Button size="sm" busy={busy} onClick={toggle}>Débloquer ce numéro</Button>
          ) : asking ? (
            <div className="flex gap-2">
              <Button size="sm" variant="danger" busy={busy} onClick={toggle}>Bloquer ce numéro</Button>
              <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>Annuler</Button>
            </div>
          ) : (
            <Button size="sm" variant="danger" onClick={() => setAsking(true)}>Bloquer ce numéro…</Button>
          )}
        </div>
      )}
    </Panel>
  );
}

// ───────────── History ─────────────

function Timeline({ order: o }: { order: OrderDetail }) {
  type Entry = { at: string; title: string; who: string | null; note: string | null };
  const entries: Entry[] = [
    ...o.statusEvents.map((e) => ({ at: e.createdAt, title: e.fromStatus ? `${ORDER_STATUSES[e.fromStatus]} → ${ORDER_STATUSES[e.toStatus]}` : ORDER_STATUSES[e.toStatus], who: e.user?.name ?? (e.fromStatus ? "Automatique" : null), note: e.note })),
    ...o.callAttempts.map((c) => ({ at: c.createdAt, title: `Appel : ${CALL_OUTCOMES[c.outcome]}${c.callbackAt ? ` (rappel ${formatShort(c.callbackAt)})` : ""}`, who: c.agent?.name ?? null, note: c.note })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  return (
    <Panel title="Historique">
      <ol className="grid gap-3 text-sm">
        {entries.map((e, i) => (
          <li key={i} className="grid grid-cols-[7.5rem_1fr] gap-3">
            <span className="num text-encre-2 text-xs leading-5">{formatShort(e.at)}</span>
            <span>
              <span className="font-semibold">{e.title}</span>
              {e.who && <span className="text-encre-2"> · {e.who}</span>}
              {e.note && <span className="text-encre-2 block">{e.note}</span>}
            </span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
