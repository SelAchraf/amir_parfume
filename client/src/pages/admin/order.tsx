import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigation, useRevalidator, useSearchParams, type ShouldRevalidateFunctionArgs } from "react-router";
import type { Route } from "./+types/order";
import { blacklist, catalog, delivery, orders, toApiError } from "~/services/admin";
import { Badge, Button, ErrorNote, Field, Input, Num, PageHeader, Panel, SectionTabs, Select, Sheet, Textarea, cx, useConfirmDiscard, useToast, buttonClass, sectionPanelProps, SheetCancel, type SectionTab } from "~/components/admin/ui";
import { CallbackBadge } from "~/components/admin/call-form";
import { waitingOrders } from "~/components/admin/call-queue";
import { Thumb } from "~/components/admin/catalog-table";
import { CopyButton } from "~/components/admin/copy-button";
import { AdminIcon } from "~/components/admin/icons";
import { STATUS_TONE } from "~/components/admin/labels";
import { CallPanel, PhoneHistoryLine, Timeline } from "~/components/admin/order-history";
import { CALLABLE, HOLDING, callQueue, orderTabs, reachedAt, resolveTab, type OrderTab } from "~/components/admin/order-view";
import { adminT, useAdminI18n, useLabels } from "~/components/admin/i18n";
import type { Commune, OrderDetail, OrderRow, OrderStatus, ProductRow, Wilaya } from "~/types/admin";
import { useCan } from "./layout";
import { useDebouncedCallback } from "~/lib/use-debounced-callback";
import { SEARCH_MAX } from "~/lib/use-live-search";
import { useDirty } from "~/components/admin/use-dirty";
import { errorMessage, errorTextOf, useErrorText } from "~/components/admin/form-errors";
import { addressIssue, isAlgerianMobile, LIMITS, nameIssue, parseDa } from "@shared/rules.js";

export const meta: Route.MetaFunction = ({ loaderData }) => [{ title: `${loaderData?.order.number ?? adminT("order.title")} — Amir Parfume` }];

export async function clientLoader({ params }: Route.ClientLoaderArgs) {
  return { order: await orders.get(params.id) };
}

/** Switching tabs only changes `?tab=`: no need to fetch the order again. */
export function shouldRevalidate({ currentUrl, nextUrl, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  return currentUrl.pathname === nextUrl.pathname && currentUrl.search !== nextUrl.search ? false : defaultShouldRevalidate;
}

/** Focus an element once React has rendered the change that made it available (or removed the focused one). */
const focusSoon = (id: string, options?: FocusOptions) => requestAnimationFrame(() => document.getElementById(id)?.focus(options));


/** Keyed by order: following a link to another order must not carry over half-edited items or forms. */
export default function Order({ loaderData }: Route.ComponentProps) {
  return <OrderPage key={loaderData.order.id} loaded={loaderData.order} />;
}

function OrderPage({ loaded }: { loaded: OrderDetail }) {
  const [order, setOrder] = useState<{ from: OrderDetail; current: OrderDetail }>({ from: loaded, current: loaded });
  // A revalidation (new loader data) wins over the local copy.
  const o = order.from === loaded ? order.current : loaded;
  const update = (next: OrderDetail) => setOrder({ from: loaded, current: next });
  const can = useCan();
  const writable = can("orders:write");
  const editableLines = writable && o.source === "WEB" && HOLDING.includes(o.status);
  const editableCustomer = writable && o.source === "WEB" && HOLDING.includes(o.status);
  const { t, fmt } = useAdminI18n();
  const labels = useLabels();

  // The item editor's state lives here, so its tab can show that it has unsaved changes.
  const [draft, setDraft] = useState<ItemsDraft | null>(null);
  const itemsDirty = useDirty(draft?.start ?? null, draft?.lines ?? null).dirty && editableLines;

  const hasCall = (x: OrderDetail) => CALLABLE.includes(x.status) && can("orders:confirm");
  const [, setParams] = useSearchParams();
  const location = useLocation();
  const { location: pending } = useNavigation();
  // Show the chosen tab at once: the shell re-checks the session on every navigation, and that request can be slow.
  const search = pending?.pathname === location.pathname ? pending.search : location.search;
  const tab = resolveTab(new URLSearchParams(search).get("tab"), hasCall(o));
  const select = (id: OrderTab) => {
    // Navigating to the same URL counts as a reload and would fetch the order again.
    if (id === tab) return;
    setParams((prev) => {
      const p = new URLSearchParams(prev);
      p.set("tab", id);
      return p;
    }, { replace: true, preventScrollReset: true, state: location.state as unknown });
  };
  const TABS: Record<OrderTab, Omit<SectionTab<OrderTab>, "id">> = {
    articles: { label: t("order.items.title"), count: o.items.reduce((n, i) => n + i.qty, 0), dirty: itemsDirty },
    appel: { label: t("order.callTitle"), count: o.callAttempts.length },
    historique: { label: t("order.timeline.title"), count: o.statusEvents.length + o.callAttempts.length },
  };
  // Every panel stays mounted (only hidden): a half-edited list or a half-filled call note survives a tab switch.
  const panel = (id: OrderTab, node: ReactNode) => (
    <div {...sectionPanelProps("order", id, tab)} tabIndex={0} className="focus-visible:outline-offset-4">
      {node}
    </div>
  );
  // After a call, the next order to call is one click (or Enter) away, without going back to the list (D-079).
  const { ordersSearch = "", fromCall } = (location.state as { ordersSearch?: string; fromCall?: boolean } | null) ?? {};
  useEffect(() => {
    if (fromCall) focusSoon("order-panel-appel", { preventScroll: true });
  }, [fromCall]);
  const [queue, setQueue] = useState<OrderRow[] | null>(null);
  const offerNext = async () => {
    const rows = await waitingOrders().catch(() => null);
    if (!rows) return; // the list stays one click away
    setQueue(callQueue(rows, o.id, Date.now()));
  };
  useEffect(() => {
    // Only if the agent has not moved on meanwhile.
    const at = document.activeElement;
    if (queue && (!at || at === document.body || ["order-tab-historique", "order-panel-appel", "order-status"].includes(at.id))) document.getElementById("order-next")?.focus({ preventScroll: true });
  }, [queue]);
  const nextCall = itemsDirty ? null : queue?.[0]; // unsaved items would be lost
  const onCallTab = hasCall(o) && tab === "appel";
  const showHistory = () => {
    select("historique");
    focusSoon("order-tab-historique");
  };
  /** A call that moved the order shows what was recorded; after any other call the agent stays on the call. */
  const onCall = (next: OrderDetail) => {
    update(next);
    if (next.status !== o.status || !hasCall(next)) showHistory();
    else focusSoon("order-panel-appel", { preventScroll: true });
    void offerNext();
  };
  const onStatus = (next: OrderDetail) => {
    update(next);
    if (hasCall(o) && !hasCall(next)) showHistory();
    else focusSoon("order-status", { preventScroll: true });
    // Confirmed or cancelled from the status box: the call is settled too.
    if (o.status === "NOUVELLE" && next.status !== "NOUVELLE" && hasCall(o)) void offerNext();
  };

  return (
    <div>
      {/* Back to the list as it was left: the orders page passes its filters and page number along. */}
      <Link to={{ pathname: "/admin/commandes", search: ordersSearch }} className={cx(buttonClass("ghost", "sm"), "-ms-2 mb-3 gap-1 px-2")}>
        <AdminIcon name="chevron-start" className="size-4 rtl:-scale-x-100" />
        {t("orders.title")}
      </Link>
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

      <div role="status">
        {queue && !itemsDirty && (
          <div className="border-trait bg-nacre mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-xs border px-4 py-3 text-sm">
            {nextCall ? (
              <>
                <p>
                  {t("order.next.who")} <Num className="font-semibold">{nextCall.number}</Num> · <span className="font-semibold">{nextCall.customerName}</span>
                  <span className="text-encre-2 block text-xs">{t("order.next.left", { count: queue.length })}</span>
                </p>
                <Link id="order-next" to={`/admin/commandes/${nextCall.id}`} state={{ ordersSearch, fromCall: true }} className={buttonClass(onCallTab ? "secondary" : "primary")}>{t("order.next.open")}</Link>
              </>
            ) : (
              <p>{t("order.next.none")}</p>
            )}
          </div>
        )}
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(320px,1fr)]">
        <div className="grid min-w-0 grid-cols-1 gap-5">
          <SectionTabs idBase="order" label={t("order.tabs")} tabs={orderTabs(hasCall(o)).map((id) => ({ id, ...TABS[id] }))} active={tab} onSelect={select} />
          {panel("articles", <Items order={o} editable={editableLines} draft={editableLines ? draft : null} setDraft={setDraft} dirty={itemsDirty} onSaved={update} />)}
          {hasCall(o) && panel("appel", <CallPanel order={o} onDone={onCall} />)}
          {panel("historique", <Timeline order={o} />)}
        </div>
        <div className="grid min-w-0 grid-cols-1 gap-5">
          <div id="order-status" tabIndex={-1} className="focus-visible:outline-offset-4">
            {/* Keyed on the shipment too: its fields must start from what « Expédition » last saved. */}
            <StatusPanel key={`${o.status}|${o.carrierName}|${o.trackingNumber}`} order={o} itemsDirty={itemsDirty} quiet={onCallTab || !!nextCall} onSaved={onStatus} />
          </div>
          <Customer order={o} editable={editableCustomer} writable={writable} onSaved={update} />
          {/* A counter sale is handed over in the shop: never shipped. */}
          {o.source === "WEB" && (
            <div id="order-ship" tabIndex={-1} className="focus-visible:outline-offset-4">
              <Shipment key={`${o.carrierName}|${o.trackingNumber}`} order={o} writable={writable} onSaved={update} />
            </div>
          )}
          {o.phoneNormalized && <SamePhone order={o} canBlock={writable} />}
        </div>
      </div>
    </div>
  );
}

// ───────────── Items ─────────────

type Line = { variantId: string; qty: number; label: string; name: string; image: string | null; unitPriceDa: number; max: number };
type ItemsDraft = { start: Line[]; lines: Line[] };

function Items({ order: o, editable, draft, setDraft, dirty, onSaved }: {
  order: OrderDetail; editable: boolean; draft: ItemsDraft | null; setDraft: (d: ItemsDraft | null) => void; dirty: boolean; onSaved: (o: OrderDetail) => void;
}) {
  const toast = useToast();
  const { t, fmt, pick } = useAdminI18n();
  const labels = useLabels();
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  /** null: nothing searched yet. */
  const [results, setResults] = useState<ProductRow[] | null>(null);
  // Each search gets a number; an answer that is no longer the latest is dropped.
  const searchNo = useRef(0);
  const lines = draft?.lines ?? null;
  const setLines = (next: Line[]) => draft && setDraft({ ...draft, lines: next });

  const start = () => {
    const first: Line[] = o.items
      .filter((i) => i.variantId && i.variant)
      .map((i) => ({
        variantId: i.variantId as string, qty: i.qty, label: `${i.variantLabelSnapshot}${i.variant?.decant ? ` ${t("decant.tag")}` : ""}`, name: i.productNameSnapshot, image: i.variant?.product.images[0]?.url ?? null, unitPriceDa: i.unitPriceDa,
        // This order already holds its own units, so they count as available to it. A décant counts
        // from its opened bottle (D-082); the server checks the pool again on save.
        max: (i.variant ? i.variant.available : 0) + i.qty,
      }));
    setDraft({ start: first, lines: first });
    focusSoon("order-lines", { preventScroll: true });
  };
  const close = () => {
    setDraft(null);
    typing.cancel();
    searchNo.current++;
    setResults(null);
    setSearch("");
    focusSoon("order-items-edit", { preventScroll: true });
  };
  const find = async () => {
    const q = search.trim();
    if (q.length === 1) return;
    const no = ++searchNo.current;
    if (!q) return setResults(null);
    try {
      const { items } = await catalog.products({ q, status: "ACTIVE", pageSize: 8 });
      if (no === searchNo.current) setResults(items);
    } catch (err) {
      if (no === searchNo.current) toast("error", errorMessage(err));
    }
  };
  const typing = useDebouncedCallback(() => void find());
  const choices = results?.flatMap((p) => p.variants.filter((v) => v.isActive && !lines?.some((l) => l.variantId === v.id)).map((v) => ({ p, v }))) ?? [];
  const save = async () => {
    if (!lines) return;
    setBusy(true);
    try {
      onSaved(await orders.setItems(o.id, lines.map(({ variantId, qty }) => ({ variantId, qty }))));
      toast("success", t("order.items.saved"));
      close();
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const total = lines ? lines.reduce((s, l) => s + l.unitPriceDa * l.qty, 0) : o.subtotalDa;

  const empty = lines?.length === 0;

  return (
    <Panel>
      <div className="mb-2 flex min-h-8 flex-wrap items-center justify-between gap-3">
        <h2 className="font-sans text-[15px] font-bold">{lines ? t("order.items.editing") : t("order.items.count", { count: o.items.reduce((n, i) => n + i.qty, 0) })}</h2>
        {editable && !lines && (
          <Button id="order-items-edit" size="sm" onClick={start}>
            <AdminIcon name="pencil" className="size-4" />
            {t("order.items.edit")}
          </Button>
        )}
      </div>
      {!lines ? (
        <ul className="divide-trait divide-y text-sm">
          {o.items.map((i) => (
            <li key={i.id} className="flex items-start gap-3 py-3">
              <Thumb src={i.variant?.product.images[0]?.url} name={i.productNameSnapshot} fit="contain" />
              <div className="min-w-0 flex-1">
                {i.variant ? <Link to={`/admin/produits/${i.variant.product.id}`} className="font-semibold no-underline hover:underline">{i.productNameSnapshot}</Link> : <span className="font-semibold">{i.productNameSnapshot}</span>}
                <p className="text-encre-2 flex flex-wrap gap-x-3 text-xs">
                  <span><Num>{i.variantLabelSnapshot}</Num>{i.variant?.decant && ` ${t("decant.tag")}`}</span>
                  {i.variant ? <Num className="min-w-0 break-words">{i.variant.sku}</Num> : <span>{t("order.items.removed")}</span>}
                </p>
                <p className="mt-0.5">{/* Nested run: « دج » next to the quantity would otherwise reorder it. */}<Num><Num>{fmt.money(i.unitPriceDa)}</Num> × {i.qty}</Num></p>
              </div>
              <Num className="font-semibold whitespace-nowrap">{fmt.money(i.lineTotalDa)}</Num>
            </li>
          ))}
        </ul>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {empty ? (
            <div id="order-lines" tabIndex={-1} role="status" className="bg-avis-fond rounded-xs px-4 py-3 text-sm">
              <p className="font-semibold">{t("order.items.emptyTitle")}</p>
              <p id="order-items-empty" className="mt-1">{t("order.items.emptyBody")}</p>
            </div>
          ) : (
            <ul id="order-lines" tabIndex={-1} aria-label={t("order.items.editing")} className="divide-trait divide-y">
              {lines.map((l, idx) => (
                <li key={l.variantId} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                  <Thumb src={l.image} name={l.name} fit="contain" />
                  <div className="min-w-40 flex-1">
                    <span className="font-semibold">{l.name}</span> <Num className="text-encre-2">{l.label}</Num>
                    <p className="text-encre-2 text-xs"><Num>{fmt.money(l.unitPriceDa)}</Num> · <span className="num">{t("order.items.available", { count: l.max })}</span></p>
                  </div>
                  <div className="flex flex-1 items-center justify-end gap-2 sm:flex-none">
                    <Input
                      type="number"
                      min={1}
                      max={Math.min(50, l.max)}
                      value={l.qty}
                      aria-label={t("order.items.qtyOf", { name: `${l.name} ${l.label}` })}
                      onChange={(e) => setLines(lines.map((x, j) => (j === idx ? { ...x, qty: Math.max(1, Math.trunc(Number(e.target.value) || 1)) } : x)))}
                      className="num w-20 text-end"
                    />
                    <Num className="min-w-20 text-end font-semibold whitespace-nowrap">{fmt.money(l.unitPriceDa * l.qty)}</Num>
                    <Button
                      variant="ghost"
                      className="px-2"
                      aria-label={`${t("order.items.remove")} ${l.name} ${l.label}`}
                      onClick={() => {
                        setLines(lines.filter((_, j) => j !== idx));
                        focusSoon("order-lines", { preventScroll: true });
                      }}
                    >
                      {t("order.items.remove")}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="border-trait grid grid-cols-1 gap-2 rounded-xs border p-3">
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                typing.cancel();
                void find();
              }}
            >
              <Input id="order-items-search" type="search" value={search} onChange={(e) => { setSearch(e.target.value); typing.run(); }} maxLength={SEARCH_MAX} autoComplete="off" placeholder={t("order.items.addPlaceholder")} aria-label={t("order.items.addLabel")} className="min-w-0 flex-1" />
              <Button type="submit">{t("order.items.find")}</Button>
            </form>
            <p role="status" aria-live="polite" className={results && choices.length === 0 ? "text-encre-2 text-sm" : "sr-only"}>
              {results && (choices.length > 0 ? t("common.results", { count: choices.length }) : t("order.items.noMatch"))}
            </p>
            {choices.length > 0 && (
              <ul className="grid gap-1">
                {choices.map(({ p, v }) => {
                  const avail = v.available;
                  return (
                    <li key={v.id}>
                      <button
                        type="button"
                        disabled={avail <= 0}
                        onClick={() => {
                          setLines([...lines, {
                            variantId: v.id, qty: 1, name: `${p.brand.name} ${pick(p.nameFr, p.nameAr)}`, image: p.images[0]?.url ?? null,
                            label: `${v.concentration ? `${labels.concentration(v.concentration)} ` : ""}${fmt.size(v.size, v.sizeUnit)}${v.decant ? ` ${t("decant.tag")}` : ""}`, unitPriceDa: v.priceDa, max: avail,
                          }]);
                          focusSoon("order-items-search", { preventScroll: true });
                        }}
                        className="hover:bg-papier flex min-h-10 w-full items-center justify-between gap-3 rounded-xs px-2 py-1.5 text-start text-sm disabled:opacity-50"
                      >
                        <span>
                          {p.brand.name} {pick(p.nameFr, p.nameAr)} <Num className="text-encre-2">{fmt.size(v.size, v.sizeUnit)}</Num>{v.decant && <span className="text-encre-2"> {t("decant.tag")}</span>}
                        </span>
                        <span className="num text-encre-2 text-xs whitespace-nowrap">{avail > 0 ? <><Num>{fmt.money(v.priceDa)}</Num> · {t("order.items.inStock", { count: avail })}</> : t("order.items.out")}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
      <dl className="border-trait mt-4 grid gap-1.5 border-t pt-4 text-sm sm:ms-auto sm:max-w-xs">
        <Sum label={t("order.sum.subtotal")}>{fmt.money(total)}</Sum>
        {o.source === "WEB" && <Sum label={t("order.sum.delivery", { mode: labels.deliveryMode(o.deliveryMode) })}>{fmt.money(o.deliveryFeeDa)}</Sum>}
        {o.discountDa > 0 && <Sum label={t("order.sum.discount")}>−{fmt.money(o.discountDa)}</Sum>}
        <div className="border-trait mt-1.5 flex items-baseline justify-between gap-4 border-t pt-2.5 font-bold">
          <dt className="text-base">{t(o.source === "WEB" ? "order.sum.toCollect" : "order.sum.collected")}</dt>
          <dd className="text-end text-xl"><Num>{fmt.money(total - o.discountDa + o.deliveryFeeDa)}</Num></dd>
        </div>
      </dl>
      {lines && (
        <>
          <p className="text-encre-2 mt-4 text-xs text-pretty">{t("order.items.hint")}</p>
          {/* Phones: the bar stays at the bottom of the screen while the panel is in view. */}
          <div className="border-trait bg-nacre sticky bottom-0 z-10 -mx-5 mt-4 -mb-5 flex justify-end gap-2 rounded-b-xs border-t px-5 py-3 sm:static">
            <Button variant="ghost" disabled={busy} onClick={close}>{t("common.cancel")}</Button>
            <Button variant="primary" busy={busy} pristine={!dirty} disabled={empty} aria-describedby={empty ? "order-items-empty" : undefined} onClick={save}>{t("order.items.save")}</Button>
          </div>
        </>
      )}
    </Panel>
  );
}

const Sum = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex justify-between gap-4">
    <dt className="text-encre-2">{label}</dt>
    <dd className="text-end"><Num>{children}</Num></dd>
  </div>
);

// ───────────── Status ─────────────

/** `quiet`: the call form is on screen and holds the one filled button of the page. */
function StatusPanel({ order: o, itemsDirty, quiet, onSaved }: { order: OrderDetail; itemsDirty: boolean; quiet: boolean; onSaved: (o: OrderDetail) => void }) {
  const can = useCan();
  const toast = useToast();
  const { t } = useAdminI18n();
  const labels = useLabels();
  const askDiscard = useConfirmDiscard();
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
    // The item editor may be in a hidden tab: leaving the editable statuses would drop its changes unseen.
    if (itemsDirty && !HOLDING.includes(target) && !(await askDiscard(t("order.status.unsavedItems")))) return;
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
      toast("error", errorMessage(err));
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
              <Button key={s} variant={s === "ANNULEE" || s === "RETOURNEE" ? "danger" : !quiet && !target && s === allowed[0] ? "primary" : "secondary"} className="aria-pressed:border-accent aria-pressed:bg-accent-fond" aria-pressed={target === s} onClick={() => setTarget(target === s ? null : s)}>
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
                <Button variant={target === "ANNULEE" || target === "RETOURNEE" ? "danger" : quiet ? "secondary" : "primary"} busy={busy} disabled={target === "ANNULEE" && reason.trim().length < 2} onClick={go}>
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

/** « Label : value » row; the fixed label column lines the values up across the card's two lists. */
function Info({ label, children }: { label: string; children: ReactNode }) {
  const { t } = useAdminI18n();
  return (
    <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-x-3">
      <dt className="text-encre-2">{t("order.customer.labelled", { label })}</dt>
      <dd className="font-semibold break-words">{children}</dd>
    </div>
  );
}

function Customer({ order: o, editable, writable, onSaved }: { order: OrderDetail; editable: boolean; writable: boolean; onSaved: (o: OrderDetail) => void }) {
  const toast = useToast();
  const { t, fmt, pick } = useAdminI18n();
  const labels = useLabels();
  const [open, setOpen] = useState(false);
  const [wilayas, setWilayas] = useState<Omit<Wilaya, "_count">[]>([]);
  const [communes, setCommunes] = useState<Commune[]>([]);
  const [draft, setDraft] = useState({ customerName: "", phone: "", wilayaCode: 0, communeId: 0, deliveryMode: "HOME" as "HOME" | "DESK", address: "", note: "", fee: "" });
  const [opened, setOpened] = useState(draft);
  const { dirty } = useDirty(opened, draft);
  const [error, setError] = useState<string | null>(null);
  /** Refusals by field, from the checks below or from the server (D-092). */
  const [fields, setFields] = useState<Record<string, string>>({});
  const errorText = useErrorText();
  const [busy, setBusy] = useState(false);

  const web = o.source === "WEB";
  const edit = async () => {
    const current = {
      customerName: o.customerName, phone: o.phoneDisplay, wilayaCode: o.wilayaCode ?? 16, communeId: o.communeId ?? 0,
      deliveryMode: (o.deliveryMode === "DESK" ? "DESK" : "HOME") as "HOME" | "DESK", address: o.address ?? "", note: o.note ?? "", fee: String(o.deliveryFeeDa),
    };
    setOpened(current);
    setDraft(current);
    setError(null);
    setFields({});
    setOpen(true);
    try {
      const [w, c] = await Promise.all([delivery.rates(), delivery.communes(o.wilayaCode ?? 16)]);
      setWilayas(w);
      setCommunes(c);
    } catch (err) {
      setError(errorMessage(err));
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
    // The shared rules first (shared/rules.js): the server says the same, but this needs no round trip.
    const fee = parseDa(draft.fee, LIMITS.feeMax);
    const name = nameIssue(draft.customerName);
    const address = draft.deliveryMode === "HOME" ? addressIssue(draft.address) : null;
    const local: Record<string, string> = {};
    if (name) local.customerName = errorText.issue({ code: name, message: "", params: { max: LIMITS.name } });
    if (!isAlgerianMobile(draft.phone)) local.phone = t("errors.PHONE_INVALID");
    if (!draft.communeId) local.communeId = t("errors.COMMUNE_REQUIRED");
    if (address) local.address = errorText.issue({ code: address, message: "", params: { max: LIMITS.address } });
    // A cleared fee is not « free »: 0 is typed on purpose (forms audit FM3).
    if (!fee.ok) local.deliveryFeeDa = errorText.number(fee, LIMITS.feeMax) ?? "";
    else if (fee.value === null) local.deliveryFeeDa = t("errors.REQUIRED");
    setFields(local);
    if (Object.keys(local).length || !fee.ok || fee.value === null) {
      setError(t("common.errorsIn", { count: Object.keys(local).length }));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const next = await orders.update(o.id, {
        customerName: draft.customerName, phone: draft.phone, wilayaCode: draft.wilayaCode, communeId: draft.communeId, deliveryMode: draft.deliveryMode,
        address: draft.deliveryMode === "HOME" ? draft.address : "", note: draft.note, deliveryFeeDa: fee.value,
      });
      onSaved(next);
      toast("success", t("order.customer.saved"));
      setOpen(false);
    } catch (err) {
      const e = toApiError(err);
      const byField = errorText.fields(e);
      setFields(byField);
      setError(Object.keys(byField).length ? t("common.errorsIn", { count: Object.keys(byField).length }) : errorTextOf(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel
      title={t(web ? "order.customer.titleWeb" : "order.customer.title")}
      actions={editable && (
        <Button size="sm" aria-label={t("order.customer.sheet")} onClick={edit}>
          <AdminIcon name="pencil" className="size-4" />
          {t("common.edit")}
        </Button>
      )}
    >
      <div className="grid gap-4 text-sm">
        <dl className="grid gap-2.5">
          <Info label={t("order.customer.name")}><bdi>{o.customerName}</bdi></Info>
          <Info label={t("order.customer.number")}>
            {o.phoneNormalized ? (
              <a href={`tel:${o.phoneNormalized}`} className="num -my-2.5 inline-block py-2.5" dir="ltr">{o.phoneDisplay}</a>
            ) : (
              <span className="text-encre-2 font-normal">{t("order.customer.noPhone")}</span>
            )}
          </Info>
        </dl>
        <dl className="border-trait grid gap-2.5 border-t pt-4">
          <Info label={t("order.customer.mode")}>{t(`order.customer.modes.${web ? o.deliveryMode : "PICKUP"}`)}</Info>
          {web ? (
            <>
              <Info label={t("orders.wilaya")}>{o.wilaya ? <><Num>{o.wilaya.code}</Num> {pick(o.wilaya.nameFr, o.wilaya.nameAr)}</> : "—"}</Info>
              {o.commune && <Info label={t("order.customer.commune")}>{pick(o.commune.nameFr, o.commune.nameAr)}</Info>}
              {o.address && <Info label={t("order.customer.address")}><bdi className="whitespace-pre-line">{o.address}</bdi></Info>}
              <Info label={t("order.customer.feeShort")}><Num>{fmt.money(o.deliveryFeeDa)}</Num></Info>
            </>
          ) : (
            o.seller && <Info label={t("order.customer.seller")}><bdi>{o.seller.name}</bdi></Info>
          )}
        </dl>
        {o.note && (
          <div className="bg-avis-fond flex gap-2.5 rounded-xs px-3 py-2.5">
            <AdminIcon name="note" className="text-avis mt-px size-5 shrink-0" />
            <div className="min-w-0">
              <p className="text-avis text-[13px] font-semibold">{t("order.customer.note")}</p>
              <p className="mt-0.5 break-words whitespace-pre-line"><bdi>{o.note}</bdi></p>
            </div>
          </div>
        )}
        {web && !editable && (
          <p className="text-encre-2 text-xs">{HOLDING.includes(o.status) && !writable ? t("order.customer.noRight") : t("order.customer.locked", { status: labels.orderStatus(o.status) })}</p>
        )}
      </div>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        dirty={dirty}
        busy={busy}
        title={t("order.customer.sheet")}
        footer={
          <>
            <SheetCancel variant="ghost" />
            <Button variant="primary" busy={busy} pristine={!dirty} onClick={save}>{t("common.save")}</Button>
          </>
        }
      >
        <div className="grid gap-4">
          {error && <ErrorNote>{error}</ErrorNote>}
          <Field label={t("order.customer.name")} required error={fields.customerName}>{(id, d) => <Input id={id} aria-describedby={d} autoCapitalize="words" value={draft.customerName} onChange={(e) => setDraft({ ...draft, customerName: e.target.value })} />}</Field>
          <Field label={t("order.customer.phone")} required hint={t("order.customer.phoneHint")} error={fields.phone}>
            {(id, d) => <Input id={id} aria-describedby={d} type="tel" inputMode="tel" dir="ltr" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} />}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("orders.wilaya")} required>
              {(id) => (
                <Select id={id} value={draft.wilayaCode} onChange={(e) => void pickWilaya(Number(e.target.value))}>
                  {wilayas.map((w) => <option key={w.code} value={w.code}>{w.code} · {pick(w.nameFr, w.nameAr)}</option>)}
                </Select>
              )}
            </Field>
            <Field label={t("order.customer.commune")} required error={fields.communeId}>
              {(id, d) => (
                <Select id={id} aria-describedby={d} value={draft.communeId} onChange={(e) => setDraft({ ...draft, communeId: Number(e.target.value) })}>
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
                <label key={m} className="inline-flex min-h-10 items-center gap-2">
                  <input type="radio" name="mode" className="accent-accent size-4" checked={draft.deliveryMode === m} onChange={() => pickMode(m)} />
                  {labels.deliveryMode(m)}
                </label>
              ))}
            </div>
          </fieldset>
          {draft.deliveryMode === "HOME" && (
            <Field label={t("order.customer.address")} required error={fields.address}>{(id, d) => <Textarea id={id} aria-describedby={d} rows={2} className="min-h-0" value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} />}</Field>
          )}
          <Field label={t("order.customer.fee")} hint={t("order.customer.feeHint")} required error={fields.deliveryFeeDa}>
            {(id, d) => <Input id={id} aria-describedby={d} inputMode="numeric" dir="ltr" className="num" value={draft.fee} onChange={(e) => setDraft({ ...draft, fee: e.target.value })} />}
          </Field>
          <Field label={t("order.customer.note")}>{(id) => <Textarea id={id} rows={2} className="min-h-0" value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />}</Field>
        </div>
      </Sheet>
    </Panel>
  );
}

// ───────────── Shipment ─────────────

const FINAL: readonly OrderStatus[] = ["LIVREE", "RETOURNEE", "ANNULEE"];

function Shipment({ order: o, writable, onSaved }: { order: OrderDetail; writable: boolean; onSaved: (o: OrderDetail) => void }) {
  const toast = useToast();
  const { t, fmt } = useAdminI18n();
  const labels = useLabels();
  const [carrier, setCarrier] = useState(o.carrierName ?? "");
  const [tracking, setTracking] = useState(o.trackingNumber ?? "");
  const [busy, setBusy] = useState(false);
  const { dirty } = useDirty({ carrier: o.carrierName, tracking: o.trackingNumber }, { carrier, tracking });
  const closed = FINAL.includes(o.status);
  const editable = writable && !closed;
  const filled = Boolean(o.carrierName || o.trackingNumber);
  // Nothing recorded yet: the fields are there straight away. Otherwise « Modifier » opens them.
  const [opened, setOpened] = useState(false);
  const editing = editable && (opened || !filled);
  const dates = ([["shippedAt", "EXPEDIEE"], ["deliveredAt", "LIVREE"], ["returnedAt", "RETOURNEE"]] as const).flatMap(([key, status]) => {
    const at = reachedAt(o, status);
    return at ? [{ key, at }] : [];
  });

  const save = async () => {
    setBusy(true);
    try {
      onSaved(await orders.update(o.id, { carrierName: carrier, trackingNumber: tracking }));
      toast("success", t("order.ship.saved"));
      focusSoon("order-ship", { preventScroll: true });
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const cancel = () => {
    setCarrier(o.carrierName ?? "");
    setTracking(o.trackingNumber ?? "");
    setOpened(false);
    focusSoon("order-ship", { preventScroll: true });
  };
  return (
    <Panel
      title={t("order.ship.title")}
      description={editable ? t("order.ship.hint") : undefined}
      actions={editable && !editing && (
        <Button size="sm" aria-label={t("order.ship.editLabel")} onClick={() => setOpened(true)}>
          <AdminIcon name="pencil" className="size-4" />
          {t("common.edit")}
        </Button>
      )}
    >
      <div className="grid gap-3 text-sm">
        {!filled && <p className="text-encre-2">{t(closed ? "order.ship.none" : "order.ship.empty")}</p>}
        {editing && (
          <>
            <Field label={t("order.ship.carrier")}>{(id) => <Input id={id} autoFocus={opened} value={carrier} onChange={(e) => setCarrier(e.target.value)} placeholder={t("order.ship.carrierPlaceholder")} />}</Field>
            <Field label={t("order.ship.tracking")}>{(id) => <Input id={id} value={tracking} onChange={(e) => setTracking(e.target.value)} />}</Field>
            <div className="flex gap-2">
              <Button size="sm" busy={busy} pristine={!dirty} onClick={save}>{t("order.ship.save")}</Button>
              {filled && <Button size="sm" variant="ghost" disabled={busy} onClick={cancel}>{t("common.cancel")}</Button>}
            </div>
          </>
        )}
        {((filled && !editing) || dates.length > 0) && (
          <dl className="grid gap-2">
            {filled && !editing && (
              <>
                <div>
                  <dt className="text-encre-2 text-xs">{t("order.ship.carrier")}</dt>
                  <dd className="font-semibold break-words"><bdi>{o.carrierName || "—"}</bdi></dd>
                </div>
                <div>
                  <dt className="text-encre-2 text-xs">{t("order.ship.tracking")}</dt>
                  <dd className="flex items-center gap-1">
                    <Num className="min-w-0 text-[15px] font-semibold break-all">{o.trackingNumber || "—"}</Num>
                    {o.trackingNumber && <CopyButton text={o.trackingNumber} label={t("order.ship.copy")} done={t("order.ship.copied")} />}
                  </dd>
                </div>
              </>
            )}
            {dates.map((d) => (
              <div key={d.key} className="flex flex-wrap justify-between gap-x-4">
                <dt className="text-encre-2">{t(`order.ship.${d.key}`)}</dt>
                <dd><span className="num">{fmt.dateTime(d.at)}</span></dd>
              </div>
            ))}
          </dl>
        )}
        {!editable && <p className="text-encre-2 text-xs">{closed ? t("order.ship.locked", { status: labels.orderStatus(o.status) }) : t("order.ship.noRight")}</p>}
      </div>
    </Panel>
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
      toast("error", errorMessage(err));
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
      <div className="mb-3"><PhoneHistoryLine history={o.phoneHistory} /></div>
      {o.otherOrders.length === 0 ? (
        <p className="text-encre-2 text-sm">{t("order.phone.noOther")}</p>
      ) : (
        <ul className="divide-trait divide-y text-sm">
          {o.otherOrders.map((x) => (
            <li key={x.id} className="flex items-center justify-between gap-2 py-2">
              <Link to={`/admin/commandes/${x.id}`} className="num font-semibold no-underline hover:underline relative pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-3 pointer-coarse:after:content-['']">{x.number}</Link>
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
