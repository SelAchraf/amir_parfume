import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import type { Route } from "./+types/checkout";
import { apiMessage, store } from "~/services/store";
import { localeFromPath } from "~/lib/i18n";
import { translator } from "~/lib/i18n/translate";
import { pageTitle } from "~/lib/seo";
import { normalizeAlgerianMobile } from "~/lib/phone";
import { useLocale } from "~/lib/use-locale";
import { useCart } from "~/features/cart/cart";
import { useLineLabel } from "~/features/cart/line-label";
import { useQuote } from "~/features/cart/use-quote";
import { Icon } from "~/components/store/icons";
import { Picture } from "~/components/ui/picture";
import { RequiredMark } from "~/components/ui/required-mark";
import { EmptyState } from "~/components/store/empty-state";
import { ShopContact } from "~/components/store/shop-contact";
import { Select } from "~/components/store/select";
import { LineSkeleton } from "~/components/ui/skeleton";
import type { Commune } from "~/types/store";
import { LAST_ORDER_KEY } from "~/features/cart/last-order";
import { storage } from "~/features/storage";
import { WILAYA_KEY } from "~/lib/wilaya-memory";

export async function loader() {
  return { wilayas: (await store.delivery()).items };
}

export function meta({ location, matches }: Route.MetaArgs) {
  const locale = localeFromPath(location.pathname);
  return [{ title: pageTitle(translator(matches)("checkout.title"), locale) }, { name: "robots", content: "noindex,nofollow" }];
}

type Errors = Partial<Record<"name" | "phone" | "wilaya" | "commune" | "address" | "form", string>>;

export default function Checkout({ loaderData }: Route.ComponentProps) {
  const { wilayas } = loaderData;
  const { t, locale, pick, path, price } = useLocale();
  const cart = useCart();
  const label = useLineLabel();
  const navigate = useNavigate();
  const openedAt = useRef(0);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [wilayaCode, setWilayaCode] = useState<number | "">("");
  const [communes, setCommunes] = useState<Commune[]>([]);
  const [communeId, setCommuneId] = useState<number | "">("");
  const [mode, setMode] = useState<"HOME" | "DESK">("HOME");
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");
  const [noteOpen, setNoteOpen] = useState(false);
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  /** The send failed for a reason the shopper cannot fix in the form: the shop's call and WhatsApp go with the message. */
  const [reach, setReach] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => { openedAt.current = Date.now(); }, []);
  // The wilaya already given (product page estimate, an earlier order on this device): one decision less.
  useEffect(() => {
    const saved = storage.get<number | null>(WILAYA_KEY, null);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved && wilayas.some((w) => w.code === saved)) setWilayaCode((c) => c || saved);
  }, [wilayas]);
  useEffect(() => {
    if (!wilayaCode) return;
    let live = true;
    store.communes(wilayaCode).then((r) => live && setCommunes(r.items)).catch(() => live && setCommunes([]));
    return () => { live = false; };
  }, [wilayaCode]);

  const wilaya = wilayas.find((w) => w.code === wilayaCode);
  // Pick the mode that is actually offered when the wilaya changes.
  useEffect(() => {
    if (!wilaya) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (mode === "HOME" && !wilaya.homeEnabled && wilaya.deskEnabled) setMode("DESK");
    else if (mode === "DESK" && !wilaya.deskEnabled && wilaya.homeEnabled) setMode("HOME");
  }, [wilaya, mode]);

  const { quote } = useQuote(cart.lines, { wilayaCode: wilayaCode || undefined, deliveryMode: wilayaCode ? mode : undefined });
  const blocked = quote?.lines.some((l) => l.unavailable || !l.enough);

  const subtotal = quote?.subtotalDa ?? cart.lines.reduce((s, l) => s + l.display.priceDa * l.qty, 0);
  // The quote decides; the wilaya's own fee fills in until it arrives.
  const offered = wilaya && (mode === "HOME" ? wilaya.homeEnabled : wilaya.deskEnabled);
  const fee = !offered ? null : quote?.delivery?.available ? quote.deliveryFeeDa : mode === "HOME" ? wilaya.homeFeeDa : wilaya.deskFeeDa;
  const total = fee != null && quote?.delivery?.available ? quote.totalDa : subtotal + (fee ?? 0);

  const validate = (): Errors => {
    const e: Errors = {};
    if (name.trim().length < 2) e.name = t("checkout.errName");
    if (!normalizeAlgerianMobile(phone)) e.phone = t("checkout.errPhone");
    if (!wilayaCode) e.wilaya = t("checkout.errWilaya");
    if (!communeId) e.commune = t("checkout.errCommune");
    if (mode === "HOME" && address.trim().length < 5) e.address = t("checkout.errAddress");
    return e;
  };

  const focusFirst = (e: Errors) => document.getElementById(`f-${Object.keys(e)[0]}`)?.focus();
  /** A field being corrected drops its message, and the last send error with it. */
  const fix = (k: keyof Errors) => setErrors((e) => (e[k] || e.form ? { ...e, [k]: undefined, form: undefined } : e));

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return focusFirst(e);
    if (blocked) return setErrors({ form: t("checkout.errUnavailable") });
    setBusy(true);
    try {
      const order = await store.order({
        items: cart.lines.map((l) => ({ variantId: l.variantId, qty: l.qty })),
        name: name.trim(), phone, wilayaCode, communeId, deliveryMode: mode,
        address: mode === "HOME" ? address.trim() : "", note: note.trim(), website,
        elapsedMs: Date.now() - openedAt.current, locale,
      });
      try {
        sessionStorage.setItem(LAST_ORDER_KEY, JSON.stringify({ number: order.number, phone, name: name.trim(), address: mode === "HOME" ? address.trim() : "" }));
      } catch {
        // sessionStorage unavailable: the confirmation page falls back to the number only
      }
      cart.clear();
      navigate(path(`/commande/confirmee/${order.number}`), { replace: true });
    } catch (err) {
      const { status, details } = apiMessage(err);
      const fieldErrs: Errors = {};
      for (const d of details ?? []) {
        if (d.path.endsWith("phone")) fieldErrs.phone = t("checkout.errPhone");
        if (d.path.endsWith("name")) fieldErrs.name = t("checkout.errName");
        if (d.path.endsWith("address")) fieldErrs.address = t("checkout.errAddress");
      }
      const form =
        status === 0 ? t("checkout.errNetwork")
        : status === 409 ? t("checkout.errStock")
        : status === 429 ? t("checkout.errTooMany")
        : status === 422 ? t("checkout.errRefused")
        : Object.keys(fieldErrs).length ? undefined : t("checkout.errGeneric");
      setErrors({ ...fieldErrs, form });
      setReach(status === 0 || status === 422 || status === 429 || form === t("checkout.errGeneric"));
      if (!form) focusFirst(fieldErrs);
    } finally {
      setBusy(false);
    }
  };

  if (cart.ready && cart.lines.length === 0) {
    return (
      <div className="mx-auto min-h-[calc(100svh-6.5rem)] max-w-330 px-4 pt-8 pb-16 sm:px-8 lg:pt-12">
        <h1 className="page-title">{t("checkout.title")}</h1>
        <EmptyState text={t("checkout.emptyCart")} />
      </div>
    );
  }

  const field = "field aria-invalid:border-danger h-12 w-full px-3 outline-none";
  const labelClass = "text-small font-semibold";
  const err = (k: keyof Errors) => errors[k] && <p id={`e-${k}`} className="text-danger text-small">{errors[k]}</p>;
  const desc = (k: keyof Errors) => (errors[k] ? `e-${k}` : undefined);

  return (
    <div className="mx-auto min-h-[calc(100svh-6.5rem)] max-w-330 px-4 pt-8 pb-16 sm:px-8 lg:pt-12">
      <h1 className="page-title">{t("checkout.title")}</h1>
      <p className="text-brume mt-3 flex items-center gap-2"><Icon name="cash" className="text-accent size-5 shrink-0" /> {t("checkout.lede")}</p>
      {/* Phones: the amount before the form, not only after it. Invisible, not absent, until the saved cart is read. */}
      <Link to="#recap" onClick={() => document.getElementById("recap")?.focus({ preventScroll: true })} className={`border-ligne mt-6 flex min-h-12 items-center justify-between gap-3 border-y text-sm lg:hidden ${cart.ready ? "" : "invisible"}`}>
        <span className="text-link underline">{t("checkout.items", { count: cart.count })}</span>
        <span>{t(fee != null ? "cart.total" : "cart.subtotal")} <span className="num ms-1 text-base font-semibold">{price(total)}</span></span>
      </Link>

      <form onSubmit={submit} noValidate className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-12 lg:mt-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="grid content-start gap-10">
          <fieldset className="grid gap-4">
            <legend className="font-display opsz-24 mb-4 text-2xl">{t("checkout.you")}</legend>
            <div className="grid gap-1.5">
              <label htmlFor="f-name" className={labelClass}>{t("checkout.name")}<RequiredMark /></label>
              <input id="f-name" autoComplete="name" enterKeyHint="next" value={name} onChange={(e) => { setName(e.target.value); fix("name"); }} aria-required aria-invalid={Boolean(errors.name)} aria-describedby={desc("name")} className={field} />
              {err("name")}
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="f-phone" className={labelClass}>{t("checkout.phone")}<RequiredMark /></label>
              <input id="f-phone" type="tel" inputMode="tel" autoComplete="tel-national" enterKeyHint="next" dir="ltr" placeholder="0661 23 45 67" value={phone} onChange={(e) => { setPhone(e.target.value); fix("phone"); }} aria-required aria-invalid={Boolean(errors.phone)} aria-describedby={errors.phone ? "e-phone" : "h-phone"} className={`${field} num text-start rtl:text-end`} />
              {errors.phone ? err("phone") : <p id="h-phone" className="text-brume text-small">{t("checkout.phoneHint")}</p>}
            </div>
          </fieldset>

          <fieldset className="grid gap-4">
            <legend className="font-display opsz-24 mb-4 text-2xl">{t("checkout.where")}</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid content-start gap-1.5">
                <label htmlFor="f-wilaya" className={labelClass}>{t("checkout.wilaya")}<RequiredMark /></label>
                <Select id="f-wilaya" value={wilayaCode} onChange={(e) => { const code = e.target.value ? Number(e.target.value) : ""; setWilayaCode(code); if (code) storage.set(WILAYA_KEY, code); setCommuneId(""); setCommunes([]); fix("wilaya"); }} aria-required aria-invalid={Boolean(errors.wilaya)} aria-describedby={desc("wilaya")} className="h-12">
                  <option value="">{t("checkout.chooseWilaya")}</option>
                  {wilayas.map((w) => <option key={w.code} value={w.code}>{String(w.code).padStart(2, "0")} · {pick(w.nameFr, w.nameAr)}</option>)}
                </Select>
                {err("wilaya")}
              </div>
              <div className="grid content-start gap-1.5">
                <label htmlFor="f-commune" className={labelClass}>{t("checkout.commune")}<RequiredMark /></label>
                <Select id="f-commune" value={communeId} disabled={!wilayaCode || communes.length === 0} onChange={(e) => { setCommuneId(e.target.value ? Number(e.target.value) : ""); fix("commune"); }} aria-required aria-invalid={Boolean(errors.commune)} aria-describedby={desc("commune")} className="h-12">
                  <option value="">{t("checkout.chooseCommune")}</option>
                  {communes.map((c) => <option key={c.id} value={c.id}>{pick(c.nameFr, c.nameAr)}</option>)}
                </Select>
                {err("commune")}
              </div>
            </div>

            <div role="radiogroup" aria-label={t("checkout.mode")} className="grid gap-3 sm:grid-cols-2">
              {(["HOME", "DESK"] as const).map((m) => {
                const enabled = !wilaya || (m === "HOME" ? wilaya.homeEnabled : wilaya.deskEnabled);
                const fee = wilaya ? (m === "HOME" ? wilaya.homeFeeDa : wilaya.deskFeeDa) : null;
                return (
                  <label key={m} className={`border-ligne-forte has-checked:border-accent has-checked:bg-nacre has-checked:outline has-checked:outline-accent flex cursor-pointer items-start gap-3 rounded-xs border p-4 ${enabled ? "" : "cursor-not-allowed opacity-50"}`}>
                    <input type="radio" name="mode" value={m} checked={mode === m} disabled={!enabled} onChange={() => setMode(m)} className="accent-accent mt-1 size-4" />
                    <span className="grid flex-1 gap-0.5">
                      <span className="flex justify-between gap-2 font-semibold">
                        {t(m === "HOME" ? "checkout.home" : "checkout.desk")}
                        {fee != null && <span className="num">{enabled ? price(fee) : ""}</span>}
                      </span>
                      <span className="text-brume text-small">{enabled ? t(m === "HOME" ? "checkout.homeSub" : "checkout.deskSub") : t("checkout.notAvailable")}</span>
                    </span>
                  </label>
                );
              })}
            </div>
            {wilaya && <p className="text-brume text-small">{t("checkout.delay", { min: wilaya.delayMinDays, max: wilaya.delayMaxDays })}</p>}

            {mode === "HOME" && (
              <div className="grid gap-1.5">
                <label htmlFor="f-address" className={labelClass}>{t("checkout.address")}<RequiredMark /></label>
                <input id="f-address" autoComplete="address-line1" enterKeyHint="next" value={address} onChange={(e) => { setAddress(e.target.value); fix("address"); }} aria-required aria-invalid={Boolean(errors.address)} aria-describedby={errors.address ? "e-address" : "h-address"} className={field} />
                {errors.address ? err("address") : <p id="h-address" className="text-brume text-small">{t("checkout.addressHint")}</p>}
              </div>
            )}
            {/* Optional: a link until the shopper wants it, so the button comes sooner on a phone. */}
            {noteOpen || note ? (
              <div className="grid gap-1.5">
                <label htmlFor="f-note" className={labelClass}>{t("checkout.note")}</label>
                <textarea id="f-note" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} className={`${field} h-auto py-2`} />
              </div>
            ) : (
              <button type="button" onClick={() => { setNoteOpen(true); requestAnimationFrame(() => document.getElementById("f-note")?.focus()); }} className="text-link text-brume flex min-h-11 items-center justify-self-start text-sm underline">
                {t("checkout.addNote")}
              </button>
            )}
            {/* Honeypot: hidden from people and assistive tech, bots fill it. */}
            <div aria-hidden className="absolute inset-s-[-9999px] h-px w-px overflow-hidden">
              <label htmlFor="f-website">{t("checkout.honeypot")}</label>
              <input id="f-website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
            </div>
          </fieldset>
        </div>

        <aside aria-label={t("checkout.summary")} className="lg:sticky lg:top-24 lg:self-start">
          <div className="border-ligne grid grid-cols-[minmax(0,1fr)] gap-4 border p-5 sm:p-6">
            <h2 id="recap" tabIndex={-1} className="font-display opsz-24 scroll-mt-24 text-2xl outline-none">{t("checkout.summary")}</h2>
            {/* Lines and totals appear together once the saved cart is read: nothing is pushed down. */}
            {!cart.ready ? <LineSkeleton tile="size-16" /> : <>
            <ul className="divide-ligne divide-y">
              {cart.lines.map((l) => {
                const q = quote?.lines.find((x) => x.variantId === l.variantId);
                const total = q && !q.unavailable ? q.lineTotalDa : l.display.priceDa * l.qty;
                return (
                  <li key={l.variantId} className="flex flex-wrap gap-3 py-3 text-sm">
                    <span className="stage block size-16 shrink-0 self-start rounded-xs"><Picture preset="product-thumb" src={(q && !q.unavailable && q.image) || l.display.image} alt="" sizes="64px" /></span>
                    <span className="min-w-0 flex-1 wrap-break-word">
                      <span className="num text-brume">{l.qty} × </span>
                      {l.display.brand} {pick(l.display.nameFr, l.display.nameAr)}
                      <span className="text-brume block text-small">{label(l, q)}</span>
                      {q?.unavailable && <span className="text-danger block text-small">{t("cart.unavailable")}</span>}
                      {q && !q.unavailable && !q.enough && <span className="text-danger block text-small">{t("cart.notEnough", { count: q.available })}</span>}
                    </span>
                    <span className="num shrink-0">{price(total)}</span>
                  </li>
                );
              })}
            </ul>
            <dl className="border-ligne grid gap-2 border-t pt-4 text-sm">
              <div className="flex justify-between"><dt>{t("cart.subtotal")}</dt><dd className="num">{price(subtotal)}</dd></div>
              <div className="flex justify-between gap-3"><dt>{t("cart.delivery")}</dt><dd className="num">{fee != null ? price(fee) : t(wilaya ? "product.unavailable" : "checkout.byWilaya")}</dd></div>
              {/* No total before the fee is known: it would change under the shopper. */}
              {fee != null && <div className="border-ligne flex justify-between border-t pt-3 text-base font-semibold"><dt>{t("cart.total")}</dt><dd className="num">{price(total)}</dd></div>}
            </dl>
            {/* Beside the button that was pressed: at the top of the form it would be off screen on a phone. */}
            {errors.form && <p role="alert" className="border-danger text-danger border px-4 py-3 text-sm">{errors.form}</p>}
            {errors.form && reach && <ShopContact />}
            <button type="submit" disabled={busy} className="btn-primary h-13 text-base">
              {busy ? t("checkout.placing") : t("checkout.place")}
            </button>
            </>}
          </div>
        </aside>
      </form>
    </div>
  );
}
