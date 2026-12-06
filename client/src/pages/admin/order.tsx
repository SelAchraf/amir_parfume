import { useState } from "react";
import { Link, useRevalidator } from "react-router";
import type { Route } from "./+types/order";
import { blacklist, catalog, delivery, orders, toApiError } from "~/services/admin";
import { whatsappLink } from "~/lib/phone";
import { Badge, Button, ErrorNote, Field, Input, Num, PageHeader, Panel, Select, Sheet, Textarea, cx, useToast, buttonClass, SheetCancel, NUM_COL } from "~/components/admin/ui";
import { CallForm, CallbackBadge } from "~/components/admin/call-form";
import { STATUS_TONE } from "~/components/admin/labels";
import { adminT, useAdminI18n, useLabels } from "~/components/admin/i18n";
import type { Commune, OrderDetail, OrderStatus, ProductRow, Wilaya } from "~/types/admin";
import { useCan } from "./layout";
import { useDirty } from "~/components/admin/use-dirty";

export const meta: Route.MetaFunction = ({ loaderData }) => [{ title: `${loaderData?.order.number ?? adminT("order.title")} — Amir Parfume` }];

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
  const { t, fmt } = useAdminI18n();
  const labels = useLabels();

  return (
    <div>
      <PageHeader
        // Order numbers are data: Manrope tabular figures (Bodoni's hairline hyphen disappears at this size).
        title={<span className="num font-sans text-[1.75rem] font-bold tracking-tight">{o.number}</span>}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={STATUS_TONE[o.status]}>{labels.orderStatus(o.status)}</Badge>
            {o.isFlaggedDuplicate && <Badge tone="danger">{t("order.duplicate")}</Badge>}
            {o.nextCallAt && <CallbackBadge at={o.nextCallAt} />}
            <span className="num">{fmt.dateTime(o.createdAt)}</span> · {o.source === "WEB" ? t("order.fromWeb") : o.seller ? t("order.fromShopBy", { name: o.seller.name }) : t("order.fromShop")}
          </span>
        }
        actions={
          <>
            {o.source === "BOUTIQUE" && (
              <a href={`/admin/caisse/ticket/${o.id}`} target="_blank" rel="noopener" className={buttonClass("secondary")}>
                {t("order.reprint")}
              </a>
            )}
            <a href={`/admin/commandes/${o.id}/imprimer?doc=commande`} target="_blank" rel="noopener" className={buttonClass("secondary")}>
              {t("order.invoice")}
            </a>
            {o.source === "WEB" && (
              <a href={`/admin/commandes/${o.id}/imprimer?doc=livraison`} target="_blank" rel="noopener" className={buttonClass("secondary")}>
                {t("order.deliveryNote")}
              </a>
            )}
          </>
        }
      />
      {o.status === "ANNULEE" && o.cancelReason && (
        <div className="mb-5">
          <ErrorNote>{t("order.cancelledBecause", { reason: o.cancelReason })}</ErrorNote>
        </div>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(320px,1fr)]">
        <div className="grid gap-5">
          <Items order={o} editable={editableLines} onSaved={update} />
          {CALLABLE.includes(o.status) && can("orders:confirm") && (
            <Panel title={t("order.callTitle")} description={t("order.callHint")}>
              <div className="grid gap-4">
                {o.phoneNormalized && (
                  // The call itself (D-009, D-057): tap-to-call on a phone, WhatsApp with the order number.
                  <div className="flex flex-wrap items-center gap-2">
                    <a href={`tel:${o.phoneNormalized}`} className={cx(buttonClass("primary", "lg"), "flex-1 sm:flex-none")}>
                      {t("order.callNow")} <span className="num whitespace-nowrap" dir="ltr">{o.phoneDisplay}</span>
                    </a>
                    <a href={whatsappLink(o.phoneNormalized, t("order.customer.whatsapp", { number: o.number }))} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", "lg")}>
                      WhatsApp
                    </a>
                    {o.nextCallAt && <CallbackBadge at={o.nextCallAt} />}
                  </div>
                )}
                <CallForm orderId={o.id} onDone={update} />
              </div>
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
  const { t, fmt, pick } = useAdminI18n();
  const labels = useLabels();
  const [lines, setLines] = useState<Line[] | null>(null);
  const [startLines, setStartLines] = useState<Line[] | null>(null);
  const linesDirty = useDirty(startLines, lines).dirty;
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<ProductRow[]>([]);

  const start = () => {
    const first: Line[] = o.items
        .filter((i) => i.variantId && i.variant)
        .map((i) => ({
          variantId: i.variantId as string, qty: i.qty, label: i.variantLabelSnapshot, name: i.productNameSnapshot, unitPriceDa: i.unitPriceDa,
          // This order already holds its own units, so they count as available to it.
          max: (i.variant ? i.variant.stock - i.variant.reserved : 0) + i.qty,
        }));
    setStartLines(first);
    setLines(first);
  };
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
      toast("success", t("order.items.saved"));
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
      title={t("order.items.title")}
      actions={editable && !lines && <Button size="sm" onClick={start}>{t("order.items.edit")}</Button>}
    >
      {!lines ? (
        <table className="w-full text-sm">
          <thead className="text-encre-2 text-xs">
            <tr>
              <th className="pb-2 text-start font-semibold">{t("order.items.product")}</th>
              <th className={cx(NUM_COL, "hidden pb-2 font-semibold sm:table-cell")}>{t("order.items.price")}</th>
              <th className={cx(NUM_COL, "ps-3 pb-2 font-semibold")}>{t("order.items.qty")}</th>
              <th className={cx(NUM_COL, "pb-2 font-semibold")}>{t("orders.col.total")}</th>
            </tr>
          </thead>
          <tbody className="divide-trait divide-y">
            {o.items.map((i) => (
              <tr key={i.id}>
                <td className="py-2.5 pe-3">
                  <span className="flex items-center gap-3">
                    <span className="bg-poudre size-10 shrink-0 overflow-hidden rounded-xs">
                      {i.variant?.product.images[0] && <img src={i.variant.product.images[0].url} alt="" width={40} height={40} className="size-full object-cover" />}
                    </span>
                    <span>
                      {i.variant ? <Link to={`/admin/produits/${i.variant.product.id}`} className="font-semibold no-underline hover:underline">{i.productNameSnapshot}</Link> : <span className="font-semibold">{i.productNameSnapshot}</span>}
                      <span className="text-encre-2 num block text-xs">
                        {i.variantLabelSnapshot}
                        <span className="hidden sm:inline">{i.variant ? ` · ${i.variant.sku}` : ""}</span>
                        {!i.variant && ` · ${t("order.items.removed")}`}
                      </span>
                    </span>
                  </span>
                </td>
                <td className={cx(NUM_COL, "hidden py-2.5 sm:table-cell")}><Num>{fmt.money(i.unitPriceDa)}</Num></td>
                <td className={cx(NUM_COL, "num ps-3 py-2.5")}>{i.qty}</td>
                <td className={cx(NUM_COL, "ps-3 py-2.5 font-semibold")}><Num>{fmt.money(i.lineTotalDa)}</Num></td>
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
                  <span className="text-encre-2 num block text-xs"><Num>{fmt.money(l.unitPriceDa)}</Num> · {t("order.items.available", { count: l.max })}</span>
                </span>
                <Input
                  type="number"
                  min={1}
                  max={Math.min(50, l.max)}
                  value={l.qty}
                  aria-label={t("order.items.qtyOf", { name: `${l.name} ${l.label}` })}
                  onChange={(e) => setLines(lines.map((x, j) => (j === idx ? { ...x, qty: Math.max(1, Math.trunc(Number(e.target.value) || 1)) } : x)))}
                  className="num w-20 text-end"
                />
                <Button size="sm" variant="ghost" onClick={() => setLines(lines.filter((_, j) => j !== idx))} disabled={lines.length === 1}>
                  {t("order.items.remove")}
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
              <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("order.items.addPlaceholder")} aria-label={t("order.items.addLabel")} />
              <Button type="submit">{t("order.items.find")}</Button>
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
                            onClick={() => setLines([...lines, { variantId: v.id, qty: 1, name: `${p.brand.name} ${pick(p.nameFr, p.nameAr)}`, label: `${v.concentration ? `${labels.concentration(v.concentration)} ` : ""}${fmt.size(v.size, v.sizeUnit)}`, unitPriceDa: v.priceDa, max: avail }])}
                            className="hover:bg-papier flex w-full items-center justify-between gap-3 rounded-xs px-2 py-1.5 text-start text-sm disabled:opacity-50"
                          >
                            <span>
                              {p.brand.name} {pick(p.nameFr, p.nameAr)} <Num className="text-encre-2">{fmt.size(v.size, v.sizeUnit)}</Num>
                            </span>
                            <span className="num text-encre-2 text-xs whitespace-nowrap">{avail > 0 ? <><Num>{fmt.money(v.priceDa)}</Num> · {t("order.items.inStock", { count: avail })}</> : t("order.items.out")}</span>
                          </button>
                        </li>
                      );
                    }),
                )}
              </ul>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <span className="text-encre-2 me-auto text-xs">{t("order.items.hint")}</span>
            <Button variant="ghost" onClick={() => setLines(null)}>{t("common.cancel")}</Button>
            <Button variant="primary" busy={busy} pristine={!linesDirty} onClick={save}>{t("order.items.save")}</Button>
          </div>
        </div>
      )}
      <dl className="border-trait mt-4 grid gap-1 border-t pt-3 text-sm sm:ms-auto sm:max-w-xs">
        <div className="flex justify-between"><dt className="text-encre-2">{t("order.sum.subtotal")}</dt><dd><Num>{fmt.money(total)}</Num></dd></div>
        {o.source === "WEB" && <div className="flex justify-between"><dt className="text-encre-2">{t("order.sum.delivery", { mode: labels.deliveryMode(o.deliveryMode) })}</dt><dd><Num>{fmt.money(o.deliveryFeeDa)}</Num></dd></div>}
        {o.discountDa > 0 && <div className="flex justify-between"><dt className="text-encre-2">{t("order.sum.discount")}</dt><dd><Num>−{fmt.money(o.discountDa)}</Num></dd></div>}
        <div className="flex justify-between text-base font-bold"><dt>{t(o.source === "WEB" ? "order.sum.toCollect" : "order.sum.collected")}</dt><dd><Num>{fmt.money(total - o.discountDa + o.deliveryFeeDa)}</Num></dd></div>
        {o.source === "BOUTIQUE" && o.amountReceivedDa !== null && (
          <>
            <div className="flex justify-between"><dt className="text-encre-2">{t("order.sum.received")}</dt><dd><Num>{fmt.money(o.amountReceivedDa)}</Num></dd></div>
            <div className="flex justify-between"><dt className="text-encre-2">{t("order.sum.change")}</dt><dd><Num>{fmt.money(o.amountReceivedDa - o.totalDa)}</Num></dd></div>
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
  const { t } = useAdminI18n();
  const labels = useLabels();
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
      toast("success", t("order.status.done", { status: labels.orderStatus(target) }));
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
    ANNULEE: t("order.status.effectCancel"),
    EXPEDIEE: t("order.status.effectShip"),
    RETOURNEE: t("order.status.effectReturn"),
  };

  return (
    <Panel title={t("orders.col.status")}>
      {allowed.length === 0 ? (
        <p className="text-encre-2 text-sm">{t(o.next.length ? "order.status.notAllowed" : "order.status.closed")}</p>
      ) : (
        <div className="grid gap-3">
          <div className="flex flex-wrap gap-2">
            {allowed.map((s) => (
              <Button key={s} variant={s === "ANNULEE" || s === "RETOURNEE" ? "danger" : target === s || (!target && s === allowed[0]) ? "primary" : "secondary"} aria-pressed={target === s} onClick={() => setTarget(target === s ? null : s)}>
                {labels.statusAction(s)}
              </Button>
            ))}
          </div>
          {target && (
            <div className="border-trait bg-papier grid gap-3 rounded-xs border p-3">
              {EFFECT[target] && <p className="text-encre-2 text-xs">{EFFECT[target]}</p>}
              {target === "ANNULEE" && (
                <Field label={t("call.reason")} required>
                  {(id) => <Input id={id} value={reason} onChange={(e) => setReason(e.target.value)} />}
                </Field>
              )}
              {target === "EXPEDIEE" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={t("order.ship.carrier")}>{(id) => <Input id={id} value={carrier} onChange={(e) => setCarrier(e.target.value)} placeholder={t("order.ship.carrierPlaceholderShort")} />}</Field>
                  <Field label={t("order.ship.tracking")}>{(id) => <Input id={id} value={tracking} onChange={(e) => setTracking(e.target.value)} />}</Field>
                </div>
              )}
              <Field label={t("order.status.note")}>{(id) => <Input id={id} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
              <div>
                <Button variant={target === "ANNULEE" || target === "RETOURNEE" ? "danger" : "primary"} busy={busy} disabled={target === "ANNULEE" && reason.trim().length < 2} onClick={go}>
                  {t("order.status.apply", { status: labels.orderStatus(target) })}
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
  const { t, pick } = useAdminI18n();
  const labels = useLabels();
  const [open, setOpen] = useState(false);
  const [wilayas, setWilayas] = useState<Omit<Wilaya, "_count">[]>([]);
  const [communes, setCommunes] = useState<Commune[]>([]);
  const [draft, setDraft] = useState({ customerName: "", phone: "", wilayaCode: 0, communeId: 0, deliveryMode: "HOME" as "HOME" | "DESK", address: "", note: "", fee: "" });
  const [opened, setOpened] = useState(draft);
  const { dirty } = useDirty(opened, draft);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const edit = async () => {
    const current = {
      customerName: o.customerName, phone: o.phoneDisplay, wilayaCode: o.wilayaCode ?? 16, communeId: o.communeId ?? 0,
      deliveryMode: (o.deliveryMode === "DESK" ? "DESK" : "HOME") as "HOME" | "DESK", address: o.address ?? "", note: o.note ?? "", fee: String(o.deliveryFeeDa),
    };
    setOpened(current);
    setDraft(current);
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
      toast("success", t("order.customer.saved"));
      setOpen(false);
    } catch (err) {
      const e = toApiError(err);
      setError(e.details?.map((d) => d.message).join(" · ") || e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title={t(o.source === "BOUTIQUE" ? "order.customer.title" : "order.customer.titleWeb")} actions={editable && <Button size="sm" onClick={edit}>{t("common.edit")}</Button>}>
      <dl className="grid gap-3 text-sm">
        <div>
          <dt className="text-encre-2 text-xs">{t("order.customer.title")}</dt>
          <dd className="font-semibold">{o.customerName}</dd>
          {o.phoneNormalized ? (
          <dd className="mt-1 flex flex-wrap gap-3">
            <a href={`tel:${o.phoneNormalized}`} className="num font-semibold" dir="ltr">{o.phoneDisplay}</a>
            <a href={whatsappLink(o.phoneNormalized, t("order.customer.whatsapp", { number: o.number }))} target="_blank" rel="noopener noreferrer" className="text-accent font-semibold">WhatsApp</a>
          </dd>
          ) : (
            <dd className="text-encre-2">{t("order.customer.noPhone")}</dd>
          )}
        </div>
        <div>
          <dt className="text-encre-2 text-xs">{labels.deliveryMode(o.deliveryMode)}</dt>
          <dd>
            {o.source === "BOUTIQUE" ? (o.seller ? t("order.customer.handedBy", { name: o.seller.name }) : t("order.customer.handed")) : o.wilaya ? <><span className="num">{o.wilaya.code}</span> {pick(o.wilaya.nameFr, o.wilaya.nameAr)}</> : "—"}
            {o.commune ? `${t("common.listSep")}${pick(o.commune.nameFr, o.commune.nameAr)}` : ""}
            {o.address && <span className="block">{o.address}</span>}
          </dd>
        </div>
        {o.note && (
          <div>
            <dt className="text-encre-2 text-xs">{t("order.customer.note")}</dt>
            <dd className="bg-avis-fond rounded-xs px-3 py-2">{o.note}</dd>
          </div>
        )}
      </dl>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        dirty={dirty}
        busy={busy}
        title={t("order.customer.sheet")}
        footer={
          <>
            <SheetCancel variant="ghost" />
            <Button variant="primary" busy={busy} pristine={!dirty} onClick={save} disabled={!draft.communeId}>{t("common.save")}</Button>
          </>
        }
      >
        <div className="grid gap-4">
          {error && <ErrorNote>{error}</ErrorNote>}
          <Field label={t("order.customer.name")} required>{(id) => <Input id={id} value={draft.customerName} onChange={(e) => setDraft({ ...draft, customerName: e.target.value })} />}</Field>
          <Field label={t("order.customer.phone")} required hint={t("order.customer.phoneHint")}>
            {(id, d) => <Input id={id} aria-describedby={d} inputMode="tel" dir="ltr" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} />}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("orders.wilaya")} required>
              {(id) => (
                <Select id={id} value={draft.wilayaCode} onChange={(e) => void pickWilaya(Number(e.target.value))}>
                  {wilayas.map((w) => <option key={w.code} value={w.code}>{w.code} · {pick(w.nameFr, w.nameAr)}</option>)}
                </Select>
              )}
            </Field>
            <Field label={t("order.customer.commune")} required>
              {(id) => (
                <Select id={id} value={draft.communeId} onChange={(e) => setDraft({ ...draft, communeId: Number(e.target.value) })}>
                  <option value={0}>{t("order.customer.choose")}</option>
                  {communes.map((c) => <option key={c.id} value={c.id}>{pick(c.nameFr, c.nameAr)}</option>)}
                </Select>
              )}
            </Field>
          </div>
          <fieldset className="grid gap-2">
            <legend className="text-[13px] font-semibold">{t("order.customer.mode")}</legend>
            <div className="flex gap-4 text-sm">
              {(["HOME", "DESK"] as const).map((m) => (
                <label key={m} className="inline-flex items-center gap-2">
                  <input type="radio" name="mode" className="accent-accent size-4" checked={draft.deliveryMode === m} onChange={() => pickMode(m)} />
                  {labels.deliveryMode(m)}
                </label>
              ))}
            </div>
          </fieldset>
          {draft.deliveryMode === "HOME" && (
            <Field label={t("order.customer.address")} required>{(id) => <Textarea id={id} rows={2} className="min-h-0" value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} />}</Field>
          )}
          <Field label={t("order.customer.fee")} hint={t("order.customer.feeHint")}>
            {(id, d) => <Input id={id} aria-describedby={d} type="number" min={0} className="num" value={draft.fee} onChange={(e) => setDraft({ ...draft, fee: e.target.value })} />}
          </Field>
          <Field label={t("order.customer.note")}>{(id) => <Textarea id={id} rows={2} className="min-h-0" value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />}</Field>
        </div>
      </Sheet>
    </Panel>
  );
}

// ───────────── Shipment ─────────────

function Shipment({ order: o, editable, onSaved }: { order: OrderDetail; editable: boolean; onSaved: (o: OrderDetail) => void }) {
  const toast = useToast();
  const { t } = useAdminI18n();
  const [carrier, setCarrier] = useState(o.carrierName ?? "");
  const [tracking, setTracking] = useState(o.trackingNumber ?? "");
  const [busy, setBusy] = useState(false);
  const { dirty } = useDirty({ carrier: o.carrierName, tracking: o.trackingNumber }, { carrier, tracking });
  if (o.source !== "WEB") return null;
  const save = async () => {
    setBusy(true);
    try {
      onSaved(await orders.update(o.id, { carrierName: carrier, trackingNumber: tracking }));
      toast("success", t("order.ship.saved"));
    } catch (err) {
      toast("error", toApiError(err).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Panel title={t("order.ship.title")} description={t("order.ship.hint")}>
      {editable ? (
        <div className="grid gap-3">
          <Field label={t("order.ship.carrier")}>{(id) => <Input id={id} value={carrier} onChange={(e) => setCarrier(e.target.value)} placeholder={t("order.ship.carrierPlaceholder")} />}</Field>
          <Field label={t("order.ship.tracking")}>{(id) => <Input id={id} value={tracking} onChange={(e) => setTracking(e.target.value)} />}</Field>
          <div><Button size="sm" busy={busy} pristine={!dirty} onClick={save}>{t("order.ship.save")}</Button></div>
        </div>
      ) : (
        <p className="text-sm">{o.carrierName || o.trackingNumber ? <>{o.carrierName ?? "—"} · <span className="num">{o.trackingNumber ?? "—"}</span></> : <span className="text-encre-2">{t("order.ship.none")}</span>}</p>
      )}
    </Panel>
  );
}

// ───────────── Calls: callback and the number's history ─────────────

/** What this number did before: orders, delivered, returned (in red: the agent should know), cancelled. */
function PhoneHistoryLine({ history: h }: { history: OrderDetail["phoneHistory"] }) {
  const { t } = useAdminI18n();
  if (h.total === 0) return <p className="mb-3 text-sm font-semibold">{t("order.phone.firstOrder")}</p>;
  return (
    <p className="mb-3 text-sm">
      <span className="num font-semibold">{t("order.phone.histOrders", { count: h.total })}</span>
      <span className="num"> · {t("order.phone.histDelivered", { count: h.delivered })}</span>
      {h.returned > 0 && <strong className="text-alerte num"> · {t("order.phone.histReturned", { count: h.returned })}</strong>}
      {h.cancelled > 0 && <span className="num"> · {t("order.phone.histCancelled", { count: h.cancelled })}</span>}
    </p>
  );
}

// ───────────── Same phone & blacklist ─────────────

function SamePhone({ order: o, canBlock }: { order: OrderDetail; canBlock: boolean }) {
  const toast = useToast();
  const { t, fmt } = useAdminI18n();
  const labels = useLabels();
  const revalidator = useRevalidator();
  const [reason, setReason] = useState("");
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    setBusy(true);
    try {
      if (o.blacklist) await blacklist.remove(o.phoneNormalized);
      else await blacklist.add(o.phoneNormalized, reason.trim());
      toast("success", t(o.blacklist ? "order.phone.unblocked" : "order.phone.blocked"));
      setAsking(false);
      void revalidator.revalidate();
    } catch (err) {
      toast("error", toApiError(err).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Panel title={t("order.phone.title")}>
      {o.blacklist && (
        <p className="text-alerte mb-3 text-sm font-semibold">
          {t("order.phone.blockedSince")} <span className="num">{fmt.short(o.blacklist.createdAt)}</span>{o.blacklist.reason ? `${t("order.phone.colon")}${o.blacklist.reason}` : ""}
        </p>
      )}
      <PhoneHistoryLine history={o.phoneHistory} />
      {o.otherOrders.length === 0 ? (
        <p className="text-encre-2 text-sm">{t("order.phone.noOther")}</p>
      ) : (
        <ul className="divide-trait divide-y text-sm">
          {o.otherOrders.map((x) => (
            <li key={x.id} className="flex items-center justify-between gap-2 py-2">
              <Link to={`/admin/commandes/${x.id}`} className="num font-semibold no-underline hover:underline">{x.number}</Link>
              <span className="flex items-center gap-2">
                <Num className="text-encre-2 text-xs">{fmt.money(x.totalDa)}</Num>
                <Badge tone={STATUS_TONE[x.status]}>{labels.orderStatus(x.status)}</Badge>
              </span>
            </li>
          ))}
        </ul>
      )}
      {canBlock && (
        <div className={cx("mt-4", asking && "grid gap-2")}>
          {asking && !o.blacklist && (
            <Field label={t("order.phone.reason")}>{(id) => <Input id={id} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("order.phone.reasonPlaceholder")} />}</Field>
          )}
          {o.blacklist ? (
            <Button size="sm" busy={busy} onClick={toggle}>{t("order.phone.unblock")}</Button>
          ) : asking ? (
            <div className="flex gap-2">
              <Button size="sm" variant="danger" busy={busy} onClick={toggle}>{t("order.phone.block")}</Button>
              <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>{t("common.cancel")}</Button>
            </div>
          ) : (
            <Button size="sm" variant="danger" onClick={() => setAsking(true)}>{t("order.phone.blockAsk")}</Button>
          )}
        </div>
      )}
    </Panel>
  );
}

// ───────────── History ─────────────

function Timeline({ order: o }: { order: OrderDetail }) {
  const { t, fmt } = useAdminI18n();
  const labels = useLabels();
  type Entry = { at: string; title: string; who: string | null; note: string | null };
  const entries: Entry[] = [
    ...o.statusEvents.map((e) => ({
      at: e.createdAt,
      title: e.fromStatus ? t("order.timeline.move", { from: labels.orderStatus(e.fromStatus), to: labels.orderStatus(e.toStatus) }) : labels.orderStatus(e.toStatus),
      who: e.user?.name ?? (e.fromStatus ? t("order.timeline.auto") : null),
      note: e.note,
    })),
    ...o.callAttempts.map((c) => ({
      at: c.createdAt,
      title: c.callbackAt ? t("order.timeline.callBack", { outcome: labels.callOutcome(c.outcome), at: fmt.short(c.callbackAt) }) : t("order.timeline.call", { outcome: labels.callOutcome(c.outcome) }),
      who: c.agent?.name ?? null,
      note: c.note,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  return (
    <Panel title={t("order.timeline.title")}>
      <ol className="grid gap-3 text-sm">
        {entries.map((e, i) => (
          <li key={i} className="grid grid-cols-[7.5rem_1fr] gap-3">
            <span className="num text-encre-2 text-xs leading-5">{fmt.short(e.at)}</span>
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
