import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { singleKeysOn } from "~/components/admin/single-keys";
import { Link } from "react-router";
import { Trans } from "react-i18next";
import type { Route } from "./+types/pos";
import { pos, toApiError } from "~/services/admin";
import { isAlgerianMobile, parseWhole } from "@shared/rules.js";
import { useDebouncedCallback } from "~/lib/use-debounced-callback";
import { SEARCH_MAX } from "~/lib/use-live-search";
import { Badge, Button, Check, EmptyState, ErrorNote, Field, Input, LoadState, Num, PageHeader, Sheet, cx } from "~/components/admin/ui";
import { readCart, scanBurst, type CartLine } from "~/components/admin/pos-input";
import { PrintableReceipt, printReceipt } from "~/components/admin/receipt";
import { adminTitle, useAdminI18n } from "~/components/admin/i18n";
import type { PosItem, ReceiptData, SaleDiscount, SaleResult, SalesDay } from "~/types/admin";
import { useCan } from "./layout";
import { errorMessage, errorTextOf } from "~/components/admin/form-errors";
import { forgetKey, keyFor, safeStorage } from "~/lib/attempt-key";
import { Contain } from "~/app/failure";

export const meta: Route.MetaFunction = () => adminTitle("pos.title");

type Discount = { type: SaleDiscount["type"]; value: string };
const CART_KEY = "amir-pos:cart";
const AUTO_KEY = "amir-pos:auto-print";
/** One key per sale (audit E1, D-094): a sale sent again after a lost answer is recorded once. */
const SALE_KEY = "amir-pos:sale-key";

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

const isTyping = (el: Element | null) => !!el && (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el as HTMLElement).isContentEditable);

/**
 * Counter sale (D-011, D-017). Built for a keyboard-wedge scanner: the scanner "types" the code and
 * presses Enter. Typing anywhere on the page goes to the scan field, so a scan never gets lost; a scan
 * made while the discount or a customer field has the focus is recognised by its speed and sent there too.
 * In those fields, Enter and Escape go back to the scan field.
 * F2: scan field · F9 or Ctrl+Entrée: encaisser · Entrée after a sale: next customer.
 */
export default function Pos() {
  const can = useCan();
  const { t, fmt } = useAdminI18n();
  const scanRef = useRef<HTMLInputElement>(null);
  const [cart, setCart] = useState<CartLine[]>(() => (typeof window === "undefined" ? [] : readCart(load<unknown>(CART_KEY, []))));
  const [scan, setScan] = useState("");
  const [flash, setFlash] = useState<{ tone: "ok" | "error"; text: string; undo?: { cart: CartLine[]; disc: Discount } } | null>(null);
  const [results, setResults] = useState<PosItem[]>([]);
  const [active, setActive] = useState(-1); // highlighted result (arrow keys)
  const [customer, setCustomer] = useState<{ open: boolean; name: string; phone: string }>({ open: false, name: "", phone: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ sale: SaleResult; receipt: ReceiptData | null } | null>(null);
  const [autoPrint, setAutoPrint] = useState(() => (typeof window === "undefined" ? false : load<boolean>(AUTO_KEY, false)));
  const [a4, setA4] = useState(false);
  const [salesOpen, setSalesOpen] = useState(false);
  // Manual discount for this sale (D-058): an amount in DA or a percentage of the subtotal.
  const [disc, setDisc] = useState<Discount>({ type: "AMOUNT", value: "" });

  useEffect(() => save(CART_KEY, cart), [cart]);

  const subtotal = cart.reduce((s, l) => s + l.item.priceDa * l.qty, 0);
  // The server recomputes all of this from the catalogue (D-058); the till only previews it.
  const canDiscount = can("pos:discount");
  const discText = disc.value.trim();
  // « 1 500 », « 1500 DA », Arabic digits read as 1500; « 1.500 » stays an error (shared rule, D-092).
  const discParsed = parseWhole(discText);
  const discValue = discParsed.ok ? (discParsed.value ?? 0) : Number.NaN;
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
  const phoneInvalid = customer.phone.trim() !== "" && !isAlgerianMobile(customer.phone);
  // Said once the field is left or the sale attempted, not from the first digit typed (forms audit).
  const [phoneShown, setPhoneShown] = useState(false);

  const focusScan = () => scanRef.current?.focus();

  // Latest cart for decisions made outside a render (two quick scans must both count).
  const cartRef = useRef(cart);
  useEffect(() => {
    cartRef.current = cart;
  }, [cart]);

  // Suggestions while a name is typed. The number grows whenever the list on screen is no longer wanted
  // (more typing, Enter, an item added), so a late answer never opens over the next scan.
  const suggestNo = useRef(0);
  const suggest = async () => {
    const q = scan.trim();
    const no = ++suggestNo.current;
    const found = await pos.search(q).catch(() => null);
    if (!found || no !== suggestNo.current) return;
    setResults(found);
    setFlash({ tone: "ok", text: t("common.results", { count: found.length }) });
  };
  const typing = useDebouncedCallback(() => void suggest());
  const { cancel: cancelTyping } = typing;
  const hideResults = useCallback(() => {
    cancelTyping();
    suggestNo.current++;
    setResults([]);
    setActive(-1);
  }, [cancelTyping]);
  const onScanChange = (value: string) => {
    setScan(value);
    cancelTyping();
    suggestNo.current++;
    setActive(-1);
    const name = value.trim();
    // Digits only is a barcode: Enter looks it up. A scanner also presses Enter long before the delay ends.
    if (name.length >= 2 && /\D/.test(name)) typing.run();
    else if (results.length > 0) {
      setResults([]);
      setFlash(null); // it counted that list
    }
  };

  // The line a scan or Enter just added or raised: tinted for a moment (`pos-hit`), its count ticks when it grew.
  const [hit, setHit] = useState<{ id: string; n: number } | null>(null);
  const add = useCallback((item: PosItem) => {
    hideResults();
    const c = cartRef.current;
    const current = c.find((l) => l.item.variantId === item.variantId)?.qty ?? 0;
    if (current + 1 > item.available) {
      setFlash({ tone: "error", text: item.available === 0 ? t("pos.flash.out", { name: `${item.name} ${item.label}` }) : t("pos.flash.only", { count: item.available, name: `${item.name} ${item.label}` }) });
      return;
    }
    const next = current ? c.map((l) => (l.item.variantId === item.variantId ? { item, qty: l.qty + 1 } : l)) : [...c, { item, qty: 1 }];
    cartRef.current = next;
    setCart(next);
    setHit((h) => ({ id: item.variantId, n: (h?.n ?? 0) + 1 }));
    setFlash({ tone: "ok", text: t("pos.flash.added", { name: `${item.name} ${item.label}`, price: fmt.money(item.priceDa) }) });
  }, [t, fmt, hideResults]);

  /** Up and Down move through the results that are in stock; Enter adds the highlighted one, Escape closes. */
  const onScanKey = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if ((e.key !== "ArrowDown" && e.key !== "ArrowUp") || !results.length) return;
    e.preventDefault();
    const step = e.key === "ArrowDown" ? 1 : -1;
    let i = (active < 0 && step < 0 ? results.length : active) + step;
    while ((results[i]?.available ?? 1) <= 0) i += step;
    if (!results[i]) return;
    setActive(i);
    document.getElementById(`pos-result-${i}`)?.scrollIntoView({ block: "nearest" });
  };

  const submitScan = () => {
    const chosen = results[active];
    if (!chosen) return submitCode(scan.trim());
    setScan("");
    add(chosen);
  };
  const submitCode = async (code: string) => {
    setScan("");
    hideResults();
    if (!code) return;
    const no = suggestNo.current;
    try {
      add(await pos.lookup(code));
    } catch (err) {
      const e = toApiError(err);
      if (e.status !== 404) return setFlash({ tone: "error", text: errorTextOf(e) });
      // Not a code: treat it as a name search (items without a label).
      if (code.length >= 2 && /\D/.test(code)) {
        const found = await pos.search(code).catch(() => []);
        if (found.length === 1 && found[0]) return add(found[0]);
        if (found.length > 1) {
          if (no !== suggestNo.current) return; // already typing or scanning the next item
          setResults(found);
          return setFlash({ tone: "ok", text: t("pos.flash.many", { count: found.length, code }) });
        }
      }
      setFlash({ tone: "error", text: t("pos.flash.none", { code }) });
    } finally {
      focusScan();
    }
  };

  const clearCart = () => {
    setFlash({ tone: "ok", text: t("pos.cleared"), undo: { cart, disc } });
    setCart([]);
    setDisc({ type: "AMOUNT", value: "" });
    hideResults();
    focusScan();
  };

  const setQty = (variantId: string, qty: number) =>
    setCart((c) => c.flatMap((l) => (l.item.variantId !== variantId ? [l] : qty <= 0 ? [] : [{ ...l, qty: Math.min(qty, l.item.available) }])));

  const reset = () => {
    setCart([]);
    setCustomer({ open: false, name: "", phone: "" });
    setDisc({ type: "AMOUNT", value: "" });
    setDone(null);
    setError(null);
    setFlash(null);
    hideResults();
    setTimeout(focusScan, 0);
  };

  const checkout = async () => {
    if (!cart.length || busy || discError) return;
    if (phoneInvalid) {
      setPhoneShown(true);
      document.querySelector<HTMLElement>("[data-id=\"pos-phone\"]")?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const body = {
        items: cart.map((l) => ({ variantId: l.item.variantId, qty: l.qty })),
        ...(customer.name.trim() ? { customerName: customer.name.trim() } : {}),
        ...(customer.phone.trim() ? { phone: customer.phone.trim() } : {}),
        ...(discountDa > 0 ? { discount: { type: disc.type, value: discValue } } : {}),
      };
      // Kept in localStorage: a tab reloaded after a lost answer sends the same sale with the same key.
      const idempotencyKey = keyFor(safeStorage("local"), SALE_KEY, body);
      const send = () => pos.sell({ ...body, idempotencyKey });
      const sale = await send().catch(async (err: unknown) => {
        const f = toApiError(err);
        if (!f.retryable || f.code === "OFFLINE" || f.status === 429) throw err;
        await new Promise((r) => setTimeout(r, 1500));
        return send();
      });
      forgetKey(safeStorage("local"), SALE_KEY);
      setDisc({ type: "AMOUNT", value: "" });
      setCart([]);
      const receipt = await pos.receipt(sale.id).catch(() => null);
      setDone({ sale, receipt });
      if (autoPrint && receipt) printReceipt();
    } catch (err) {
      const e = toApiError(err);
      setError(errorTextOf(e));
    } finally {
      setBusy(false);
    }
  };

  // Keyboard: scans typed anywhere land in the scan field; shortcuts for the till.
  const checkoutRef = useRef(checkout);
  const resetRef = useRef(reset);
  const submitCodeRef = useRef(submitCode);
  const sideRef = useRef<HTMLElement>(null);
  const fieldsRef = useRef({ disc, customer });
  useEffect(() => {
    fieldsRef.current = { disc, customer };
    submitCodeRef.current = submitCode;
    checkoutRef.current = checkout;
    resetRef.current = reset;
  });
  useEffect(() => {
    const burst = scanBurst();
    let before = fieldsRef.current;
    const onKey = (e: KeyboardEvent) => {
      // A sheet is open (sales of the day, shortcuts): F9 must not sell behind it.
      if (document.querySelector("dialog[open]")) return;
      const inSide = isTyping(document.activeElement) && !!sideRef.current?.contains(document.activeElement);
      if (inSide && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const found = burst.feed(e.key, e.timeStamp);
        if (found === "start") before = fieldsRef.current;
        if (e.key === "Enter" || e.key === "Escape") {
          e.preventDefault();
          scanRef.current?.focus();
          if (found && found !== "start") {
            // The scanner typed into the field: put back what it held, then look the code up.
            setDisc(before.disc);
            setCustomer(before.customer);
            void submitCodeRef.current(found.code);
          }
          return;
        }
      }
      if (e.key === "F2") {
        e.preventDefault();
        scanRef.current?.focus();
      } else if (e.key === "F9" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) {
        e.preventDefault();
        void checkoutRef.current();
      } else if (e.key === "Escape") {
        hideResults();
      } else if (!isTyping(document.activeElement) && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (document.querySelector("[data-pos-done]")) {
          if ((e.key === "p" || e.key === "P") && singleKeysOn()) {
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
  }, [hideResults]);

  return (
    <div>
      <PageHeader
        title={t("pos.title")}
        description={<span>{t("pos.intro")} <span className="pointer-coarse:hidden"><kbd className="kbd">F2</kbd> {t("pos.keyScan")} · <kbd className="kbd">F9</kbd> {t("pos.keyCheckout")}</span></span>}
        actions={<Button className="h-11" onClick={() => setSalesOpen(true)}>{t("pos.today")}</Button>}
      />

      {done ? (
        <section data-pos-done className="border-trait bg-nacre mx-auto grid max-w-xl justify-items-center gap-5 rounded-xs border px-6 py-10 text-center">
          <div>
            <p className="text-encre-2 text-sm">{t("pos.done.sale")} <span className="num font-semibold">{done.sale.number}</span></p>
            <p className="mt-2 font-sans text-[3.25rem] leading-none font-bold tracking-tight"><Num>{fmt.money(done.sale.totalDa)}</Num></p>
            {done.sale.discountDa > 0 && <p className="text-encre-2 mt-2 text-sm">{t("order.sum.discount")} <Num>−{fmt.money(done.sale.discountDa)}</Num></p>}
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="primary" size="md" className="h-12 px-6 text-base" onClick={reset} autoFocus>{t("pos.done.next")}</Button>
            <Button className="h-12 px-6 text-base" disabled={!done.receipt} onClick={printReceipt}>{t("pos.done.print")}</Button>
          </div>
          <div className="text-encre-2 flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs">
            <Check className="min-h-11" label={t("pos.done.autoPrint")} checked={autoPrint} onChange={(e) => { setAutoPrint(e.target.checked); save(AUTO_KEY, e.target.checked); }} />
            <Check className="min-h-11" label={t("pos.done.a4")} checked={a4} onChange={(e) => setA4(e.target.checked)} />
          </div>
          <p className="text-encre-2 text-xs pointer-coarse:hidden"><kbd className="kbd">{t("pos.done.enterKey")}</kbd> {t("pos.done.enterHint")} · <kbd className="kbd">P</kbd> {t("pos.done.printHint")}</p>
          <PrintableReceipt data={done.receipt} a4={a4} />
        </section>
      ) : (
        <div className={cx("grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_360px]", cart.length > 0 && "max-lg:pb-24")}>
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
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={results.length > 0}
                aria-controls="pos-results"
                aria-activedescendant={active >= 0 ? `pos-result-${active}` : undefined}
                onKeyDown={onScanKey}
                value={scan}
                onChange={(e) => onScanChange(e.target.value)}
                maxLength={SEARCH_MAX}
                autoFocus
                autoComplete="off"
                spellCheck={false}
                enterKeyHint="search"
                placeholder={t("pos.scanPlaceholder")}
                className="border-encre bg-nacre text-encre placeholder:text-encre-2 num focus:border-accent h-14 w-full rounded-xs border-2 px-4 text-lg focus:shadow-[0_0_0_2px_var(--color-accent-fond)] focus:outline-none focus-visible:outline-none"
              />
              {results.length > 0 && (
                <ul id="pos-results" role="listbox" aria-label={t("pos.found")} className="border-trait bg-nacre absolute inset-x-0 top-full z-10 mt-1 max-h-80 overflow-y-auto rounded-xs border shadow-[0_8px_24px_color-mix(in_oklab,var(--color-prune)_12%,transparent)]">
                  {results.map((r, i) => (
                    <li
                      key={r.variantId}
                      id={`pos-result-${i}`}
                      role="option"
                      aria-selected={i === active}
                      aria-disabled={r.available <= 0 || undefined}
                      onMouseDown={(e) => e.preventDefault()} // the scan field keeps the focus
                      onClick={() => {
                        if (r.available <= 0) return;
                        setScan("");
                        add(r);
                        focusScan();
                      }}
                      className={cx(
                        "flex min-h-12 items-center justify-between gap-3 px-4 py-2.5 text-sm",
                        r.available > 0 ? "hover:bg-accent-fond cursor-pointer" : "text-encre-2 cursor-not-allowed",
                        i === active && "bg-accent-fond",
                      )}
                    >
                      <span>
                        <span className="font-semibold">{r.name}</span> <span className="num text-encre-2">{r.label}</span>{r.decant && <span className="text-encre-2"> {t("decant.tag")}</span>}
                      </span>
                      <span className="num text-encre-2 whitespace-nowrap">{r.available > 0 ? (
                          <>
                            <Num>{fmt.money(r.priceDa)}</Num> ·{" "}
                            {/* D-084: a décant shows the free ml of its opened bottle (« 64 ml dispo »). */}
                            {r.freeMl !== null ? <Trans t={t} i18nKey="decant.free" values={{ ml: fmt.size(r.freeMl, "ML") }} components={[<Num key="n">{""}</Num>]} /> : t("order.items.inStock", { count: r.available })}
                          </>
                        ) : t("order.items.out")}</span>
                    </li>
                  ))}
                </ul>
              )}
            </form>
            <div className="flex min-h-5 items-center gap-3 text-sm">
              <p role="status" aria-live="polite" className={flash?.tone === "error" ? "text-alerte font-semibold" : "text-encre-2"}>{flash?.text}</p>
              {flash?.undo && cart.length === 0 && (
                <Button
                  className="h-11"
                  onClick={() => {
                    if (flash.undo) {
                      setCart(flash.undo.cart);
                      setDisc(flash.undo.disc);
                    }
                    setFlash(null);
                    focusScan();
                  }}
                >
                  {t("pos.undoClear")}
                </Button>
              )}
            </div>

            <div className="border-trait bg-nacre rounded-xs border">
              {cart.length === 0 ? (
                <EmptyState title={t("pos.empty")} body={t("pos.emptyBody")} />
              ) : (
                <Contain
                  name="pos-cart"
                  fallback={
                    <div role="alert" className="grid justify-items-start gap-3 p-4 text-sm">
                      <p>{t("pos.cartBroken")}</p>
                      <Button variant="secondary" onClick={() => { setCart([]); window.location.reload(); }}>{t("pos.cartReset")}</Button>
                    </div>
                  }
                >
                <ul className="divide-trait @container divide-y">
                  {cart.map((l) => (
                    // Laid out by the cart's own width, not the window's: beside the menu and the total (1024 × 768 counter
                    // tablet) the cart is narrow, so the name gets its own row and the stepper and line total go under it.
                    <li key={l.item.variantId} className="relative isolate grid grid-cols-[2.75rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 px-4 py-3 @xl:grid-cols-[2.75rem_minmax(0,1fr)_auto_6.5rem]">
                      {hit?.id === l.item.variantId && <span key={hit.n} aria-hidden className="pos-hit" />}
                      <span className="bg-poudre size-11 overflow-hidden rounded-xs">
                        {l.item.image && <img src={l.item.image} alt="" width={44} height={44} className="size-full object-cover" />}
                      </span>
                      <span className="min-w-0">
                        <span className="line-clamp-2 font-semibold break-words">{l.item.name}</span>
                        <span className="num text-encre-2 text-xs">
                          {l.item.label}{l.item.decant && ` ${t("decant.tag")}`} · <Num>{fmt.money(l.item.priceDa)}</Num>
                          {!l.item.online && <span className="ms-1"><Badge>{t("pos.offline")}</Badge></span>}
                        </span>
                      </span>
                      <div className="col-span-2 flex items-center justify-between gap-3 @xl:contents">
                        <span className="flex items-center gap-1">
                          <Button variant="secondary" className="h-11 w-11 px-0 text-lg" aria-label={t("pos.minus", { name: l.item.name })} onClick={() => setQty(l.item.variantId, l.qty - 1)}>−</Button>
                          <span key={hit?.id === l.item.variantId ? hit.n : 0} className={cx("num w-8 text-center text-base font-bold", hit?.id === l.item.variantId && l.qty > 1 && "pos-tick")} aria-label={t("pos.qty")}>{l.qty}</span>
                          <Button variant="secondary" className="h-11 w-11 px-0 text-lg" aria-label={t("pos.plus", { name: l.item.name })} disabled={l.qty >= l.item.available} onClick={() => setQty(l.item.variantId, l.qty + 1)}>+</Button>
                        </span>
                        <span className="text-end font-semibold whitespace-nowrap"><Num>{fmt.money(l.item.priceDa * l.qty)}</Num></span>
                      </div>
                    </li>
                  ))}
                </ul>
                </Contain>
              )}
            </div>
            {cart.length > 0 && (
              <div>
                <Button variant="ghost" className="h-11" onClick={clearCart}>{t("pos.clear")}</Button>
              </div>
            )}
          </section>

          <aside ref={sideRef} className="border-trait bg-nacre grid gap-4 rounded-xs border p-5 lg:sticky lg:top-6">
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
                            inputMode="numeric"
                            dir="ltr"
                            className="num h-11 flex-1 text-end"
                            placeholder="0"
                            value={disc.value}
                            onChange={(e) => setDisc({ ...disc, value: e.target.value })}
                          />
                          <div role="group" aria-label={t("pos.discount.unit")} className="flex shrink-0">
                            {(["AMOUNT", "PERCENT"] as const).map((u) => (
                              <button
                                key={u}
                                type="button"
                                aria-pressed={disc.type === u}
                                onClick={() => setDisc({ ...disc, type: u })}
                                className={cx(
                                  "num min-h-11 min-w-12 border px-3 text-sm font-semibold transition-colors duration-160 ease-expo first:rounded-s-xs last:rounded-e-xs",
                                  disc.type === u ? "border-accent bg-accent text-on-accent" : "border-trait-fort bg-nacre text-encre-2 hover:bg-poudre hover:text-encre",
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
              <div className={cx("border-trait flex items-baseline justify-between gap-3 border-t pt-3", cart.length > 0 && "max-lg:hidden")}>
                <dt className="text-sm font-semibold">{t("pos.total")}</dt>
                <dd className="font-sans text-[2.25rem] leading-none font-bold tracking-tight"><Num>{fmt.money(total)}</Num></dd>
              </div>
            </dl>

            {customer.open ? (
              <div className="grid gap-3">
                <Field label={t("pos.customerName")}>{(id) => <Input id={id} className="h-11" value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} />}</Field>
                <Field label={t("pos.phone")} hint={t("pos.phoneHint")} error={phoneInvalid && phoneShown ? t("errors.PHONE_INVALID") : undefined}>
                  {(id, d) => <Input id={id} data-id="pos-phone" aria-describedby={d} type="tel" inputMode="tel" dir="ltr" className="h-11" value={customer.phone} onBlur={() => setPhoneShown(true)} onChange={(e) => { setCustomer({ ...customer, phone: e.target.value }); if (isAlgerianMobile(e.target.value)) setPhoneShown(false); }} />}
                </Field>
              </div>
            ) : (
              <button type="button" className="text-accent min-h-11 justify-self-start text-sm font-semibold underline-offset-4 hover:underline" onClick={() => setCustomer({ ...customer, open: true })}>
                {t("pos.addCustomer")}
              </button>
            )}

            {/* Below 1024 px the cart pushes this column down: total and « Encaisser » stay in a bar at the bottom,
                except on a short screen (keyboard open, phone landscape), where the bar would cover the field being typed in. */}
            <div className={cx("grid gap-3", cart.length > 0 && "max-lg:bg-nacre max-lg:border-trait max-lg:tall:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-20 max-lg:border-t max-lg:px-4 max-lg:pt-3 max-lg:pb-[max(0.75rem,env(safe-area-inset-bottom))]")}>
              {error && <ErrorNote>{error}</ErrorNote>}
              <div className="flex items-center gap-4">
                {cart.length > 0 && <p className="text-[1.75rem] leading-none font-bold tracking-tight whitespace-nowrap lg:hidden"><span className="sr-only">{t("pos.total")} </span><Num>{fmt.money(total)}</Num></p>}
                <Button variant="primary" className="h-14 flex-1 text-lg" busy={busy} disabled={!cart.length || !!discError} onClick={checkout}>
                  {t("pos.checkout")} {cart.length > 0 && <Num className="max-lg:hidden">{fmt.money(total)}</Num>}
                </Button>
              </div>
            </div>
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
  const [attempt, setAttempt] = useState(0);
  const key = `${scope}${attempt}`;
  useEffect(() => {
    let live = true;
    pos
      .sales({ seller: scope })
      .then((data) => live && setState({ data, error: null, key }))
      .catch((err: unknown) => live && setState({ data: null, error: errorMessage(err), key }));
    return () => {
      live = false;
    };
  }, [scope, key]);
  const loaded = state.key === key;
  const data = loaded ? state.data : null;

  return (
    <Sheet open onClose={onClose} title={t("pos.today")}>
      <div className="grid gap-4">
        {canSeeAll && (
          <div className="flex gap-2" role="group" aria-label={t("pos.sales.seller")}>
            <Button className="h-11" variant={scope === "all" ? "primary" : "secondary"} aria-pressed={scope === "all"} onClick={() => setScope("all")}>{t("pos.sales.all")}</Button>
            <Button className="h-11" variant={scope === "me" ? "primary" : "secondary"} aria-pressed={scope === "me"} onClick={() => setScope("me")}>{t("pos.sales.mine")}</Button>
          </div>
        )}
        {!data && <LoadState loading={!loaded} error={state.error} onRetry={() => setAttempt((n) => n + 1)} />}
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
                      <span className="flex gap-1">
                        <a href={`/admin/caisse/ticket/${s.id}`} target="_blank" rel="noopener" className="text-accent inline-flex min-h-11 items-center px-2 font-semibold">{t("pos.sales.ticket")}</a>
                        {canOpenOrders && <Link to={`/admin/commandes/${s.id}`} className="text-accent inline-flex min-h-11 items-center px-2 font-semibold">{t("pos.sales.detail")}</Link>}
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
