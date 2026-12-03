import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import type { Route } from "./+types/pos";
import { pos, toApiError } from "~/services/admin";
import { formatDA } from "~/lib/format";
import { isAlgerianMobile } from "~/lib/phone";
import { Badge, Button, Check, ErrorNote, Field, Input, PageHeader, Sheet, cx } from "~/components/admin/ui";
import { PrintableReceipt, printReceipt } from "~/components/admin/receipt";
import { formatShort } from "~/components/admin/labels";
import type { PosItem, ReceiptData, SaleResult, SalesDay } from "~/types/admin";
import { useCan } from "./layout";

export const meta: Route.MetaFunction = () => [{ title: "Vente boutique — Amir Parfume" }];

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

  useEffect(() => save(CART_KEY, cart), [cart]);

  const total = cart.reduce((s, l) => s + l.item.priceDa * l.qty, 0);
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
      setFlash({ tone: "error", text: item.available === 0 ? `Rupture : ${item.name} ${item.label} (0 disponible).` : `Plus que ${item.available} ${item.name} ${item.label} disponible(s).` });
      return;
    }
    const next = current ? c.map((l) => (l.item.variantId === item.variantId ? { item, qty: l.qty + 1 } : l)) : [...c, { item, qty: 1 }];
    cartRef.current = next;
    setCart(next);
    setFlash({ tone: "ok", text: `Ajouté : ${item.name} ${item.label} · ${formatDA(item.priceDa)}` });
  }, []);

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
          return setFlash({ tone: "ok", text: `${found.length} articles pour « ${code} » : choisissez.` });
        }
      }
      setFlash({ tone: "error", text: `Aucun article pour « ${code} ». Vérifiez le code ou cherchez par nom.` });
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
    setDone(null);
    setError(null);
    setFlash(null);
    setResults([]);
    setTimeout(focusScan, 0);
  };

  const checkout = async () => {
    if (!cart.length || busy || short || phoneInvalid) return;
    setBusy(true);
    setError(null);
    try {
      const sale = await pos.sell({
        items: cart.map((l) => ({ variantId: l.item.variantId, qty: l.qty })),
        ...(receivedDa !== null ? { amountReceivedDa: receivedDa } : {}),
        ...(customer.name.trim() ? { customerName: customer.name.trim() } : {}),
        ...(customer.phone.trim() ? { phone: customer.phone.trim() } : {}),
      });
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
        title="Vente boutique"
        description={<span>Scannez un code-barres ou tapez un nom. <kbd className="kbd">F2</kbd> scanner · <kbd className="kbd">F9</kbd> encaisser</span>}
        actions={<Button onClick={() => setSalesOpen(true)}>Ventes du jour</Button>}
      />

      {done ? (
        <section data-pos-done className="border-trait bg-nacre mx-auto grid max-w-xl justify-items-center gap-5 rounded-xs border px-6 py-10 text-center">
          <p className="text-encre-2 text-sm">
            Vente <span className="num font-semibold">{done.sale.number}</span> enregistrée · <span className="num">{formatDA(done.sale.totalDa)}</span>
          </p>
          <div>
            <p className="text-encre-2 text-sm">Monnaie à rendre</p>
            <p className="num font-sans text-[3.25rem] leading-none font-bold tracking-tight">{formatDA(done.sale.changeDa)}</p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="primary" size="md" className="h-12 px-6 text-base" onClick={reset} autoFocus>Nouvelle vente</Button>
            <Button className="h-12 px-6 text-base" disabled={!done.receipt} onClick={printReceipt}>Imprimer le ticket</Button>
          </div>
          <div className="text-encre-2 flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs">
            <Check label="Imprimer automatiquement après chaque vente" checked={autoPrint} onChange={(e) => { setAutoPrint(e.target.checked); save(AUTO_KEY, e.target.checked); }} />
            <Check label="Format A4 (sans imprimante ticket)" checked={a4} onChange={(e) => setA4(e.target.checked)} />
          </div>
          <p className="text-encre-2 text-xs"><kbd className="kbd">Entrée</kbd> nouvelle vente · <kbd className="kbd">P</kbd> imprimer</p>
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
              <label htmlFor="pos-scan" className="sr-only">Code-barres, SKU ou nom de l’article</label>
              <input
                id="pos-scan"
                ref={scanRef}
                value={scan}
                onChange={(e) => setScan(e.target.value)}
                autoFocus
                autoComplete="off"
                spellCheck={false}
                enterKeyHint="search"
                placeholder="Scanner ou taper un code, un nom…"
                className="border-encre bg-nacre text-encre placeholder:text-encre-2 num focus:border-accent h-14 w-full rounded-xs border-2 px-4 text-lg focus:shadow-[0_0_0_2px_var(--color-accent-fond)] focus:outline-none focus-visible:outline-none"
              />
              {results.length > 0 && (
                <ul role="listbox" aria-label="Articles trouvés" className="border-trait bg-nacre absolute inset-x-0 top-full z-10 mt-1 max-h-80 overflow-y-auto rounded-xs border shadow-[0_8px_24px_color-mix(in_oklab,var(--color-prune)_12%,transparent)]">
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
                        <span className="num text-encre-2 whitespace-nowrap">{r.available > 0 ? `${formatDA(r.priceDa)} · ${r.available} dispo` : "Rupture"}</span>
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
                  <p className="font-semibold">Panier vide</p>
                  <p className="text-encre-2 mt-1 text-sm">Scannez le premier article : il apparaît ici avec son prix.</p>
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
                          {l.item.label} · {formatDA(l.item.priceDa)}
                          {!l.item.online && <span className="ms-1"><Badge>Hors ligne</Badge></span>}
                        </span>
                      </span>
                      <span className="flex items-center gap-1">
                        <Button variant="secondary" className="w-10 px-0 text-lg" aria-label={`Retirer un ${l.item.name}`} onClick={() => setQty(l.item.variantId, l.qty - 1)}>−</Button>
                        <span className="num w-8 text-center text-base font-bold" aria-label="Quantité">{l.qty}</span>
                        <Button variant="secondary" className="w-10 px-0 text-lg" aria-label={`Ajouter un ${l.item.name}`} disabled={l.qty >= l.item.available} onClick={() => setQty(l.item.variantId, l.qty + 1)}>+</Button>
                      </span>
                      <span className="num col-span-3 text-end font-semibold sm:col-span-1">{formatDA(l.item.priceDa * l.qty)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {cart.length > 0 && (
              <div>
                <Button variant="ghost" size="sm" onClick={() => { setCart([]); focusScan(); }}>Vider le panier</Button>
              </div>
            )}
          </section>

          <aside className="border-trait bg-nacre grid gap-4 rounded-xs border p-5 lg:sticky lg:top-6">
            <div className="flex items-baseline justify-between">
              <span className="text-encre-2 text-sm"><span className="num">{units}</span> article(s)</span>
              <span className="num font-sans text-[2.25rem] leading-none font-bold tracking-tight">{formatDA(total)}</span>
            </div>

            <Field label="Espèces reçues (DA)" hint={received === "" ? "Laissez vide si le client donne le montant exact." : undefined} error={short ? `Il manque ${formatDA(total - (receivedDa ?? 0))}.` : undefined}>
              {(id, d) => (
                <Input id={id} aria-describedby={d} aria-invalid={short || undefined} type="number" inputMode="numeric" min={0} className="num h-12 text-lg" value={received} onChange={(e) => setReceived(e.target.value)} />
              )}
            </Field>
            {suggestions.length > 0 && (
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => setReceived(String(total))}>Exact</Button>
                {suggestions.map((v) => (
                  <Button key={v} className="num" onClick={() => setReceived(String(v))}>{formatDA(v)}</Button>
                ))}
              </div>
            )}
            <div className="border-trait flex items-baseline justify-between border-t pt-3">
              <span className="text-sm font-semibold">Rendu</span>
              <span className="num text-2xl font-bold">{formatDA(change)}</span>
            </div>

            {customer.open ? (
              <div className="grid gap-3">
                <Field label="Nom du client">{(id) => <Input id={id} value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} />}</Field>
                <Field label="Téléphone" hint="Utile pour un échange ou un retour." error={phoneInvalid ? "Mobile algérien : 05, 06 ou 07 + 8 chiffres." : undefined}>
                  {(id, d) => <Input id={id} aria-describedby={d} aria-invalid={phoneInvalid || undefined} inputMode="tel" dir="ltr" value={customer.phone} onChange={(e) => setCustomer({ ...customer, phone: e.target.value })} />}
                </Field>
              </div>
            ) : (
              <button type="button" className="text-accent min-h-10 justify-self-start text-sm font-semibold underline-offset-4 hover:underline" onClick={() => setCustomer({ ...customer, open: true })}>
                Ajouter un client (facultatif)
              </button>
            )}

            {error && <ErrorNote>{error}</ErrorNote>}
            <Button variant="primary" className="h-14 text-lg" busy={busy} disabled={!cart.length || short || phoneInvalid} onClick={checkout}>
              Encaisser {cart.length > 0 && <span className="num">{formatDA(total)}</span>}
            </Button>
          </aside>
        </div>
      )}

      {salesOpen && <SalesSheet canSeeAll={can("dashboard:read")} canOpenOrders={can("orders:write")} onClose={() => { setSalesOpen(false); setTimeout(focusScan, 0); }} />}
    </div>
  );
}

function SalesSheet({ canSeeAll, canOpenOrders, onClose }: { canSeeAll: boolean; canOpenOrders: boolean; onClose: () => void }) {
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
    <Sheet open onClose={onClose} title="Ventes du jour">
      <div className="grid gap-4">
        {canSeeAll && (
          <div className="flex gap-2" role="group" aria-label="Vendeur">
            <Button size="sm" variant={scope === "all" ? "primary" : "secondary"} aria-pressed={scope === "all"} onClick={() => setScope("all")}>Toute la boutique</Button>
            <Button size="sm" variant={scope === "me" ? "primary" : "secondary"} aria-pressed={scope === "me"} onClick={() => setScope("me")}>Mes ventes</Button>
          </div>
        )}
        {state.error && <ErrorNote>{state.error}</ErrorNote>}
        {!data && !state.error && <p className="text-encre-2 text-sm">Chargement…</p>}
        {data && (
          <>
            <dl className="border-trait grid grid-cols-3 divide-x divide-trait rounded-xs border text-center">
              <div className="p-3"><dt className="text-encre-2 text-xs">Ventes</dt><dd className="num text-base sm:text-xl font-bold">{data.totals.count}</dd></div>
              <div className="p-3"><dt className="text-encre-2 text-xs">Articles</dt><dd className="num text-base sm:text-xl font-bold">{data.totals.units}</dd></div>
              <div className="px-2 py-3"><dt className="text-encre-2 text-xs">Encaissé</dt><dd className="num text-base sm:text-xl font-bold">{formatDA(data.totals.totalDa)}</dd></div>
            </dl>
            {data.items.length === 0 ? (
              <p className="text-encre-2 text-sm">Aucune vente aujourd’hui{data.scope === "me" ? " à votre nom" : ""}.</p>
            ) : (
              <ul className="divide-trait divide-y text-sm">
                {data.items.map((s) => (
                  <li key={s.id} className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 py-2.5">
                    <span>
                      <span className="num font-semibold">{s.number}</span>
                      <span className="text-encre-2"> · <span className="num">{formatShort(s.createdAt).slice(-5)}</span>{data.scope === "all" && s.seller ? ` · ${s.seller.name}` : ""}</span>
                      {s.status !== "LIVREE" && <span className="ms-2"><Badge tone="danger">{s.status === "RETOURNEE" ? "Retournée" : "Annulée"}</Badge></span>}
                      <span className="text-encre-2 block text-xs">{s.items.map((i) => `${i.qty} × ${i.productNameSnapshot} ${i.variantLabelSnapshot}`).join(" · ")}</span>
                    </span>
                    <span className="grid justify-items-end gap-1">
                      <span className="num font-semibold">{formatDA(s.totalDa)}</span>
                      <span className="flex gap-3 text-xs">
                        <a href={`/admin/caisse/ticket/${s.id}`} target="_blank" rel="noopener" className="text-accent font-semibold">Ticket</a>
                        {canOpenOrders && <Link to={`/admin/commandes/${s.id}`} className="text-accent font-semibold">Détail</Link>}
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
