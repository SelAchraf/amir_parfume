import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import type { Route } from "./+types/pos";
import { pos, toApiError } from "~/services/admin";
import { isAlgerianMobile } from "~/lib/phone";
import { Badge, Button, Check, ErrorNote, Field, Input, Num, PageHeader, Sheet, cx } from "~/components/admin/ui";
import { PrintableReceipt, printReceipt } from "~/components/admin/receipt";
import { adminTitle, useAdminI18n } from "~/components/admin/i18n";
import type { PosItem, ReceiptData, SaleDiscount, SaleResult, SalesDay } from "~/types/admin";
import { useCan } from "./layout";

export const meta: Route.MetaFunction = () => adminTitle("pos.title");

type Line = { item: PosItem; qty: number };
const CART_KEY = "amir-pos:cart";
const AUTO_KEY = "amir-pos:auto-print";

const load = <T,>(k: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(k);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};
const save = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* private mode: the cart simply isn't kept across reloads */
  }
};

/** Exact amount plus the next round sums a customer is likely to hand over (500 / 1 000 / 2 000 / 5 000 DA). */
function cashSuggestions(total: number): number[] {
  if (total <= 0) return [];
  const out = new Set<number>();
  for (const step of [500, 1000, 2000, 5000]) {
    const v = Math.ceil(total / step) * step;
    if (v > total) out.add(v);
  }
  return [...out].sort((a, b) => a - b).slice(0, 3);
}

const isTyping = (el: Element | null) => !!el && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el as HTMLElement).isContentEditable);

/**
 * Counter sale (D-011, D-017). Built for a keyboard-wedge scanner: the scanner "types" the code and
 * presses Enter. Typing anywhere on the page goes to the scan field, so a scan never gets lost.
 * F2: scan field · F9 or Ctrl+Entrée: encaisser · Entrée after a sale: next customer.
 */
export default function Pos() {
  const can = useCan();
  const { t, fmt } = useAdminI18n();
  const scanRef = useRef<HTMLInputElement>(null);
  const [cart, setCart] = useState<Line[]>(() => (typeof window === "undefined" ? [] : load<Line[]>(CART_KEY, [])));
  const [scan, setScan] = useState("");
  const [flash, setFlash] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [results, setResults] = useState<PosItem[]>([]);
  const [received, setReceived] = useState("");
  const [customer, setCustomer] = useState<{ open: boolean; name: string; phone: string }>({ open: false, name: "", phone: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ sale: SaleResult; receipt: ReceiptData | null } | null>(null);
  const [autoPrint, setAutoPrint] = useState(() => (typeof window === "undefined" ? false : load<boolean>(AUTO_KEY, false)));
  const [a4, setA4] = useState(false);
  const [salesOpen, setSalesOpen] = useState(false);
  // Manual discount for this sale (D-058): an amount in DA or a percentage of the subtotal.
  const [disc, setDisc] = useState<{ type: SaleDiscount["type"]; value: string }>({ type: "AMOUNT", value: "" });

  useEffect(() => save(CART_KEY, cart), [cart]);

  const subtotal = cart.reduce((s, l) => s + l.item.priceDa * l.qty, 0);
  // The server recomputes all of this from the catalogue (D-058); the till only previews it.
  const canDiscount = can("pos:discount");
  const discText = disc.value.trim();
  const discValue = discText === "" ? 0 : Number(discText);
  const discError =
    !canDiscount || discText === ""
      ? null
      : !Number.isInteger(discValue)
        ? t("pos.discount.errInt")
        : discValue < 0
          ? t("pos.discount.errNegative")
          : disc.type === "PERCENT" && discValue > 100
            ? t("pos.discount.errPercent")
            : disc.type === "AMOUNT" && discValue > subtotal
              ? t("pos.discount.errOver", { amount: `\u2066${fmt.money(subtotal)}\u2069` }) // an LTR run inside Arabic text
              : null;
  const discountDa = !canDiscount || discError ? 0 : disc.type === "PERCENT" ? Math.floor((subtotal * discValue) / 100) : discValue;
  const total = subtotal - discountDa;
  const units = cart.reduce((s, l) => s + l.qty, 0);
  const receivedDa = received === "" ? null : Math.trunc(Number(received));
  const short = receivedDa !== null && receivedDa < total;
  const change = receivedDa !== null && !short ? receivedDa - total : 0;
  const phoneInvalid = customer.phone.trim() !== "" && !isAlgerianMobile(customer.phone);

  const focusScan = () => scanRef.current?.focus();

  // Latest cart for decisions made outside a render (two quick scans must both count).
  const cartRef = useRef(cart);
  useEffect(() => {
    cartRef.current = cart;
  }, [cart]);

  const add = useCallback((item: PosItem) => {
    setResults([]);
    const c = cartRef.current;
    const current = c.find((l) => l.item.variantId === item.variantId)?.qty ?? 0;
    if (current + 1 > item.available) {
      setFlash({ tone: "error", text: item.available === 0 ? t("pos.flash.out", { name: `${item.name} ${item.label}` }) : t("pos.flash.only", { count: item.available, name: `${item.name} ${item.label}` }) });
      return;
    }
    const next = current ? c.map((l) => (l.item.variantId === item.variantId ? { item, qty: l.qty + 1 } : l)) : [...c, { item, qty: 1 }];
    cartRef.current = next;
    setCart(next);
    setFlash({ tone: "ok", text: t("pos.flash.added", { name: `${item.name} ${item.label}`, price: fmt.money(item.priceDa) }) });
  }, [t, fmt]);

  const submitScan = async () => {
    const code = scan.trim();
    setScan("");
    if (!code) return;
    try {
      add(await pos.lookup(code));
    } catch (err) {
      const e = toApiError(err);
      if (e.status !== 404) return setFlash({ tone: "error", text: e.message });
      // Not a code: treat it as a name search (items without a label).
      if (code.length >= 2 && /\D/.test(code)) {
        const found = await pos.search(code).catch(() => []);
        if (found.length === 1 && found[0]) return add(found[0]);
        if (found.length > 1) {
          setResults(found);
          return setFlash({ tone: "ok", text: t("pos.flash.many", { count: found.length, code }) });
        }
      }
      setFlash({ tone: "error", text: t("pos.flash.none", { code }) });
    } finally {
      focusScan();
    }
  };

  const setQty = (variantId: string, qty: number) =>
    setCart((c) => c.flatMap((l) => (l.item.variantId !== variantId ? [l] : qty <= 0 ? [] : [{ ...l, qty: Math.min(qty, l.item.available) }])));

  const reset = () => {
    setCart([]);
    setReceived("");
    setCustomer({ open: false, name: "", phone: "" });
    setDisc({ type: "AMOUNT", value: "" });
    setDone(null);
    setError(null);
    setFlash(null);
    setResults([]);
    setTimeout(focusScan, 0);
  };

  const checkout = async () => {
    if (!cart.length || busy || short || phoneInvalid || discError) return;
    setBusy(true);
    setError(null);
    try {
      const sale = await pos.sell({
        items: cart.map((l) => ({ variantId: l.item.variantId, qty: l.qty })),
        ...(receivedDa !== null ? { amountReceivedDa: receivedDa } : {}),
        ...(customer.name.trim() ? { customerName: customer.name.trim() } : {}),
        ...(customer.phone.trim() ? { phone: customer.phone.trim() } : {}),
        ...(discountDa > 0 ? { discount: { type: disc.type, value: discValue } } : {}),
      });
      setDisc({ type: "AMOUNT", value: "" });
      setCart([]);
      const receipt = await pos.receipt(sale.id).catch(() => null);
      setDone({ sale, receipt });
      if (autoPrint && receipt) printReceipt();
    } catch (err) {
      const e = toApiError(err);
      setError(e.details?.map((d) => d.message).join(" · ") || e.message);
    } finally {
      setBusy(false);
    }
  };

  // Keyboard: scans typed anywhere land in the scan field; shortcuts for the till.
  const checkoutRef = useRef(checkout);
  const resetRef = useRef(reset);
  useEffect(() => {
    checkoutRef.current = checkout;
    resetRef.current = reset;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (salesOpen) return;
      if (e.key === "F2") {
        e.preventDefault();
        scanRef.current?.focus();
      } else if (e.key === "F9" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) {
        e.preventDefault();
        void checkoutRef.current();
      } else if (e.key === "Escape") {
        setResults([]);
      } else if (!isTyping(document.activeElement) && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (document.querySelector("[data-pos-done]")) {
          if (e.key === "p" || e.key === "P") {
            e.preventDefault();
            printReceipt();
          }
          return;
        }
        scanRef.current?.focus(); // the key itself is then typed into the scan field
      } else if (e.key === "Enter" && document.querySelector("[data-pos-done]") && !(document.activeElement instanceof HTMLButtonElement)) {
        e.preventDefault();
        resetRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [salesOpen]);

  const suggestions = cashSuggestions(total);

  return (
    <div>
      <PageHeader
        title={t("pos.title")}
        description={<span>{t("pos.intro")} <kbd className="kbd">F2</kbd> {t("pos.keyScan")} · <kbd className="kbd">F9</kbd> {t("pos.keyCheckout")}</span>}
        actions={<Button onClick={() => setSalesOpen(true)}>{t("pos.today")}</Button>}
      />

      {done ? (
        <section data-pos-done className="border-trait bg-nacre mx-auto grid max-w-xl justify-items-center gap-5 rounded-xs border px-6 py-10 text-center">
          <p className="text-encre-2 text-sm">
            {t("pos.done.sale")} <span className="num font-semibold">{done.sale.number}</span> · <Num>{fmt.money(done.sale.totalDa)}</Num>
            {done.sale.discountDa > 0 && <> · {t("order.sum.discount")} <Num>−{fmt.money(done.sale.discountDa)}</Num></>}
          </p>
          <div>
            <p className="text-encre-2 text-sm">{t("pos.done.change")}</p>
            <p className="font-sans text-[3.25rem] leading-none font-bold tracking-tight"><Num>{fmt.money(done.sale.changeDa)}</Num></p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="primary" size="md" className="h-12 px-6 text-base" onClick={reset} autoFocus>{t("pos.done.next")}</Button>
            <Button className="h-12 px-6 text-base" disabled={!done.receipt} onClick={printReceipt}>{t("pos.done.print")}</Button>
          </div>
          <div className="text-encre-2 flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs">
            <Check label={t("pos.done.autoPrint")} checked={autoPrint} onChange={(e) => { setAutoPrint(e.target.checked); save(AUTO_KEY, e.target.checked); }} />
            <Check label={t("pos.done.a4")} checked={a4} onChange={(e) => setA4(e.target.checked)} />
          </div>
          <p className="text-encre-2 text-xs"><kbd className="kbd">{t("pos.done.enterKey")}</kbd> {t("pos.done.enterHint")} · <kbd className="kbd">P</kbd> {t("pos.done.printHint")}</p>
          <PrintableReceipt data={done.receipt} a4={a4} />
        </section>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          <section className="grid gap-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitScan();
              }}
              className="relative"
            >
              <label htmlFor="pos-scan" className="sr-only">{t("pos.scanLabel")}</label>
              <input
                id="pos-scan"
                ref={scanRef}
                value={scan}
                onChange={(e) => setScan(e.target.value)}
                autoFocus
                autoComplete="off"
                spellCheck={false}
                enterKeyHint="search"
                placeholder={t("pos.scanPlaceholder")}
                className="border-encre bg-nacre text-encre placeholder:text-encre-2 num focus:border-accent h-14 w-full rounded-xs border-2 px-4 text-lg focus:shadow-[0_0_0_2px_var(--color-accent-fond)] focus:outline-none focus-visible:outline-none"
              />
              {results.length > 0 && (
                <ul role="listbox" aria-label={t("pos.found")} className="border-trait bg-nacre absolute inset-x-0 top-full z-10 mt-1 max-h-80 overflow-y-auto rounded-xs border shadow-[0_8px_24px_color-mix(in_oklab,var(--color-prune)_12%,transparent)]">
                  {results.map((r) => (
                    <li key={r.variantId} role="option" aria-selected={false}>
                      <button
                        type="button"
                        disabled={r.available <= 0}
                        onClick={() => {
                          add(r);
                          focusScan();
                        }}
                        className="hover:bg-accent-fond flex min-h-12 w-full items-center justify-between gap-3 px-4 py-2.5 text-start text-sm disabled:text-encre-2 disabled:hover:bg-transparent"
                      >
                        <span>
                          <span className="font-semibold">{r.name}</span> <span className="num text-encre-2">{r.label}</span>
                        </span>
                        <span className="num text-encre-2 whitespace-nowrap">{r.available > 0 ? <><Num>{fmt.money(r.priceDa)}</Num> · {t("order.items.inStock", { count: r.available })}</> : t("order.items.out")}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </form>
            <p role="status" aria-live="polite" className={cx("min-h-5 text-sm", flash?.tone === "error" ? "text-alerte font-semibold" : "text-encre-2")}>
              {flash?.text}
            </p>

            <div className="border-trait bg-nacre rounded-xs border">
              {cart.length === 0 ? (
                <div className="px-5 py-14 text-center">
                  <p className="font-semibold">{t("pos.empty")}</p>
                  <p className="text-encre-2 mt-1 text-sm">{t("pos.emptyBody")}</p>
                </div>
              ) : (
                <ul className="divide-trait divide-y">
                  {cart.map((l) => (
                    <li key={l.item.variantId} className="grid grid-cols-[2.75rem_1fr_auto] items-center gap-3 px-4 py-3 sm:grid-cols-[2.75rem_1fr_auto_6.5rem]">
                      <span className="bg-poudre size-11 overflow-hidden rounded-xs">
                        {l.item.image && <img src={l.item.image} alt="" width={44} height={44} className="size-full object-cover" />}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate font-semibold">{l.item.name}</span>
                        <span className="num text-encre-2 text-xs">
                          {l.item.label} · <Num>{fmt.money(l.item.priceDa)}</Num>
                          {!l.item.online && <span className="ms-1"><Badge>{t("pos.offline")}</Badge></span>}
                        </span>
                      </span>
                      <span className="flex items-center gap-1">
                        <Button variant="secondary" className="w-10 px-0 text-lg" aria-label={t("pos.minus", { name: l.item.name })} onClick={() => setQty(l.item.variantId, l.qty - 1)}>−</Button>
                        <span className="num w-8 text-center text-base font-bold" aria-label={t("pos.qty")}>{l.qty}</span>
                        <Button variant="secondary" className="w-10 px-0 text-lg" aria-label={t("pos.plus", { name: l.item.name })} disabled={l.qty >= l.item.available} onClick={() => setQty(l.item.variantId, l.qty + 1)}>+</Button>
                      </span>
                      <span className="col-span-3 text-end font-semibold sm:col-span-1"><Num>{fmt.money(l.item.priceDa * l.qty)}</Num></span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {cart.length > 0 && (
              <div>
                <Button variant="ghost" size="sm" onClick={() => { setCart([]); setDisc({ type: "AMOUNT", value: "" }); focusScan(); }}>{t("pos.clear")}</Button>
              </div>
            )}
          </section>

          <aside className="border-trait bg-nacre grid gap-4 rounded-xs border p-5 lg:sticky lg:top-6">
            <dl className="grid gap-3">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <dt className="text-encre-2">{t("order.sum.subtotal")} · <span className="num">{t("pos.units", { count: units })}</span></dt>
                <dd className="font-semibold"><Num>{fmt.money(subtotal)}</Num></dd>
              </div>
              {canDiscount && cart.length > 0 && (
                <div>
                  <dt className="sr-only">{t("pos.discount.label")}</dt>
                  <dd>
                    <Field label={t("pos.discount.label")} hint={t("pos.discount.hint")} error={discError ?? undefined}>
                      {(id, d) => (
                        <div className="flex gap-2">
                          <Input
                            id={id}
                            aria-describedby={d}
                            aria-invalid={discError ? true : undefined}
                            type="number"
                            inputMode="numeric"
                            min={0}
                            max={disc.type === "PERCENT" ? 100 : subtotal}
                            step={1}
                            dir="ltr"
                            className="num flex-1 text-end"
                            placeholder="0"
                            value={disc.value}
                            onChange={(e) => setDisc({ ...disc, value: e.target.value })}
                          />
                          <div role="group" aria-label={t("pos.discount.unit")} className="border-trait-fort flex shrink-0 overflow-hidden rounded-xs border">
                            {(["AMOUNT", "PERCENT"] as const).map((u) => (
                              <button
                                key={u}
                                type="button"
                                aria-pressed={disc.type === u}
                                onClick={() => setDisc({ ...disc, type: u })}
                                className={cx(
                                  "num min-w-12 px-3 text-sm font-semibold transition-colors duration-150 ease-expo",
                                  disc.type === u ? "bg-encre text-nacre" : "bg-nacre text-encre-2 hover:bg-poudre hover:text-encre",
                                )}
                              >
                                {u === "AMOUNT" ? t("pos.discount.da") : "%"}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </Field>
                  </dd>
                </div>
              )}
              {discountDa > 0 && (
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <dt className="text-encre-2">
                    {disc.type === "PERCENT" ? <>{t("order.sum.discount")} <Num>({discValue} %)</Num></> : t("order.sum.discount")}
                  </dt>
                  <dd className="text-accent font-semibold"><Num>−{fmt.money(discountDa)}</Num></dd>
                </div>
              )}
              <div className="border-trait flex items-baseline justify-between gap-3 border-t pt-3">
                <dt className="text-sm font-semibold">{t("pos.total")}</dt>
                <dd className="font-sans text-[2.25rem] leading-none font-bold tracking-tight"><Num>{fmt.money(total)}</Num></dd>
              </div>
            </dl>

            <Field label={t("pos.received")} hint={received === "" ? t("pos.receivedHint") : undefined} error={short ? t("pos.missing", { amount: fmt.money(total - (receivedDa ?? 0)) }) : undefined}>
              {(id, d) => (
                <Input id={id} aria-describedby={d} aria-invalid={short || undefined} type="number" inputMode="numeric" min={0} className="num h-12 text-lg" value={received} onChange={(e) => setReceived(e.target.value)} />
              )}
            </Field>
            {suggestions.length > 0 && (
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => setReceived(String(total))}>{t("pos.exact")}</Button>
                {suggestions.map((v) => (
                  <Button key={v} onClick={() => setReceived(String(v))}><Num>{fmt.money(v)}</Num></Button>
                ))}
              </div>
            )}
            <div className="border-trait flex items-baseline justify-between border-t pt-3">
              <span className="text-sm font-semibold">{t("order.sum.change")}</span>
              <span className="text-2xl font-bold"><Num>{fmt.money(change)}</Num></span>
            </div>

            {customer.open ? (
              <div className="grid gap-3">
                <Field label={t("pos.customerName")}>{(id) => <Input id={id} value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} />}</Field>
                <Field label={t("pos.phone")} hint={t("pos.phoneHint")} error={phoneInvalid ? t("pos.phoneInvalid") : undefined}>
                  {(id, d) => <Input id={id} aria-describedby={d} aria-invalid={phoneInvalid || undefined} inputMode="tel" dir="ltr" value={customer.phone} onChange={(e) => setCustomer({ ...customer, phone: e.target.value })} />}
                </Field>
              </div>
            ) : (
              <button type="button" className="text-accent min-h-10 justify-self-start text-sm font-semibold underline-offset-4 hover:underline" onClick={() => setCustomer({ ...customer, open: true })}>
                {t("pos.addCustomer")}
              </button>
            )}

            {error && <ErrorNote>{error}</ErrorNote>}
            <Button variant="primary" className="h-14 text-lg" busy={busy} disabled={!cart.length || short || phoneInvalid || !!discError} onClick={checkout}>
              {t("pos.checkout")} {cart.length > 0 && <Num>{fmt.money(total)}</Num>}
            </Button>
          </aside>
        </div>
      )}

      {salesOpen && <SalesSheet canSeeAll={can("dashboard:read")} canOpenOrders={can("orders:write")} onClose={() => { setSalesOpen(false); setTimeout(focusScan, 0); }} />}
    </div>
  );
}

function SalesSheet({ canSeeAll, canOpenOrders, onClose }: { canSeeAll: boolean; canOpenOrders: boolean; onClose: () => void }) {
  const { t, fmt } = useAdminI18n();
  const [scope, setScope] = useState<"me" | "all">(canSeeAll ? "all" : "me");
  const [state, setState] = useState<{ data: SalesDay | null; error: string | null; key: string }>({ data: null, error: null, key: "" });
  const key = scope;
  useEffect(() => {
    let live = true;
    pos
      .sales({ seller: scope })
      .then((data) => live && setState({ data, error: null, key: scope }))
      .catch((err: unknown) => live && setState({ data: null, error: toApiError(err).message, key: scope }));
    return () => {
      live = false;
    };
  }, [scope]);
  const data = state.key === key ? state.data : null;

  return (
    <Sheet open onClose={onClose} title={t("pos.today")}>
      <div className="grid gap-4">
        {canSeeAll && (
          <div className="flex gap-2" role="group" aria-label={t("pos.sales.seller")}>
            <Button size="sm" variant={scope === "all" ? "primary" : "secondary"} aria-pressed={scope === "all"} onClick={() => setScope("all")}>{t("pos.sales.all")}</Button>
            <Button size="sm" variant={scope === "me" ? "primary" : "secondary"} aria-pressed={scope === "me"} onClick={() => setScope("me")}>{t("pos.sales.mine")}</Button>
          </div>
        )}
        {state.error && <ErrorNote>{state.error}</ErrorNote>}
        {!data && !state.error && <p className="text-encre-2 text-sm">{t("common.loading")}</p>}
        {data && (
          <>
            <dl className="border-trait grid grid-cols-3 divide-x divide-trait rounded-xs border text-center">
              <div className="p-3"><dt className="text-encre-2 text-xs">{t("pos.sales.count")}</dt><dd className="num text-base sm:text-xl font-bold">{data.totals.count}</dd></div>
              <div className="p-3"><dt className="text-encre-2 text-xs">{t("orders.col.items")}</dt><dd className="num text-base sm:text-xl font-bold">{data.totals.units}</dd></div>
              <div className="px-2 py-3"><dt className="text-encre-2 text-xs">{t("pos.sales.total")}</dt><dd className="text-base sm:text-xl font-bold"><Num>{fmt.money(data.totals.totalDa)}</Num></dd></div>
            </dl>
            {data.items.length === 0 ? (
              <p className="text-encre-2 text-sm">{t(data.scope === "me" ? "pos.sales.noneMine" : "pos.sales.none")}</p>
            ) : (
              <ul className="divide-trait divide-y text-sm">
                {data.items.map((s) => (
                  <li key={s.id} className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 py-2.5">
                    <span>
                      <span className="num font-semibold">{s.number}</span>
                      <span className="text-encre-2"> · <span className="num">{fmt.time(s.createdAt)}</span>{data.scope === "all" && s.seller ? ` · ${s.seller.name}` : ""}</span>
                      {s.status !== "LIVREE" && <span className="ms-2"><Badge tone="danger">{t(s.status === "RETOURNEE" ? "enum.orderStatus.RETOURNEE" : "enum.orderStatus.ANNULEE")}</Badge></span>}
                      <span className="text-encre-2 block text-xs">{s.items.map((i) => `${i.qty} × ${i.productNameSnapshot} ${i.variantLabelSnapshot}`).join(" · ")}</span>
                    </span>
                    <span className="grid justify-items-end gap-1">
                      <Num className="font-semibold">{fmt.money(s.totalDa)}</Num>
                      {s.discountDa > 0 && <span className="text-encre-2 text-xs">{t("order.sum.discount")} <Num>−{fmt.money(s.discountDa)}</Num></span>}
                      <span className="flex gap-3 text-xs">
                        <a href={`/admin/caisse/ticket/${s.id}`} target="_blank" rel="noopener" className="text-accent font-semibold">{t("pos.sales.ticket")}</a>
                        {canOpenOrders && <Link to={`/admin/commandes/${s.id}`} className="text-accent font-semibold">{t("pos.sales.detail")}</Link>}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}
