import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import type { Route } from "./+types/checkout";
import { store } from "~/services/store";
import { apiError, isUnavailable } from "~/services/api";
import { forgetKey, keyFor, safeStorage } from "~/lib/attempt-key";
import { localeFromPath } from "~/lib/i18n";
import { deliveryDays, translator } from "~/lib/i18n/translate";
import { pageTitle } from "~/lib/seo";
import { LIMITS, addressIssue, formatAlgerianMobile, nameIssue, normalizeAlgerianMobile } from "@shared/rules.js";
import { useLocale } from "~/lib/use-locale";
import { useCart } from "~/features/cart/cart";
import { useLineLabel } from "~/features/cart/line-label";
import { useQuote } from "~/features/cart/use-quote";
import { Icon } from "~/components/store/icons";
import { Picture } from "~/components/ui/picture";
import { Field, FormAlert, fieldClass, fieldOf } from "~/components/store/form";
import { RequiredNote } from "~/components/ui/required-mark";
import { EmptyState } from "~/components/store/empty-state";
import { ShopContact } from "~/components/store/shop-contact";
import { Select } from "~/components/store/select";
import { LineSkeleton } from "~/components/ui/skeleton";
import type { Commune } from "~/types/store";
import { saveLastOrder } from "~/features/cart/last-order";
import { storage } from "~/features/storage";
import { WILAYA_KEY } from "~/lib/wilaya-memory";

export async function loader() {
  return { wilayas: (await store.delivery()).items };
}

export function meta({ location, matches }: Route.MetaArgs) {
  const locale = localeFromPath(location.pathname);
  return [{ title: pageTitle(translator(matches)("checkout.title"), locale) }, { name: "robots", content: "noindex,nofollow" }];
}

type Errors = Partial<Record<"name" | "phone" | "wilaya" | "commune" | "mode" | "address" | "form", string>>;
/** Form order: the error summary lists the fields in the order they are met. */
const FIELDS = ["name", "phone", "wilaya", "commune", "mode", "address"] as const;

/**
 * What the shopper typed, kept in this tab only until the order leaves (forms audit FM9): a refresh, a call or a
 * look at the cart loses nothing. sessionStorage, not localStorage: closing the tab forgets it (no accounts, D-092).
 */
const DRAFT_KEY = "amir.checkout.draft";
type Draft = { name: string; phone: string; wilayaCode: number | ""; communeId: number | ""; mode: "HOME" | "DESK"; address: string; note: string };

function readDraft(): Partial<Draft> {
  try {
    const v = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "null") as unknown;
    if (!v || typeof v !== "object") return {};
    const o = v as Record<string, unknown>;
    const str = (k: string) => (typeof o[k] === "string" ? (o[k] as string) : undefined);
    const num = (k: string) => (typeof o[k] === "number" ? (o[k] as number) : undefined);
    return { name: str("name"), phone: str("phone"), wilayaCode: num("wilayaCode"), communeId: num("communeId"), mode: o.mode === "DESK" ? "DESK" : o.mode === "HOME" ? "HOME" : undefined, address: str("address"), note: str("note") };
  } catch {
    return {};
  }
}
const writeDraft = (d: Draft | null) => {
  try {
    if (d) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    else sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // storage full or blocked: the form still works, it just is not kept
  }
};

/**
 * « Se souvenir de moi sur cet appareil » (D-093): opt-in, after an order. Name, phone, wilaya and commune stay in
 * this browser's localStorage, never on the server (no accounts); the address is not kept. « Ce n'est pas moi » clears it.
 */
export const SHOPPER_KEY = "amir.shopper";
type Shopper = { name: string; phone: string; wilayaCode: number; communeId: number | "" };
function readShopper(): Shopper | null {
  const v = storage.get<unknown>(SHOPPER_KEY, null);
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (typeof o.name !== "string" || typeof o.phone !== "string" || typeof o.wilayaCode !== "number") return null;
  return { name: o.name, phone: o.phone, wilayaCode: o.wilayaCode, communeId: typeof o.communeId === "number" ? o.communeId : "" };
}
const forgetShopper = () => {
  try {
    localStorage.removeItem(SHOPPER_KEY);
  } catch {
    // storage blocked: nothing was kept
  }
};

/** One idempotency key per order attempt, kept with the draft in this tab (error-handling audit E2, D-094). */
const ATTEMPT_KEY = "amir.checkout.attempt";
/** No answer, or a gateway error (a deploy restarting the api): one quiet retry with the same key after this wait. */
const RETRY_AFTER_MS = 1500;

/** The server refuses an order sent less than 3 s after the page opened (bot guard); a quick human just waits. */
const MIN_FILL_MS = 3000;

export default function Checkout({ loaderData }: Route.ComponentProps) {
  const { wilayas } = loaderData;
  const { t, locale, pick, langOf, path, price } = useLocale();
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
  const sending = useRef(false);
  const [restored, setRestored] = useState(false);
  const [communesFailed, setCommunesFailed] = useState(false);
  const [communesTry, setCommunesTry] = useState(0);
  const [remember, setRemember] = useState(false);
  /** The fields came from this device's last order: « Ce n'est pas moi » is offered. */
  const [known, setKnown] = useState(false);

  useEffect(() => { openedAt.current = Date.now(); }, []);
  // Bring back what was typed in this tab before a refresh.
  useEffect(() => {
    const d = readDraft();
    /* eslint-disable react-hooks/set-state-in-effect */
    const me = readShopper();
    if (me) {
      setRemember(true);
      // What is being typed in this tab wins over what was remembered.
      if (!d.name && !d.phone) {
        setName(me.name);
        setPhone(me.phone);
        if (wilayas.some((w) => w.code === me.wilayaCode)) {
          setWilayaCode(me.wilayaCode);
          setCommuneId(me.communeId);
        }
        setKnown(true);
      }
    }
    if (d.name) setName(d.name);
    if (d.phone) setPhone(d.phone);
    if (d.wilayaCode && wilayas.some((w) => w.code === d.wilayaCode)) {
      setWilayaCode(d.wilayaCode);
      if (d.communeId) setCommuneId(d.communeId);
    }
    if (d.mode) setMode(d.mode);
    if (d.address) setAddress(d.address);
    if (d.note) setNote(d.note);
    setRestored(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [wilayas]);
  useEffect(() => {
    if (restored) writeDraft({ name, phone, wilayaCode, communeId, mode, address, note });
  }, [restored, name, phone, wilayaCode, communeId, mode, address, note]);
  // The wilaya already given (product page estimate, an earlier order on this device): one decision less.
  useEffect(() => {
    const saved = storage.get<number | null>(WILAYA_KEY, null);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved && wilayas.some((w) => w.code === saved)) setWilayaCode((c) => c || saved);
  }, [wilayas]);
  useEffect(() => {
    if (!wilayaCode) return;
    let live = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCommunesFailed(false);
    store.communes(wilayaCode)
      .then((r) => live && setCommunes(r.items))
      .catch(() => { if (live) { setCommunes([]); setCommunesFailed(true); } });
    return () => { live = false; };
  }, [wilayaCode, communesTry]);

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

  // The same rules as the server (shared/rules.js): what passes here is not refused there.
  const nameError = (code: string | null | undefined) =>
    code === "TOO_LONG" ? t("checkout.errNameLong", { max: LIMITS.name }) : code ? t("checkout.errName") : undefined;
  const addressError = (code: string | null | undefined) =>
    code === "TOO_LONG" ? t("checkout.errAddressLong", { max: LIMITS.address }) : code ? t("checkout.errAddress") : undefined;
  const validate = (): Errors => {
    const e: Errors = {};
    const n = nameError(nameIssue(name));
    if (n) e.name = n;
    if (!normalizeAlgerianMobile(phone)) e.phone = t("checkout.errPhone");
    if (!wilayaCode) e.wilaya = t("checkout.errWilaya");
    if (!communeId) e.commune = t("checkout.errCommune");
    const a = mode === "HOME" ? addressError(addressIssue(address)) : undefined;
    if (a) e.address = a;
    return e;
  };

  const focusFirst = (e: Errors) => document.getElementById(`f-${Object.keys(e)[0]}`)?.focus();
  /** Two or more fields to fix: a summary above the form, with a link to each, takes the focus (P3, WCAG 3.3.1). One: its field does. */
  const [summary, setSummary] = useState(false);
  const showErrors = (e: Errors) => {
    const many = FIELDS.filter((k) => e[k]).length > 1;
    setSummary(many);
    if (many) requestAnimationFrame(() => document.getElementById("err-summary")?.focus());
    else focusFirst(e);
  };
  /** A field being corrected drops its message, and the last send error with it. */
  const fix = (k: keyof Errors) => setErrors((e) => (e[k] || e.form ? { ...e, [k]: undefined, form: undefined } : e));

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    if (sending.current) return; // a second tap while the first is on its way
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return showErrors(e);
    if (blocked) return setErrors({ form: t("checkout.errUnavailable") });
    if (cart.lines.length > LIMITS.lines) return setErrors({ form: t("checkout.errLines", { max: LIMITS.lines }) });
    sending.current = true;
    setBusy(true);
    try {
      const early = MIN_FILL_MS + 200 - (Date.now() - openedAt.current);
      if (early > 0) await new Promise((r) => setTimeout(r, early));
      const payload = {
        items: cart.lines.map((l) => ({ variantId: l.variantId, qty: l.qty })),
        name: name.trim(), phone, wilayaCode, communeId, deliveryMode: mode,
        address: mode === "HOME" ? address.trim() : "", note: note.trim(),
      };
      // The same order sent again (a lost answer, a second tap, a reload) carries the same key: the server answers with
      // the order it already made, never a second one. Any change to the order makes a new key.
      const idempotencyKey = keyFor(safeStorage("session"), ATTEMPT_KEY, payload);
      const send = () => store.order({ ...payload, website, elapsedMs: Date.now() - openedAt.current, locale, idempotencyKey });
      const order = await send().catch(async (err: unknown) => {
        const f = apiError(err);
        if (!isUnavailable(f) || f.kind === "offline") throw err;
        await new Promise((r) => setTimeout(r, RETRY_AFTER_MS));
        return send();
      });
      forgetKey(safeStorage("session"), ATTEMPT_KEY);
      saveLastOrder({ number: order.number, phone, name: name.trim(), address: mode === "HOME" ? address.trim() : "" });
      writeDraft(null);
      // Kept tidy (« 0661 23 45 67 »), whatever digits were typed: validate() made sure it is a mobile.
      if (remember) storage.set(SHOPPER_KEY, { name: name.trim(), phone: formatAlgerianMobile(normalizeAlgerianMobile(phone) ?? phone), wilayaCode: Number(wilayaCode), communeId } satisfies Shopper);
      else forgetShopper();
      cart.clear();
      navigate(path(`/commande/confirmee/${order.number}`), { replace: true });
    } catch (err) {
      // Stable codes from the server (D-092), not its French messages.
      const failure = apiError(err);
      const { status, code, fields: details } = failure;
      const fieldErrs: Errors = {};
      for (const d of details ?? []) {
        const f = fieldOf(d.path);
        if (f === "phone") fieldErrs.phone = t("checkout.errPhone");
        else if (f === "name") fieldErrs.name = nameError(d.code ?? "NAME_REQUIRED");
        else if (f === "address") fieldErrs.address = addressError(d.code ?? "ADDRESS_REQUIRED");
        else if (f === "communeId") fieldErrs.commune = t("checkout.errCommune");
        else if (f === "wilayaCode") fieldErrs.wilaya = t("checkout.errWilaya");
        else if (f === "deliveryMode") fieldErrs.mode = t("checkout.errMode");
      }
      const known = Object.keys(fieldErrs).length > 0;
      const form =
        failure.kind === "offline" ? t("checkout.errOffline")
        : isUnavailable(failure) ? t("checkout.errNetwork")
        : code === "MODE_UNAVAILABLE" ? undefined
        : status === 409 ? t("checkout.errStock")
        : code === "TOO_MANY_ORDERS" ? t("checkout.errTooMany")
        : status === 429 ? t("checkout.errBusy")
        : code === "BOT_SUSPECT" ? t("checkout.errRetry")
        : status === 422 ? t("checkout.errRefused")
        : known ? undefined : t("checkout.errGeneric");
      setErrors({ ...fieldErrs, form });
      setReach(isUnavailable(failure) || status === 422 || status === 429 || form === t("checkout.errGeneric"));
      if (!form) showErrors(fieldErrs);
    } finally {
      sending.current = false;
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

  const field = fieldClass;
  const listed = summary ? FIELDS.filter((k) => errors[k]) : [];
  const notMe = () => {
    forgetShopper();
    setKnown(false);
    setRemember(false);
    setName("");
    setPhone("");
    setWilayaCode("");
    setCommuneId("");
    setCommunes([]);
    setErrors({});
    requestAnimationFrame(() => document.getElementById("f-name")?.focus());
  };
  const callOn = normalizeAlgerianMobile(phone);

  return (
    <div className="mx-auto min-h-[calc(100svh-6.5rem)] max-w-330 px-4 pt-8 pb-16 sm:px-8 lg:pt-12">
      <h1 className="page-title">{t("checkout.title")}</h1>
      <p className="text-brume mt-3 flex items-center gap-2"><Icon name="cash" className="text-accent size-5 shrink-0" /> {t("checkout.lede")}</p>
      {/* Phones: the amount before the form, not only after it. Invisible, not absent, until the saved cart is read. */}
      <Link to="#recap" onClick={() => document.getElementById("recap")?.focus({ preventScroll: true })} className={`border-ligne mt-6 flex min-h-12 items-center justify-between gap-3 border-y text-sm lg:hidden ${cart.ready ? "" : "invisible"}`}>
        <span className="text-link underline">{t("checkout.items", { count: cart.count })}</span>
        <span>{t(fee != null ? "cart.total" : "cart.subtotal")} <span className="num ms-1 text-base font-semibold">{price(total)}</span></span>
      </Link>

      <RequiredNote className="text-brume text-small mt-6 lg:mt-8">{t("checkout.requiredNote")}</RequiredNote>
      {listed.length > 0 && (
        <div id="err-summary" tabIndex={-1} aria-labelledby="err-summary-title" className="border-danger mt-4 border px-4 py-3 outline-none focus-visible:outline-2">
          <h2 id="err-summary-title" className="text-danger text-sm font-semibold">{t("checkout.errSummary", { count: listed.length })}</h2>
          <ul className="mt-1 grid text-sm">
            {listed.map((k) => (
              <li key={k}>
                <a href={`#f-${k}`} onClick={(ev) => { ev.preventDefault(); document.getElementById(`f-${k}`)?.focus(); }} className="text-link flex min-h-11 items-center underline sm:min-h-8">
                  {errors[k]}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
      <form onSubmit={submit} noValidate className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-12 lg:mt-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="grid content-start gap-10">
          <fieldset className="grid gap-4">
            <legend className="font-display opsz-24 mb-4 text-2xl">{t("checkout.you")}</legend>
            {known && (
              <p className="text-brume text-small -mt-2 flex flex-wrap items-center gap-x-2">
                {t("checkout.remembered")}
                <button type="button" onClick={notMe} className="text-link flex min-h-11 items-center underline">{t("checkout.notMe")}</button>
              </p>
            )}
            <Field id="f-name" label={t("checkout.name")} required error={errors.name}>
              {(c) => <input {...c} autoComplete="name" autoCapitalize="words" enterKeyHint="next" value={name} onChange={(e) => { setName(e.target.value); fix("name"); }} className={field} />}
            </Field>
            <Field id="f-phone" label={t("checkout.phone")} required error={errors.phone} hint={t("checkout.phoneHint")}>
              {(c) => <input {...c} type="tel" inputMode="tel" autoComplete="tel-national" enterKeyHint="next" dir="ltr" placeholder="0661 23 45 67" value={phone} onChange={(e) => { setPhone(e.target.value); fix("phone"); }} className={`${field} num text-start rtl:text-end`} />}
            </Field>
            <div className="grid gap-0.5">
              <label className="flex min-h-11 cursor-pointer items-center gap-3">
                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} aria-describedby="f-remember-hint" className="accent-accent size-4 shrink-0" />
                {t("checkout.remember")}
              </label>
              <p id="f-remember-hint" className="text-brume text-small ps-7">{t("checkout.rememberHint")}</p>
            </div>
          </fieldset>

          <fieldset className="grid gap-4">
            <legend className="font-display opsz-24 mb-4 text-2xl">{t("checkout.where")}</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="f-wilaya" label={t("checkout.wilaya")} required error={errors.wilaya}>
                {(c) => (
                  <Select {...c} value={wilayaCode} onChange={(e) => { const code = e.target.value ? Number(e.target.value) : ""; if (code === wilayaCode) return; setWilayaCode(code); if (code) storage.set(WILAYA_KEY, code); setCommuneId(""); setCommunes([]); fix("wilaya"); }} className="h-12">
                    <option value="">{t("checkout.chooseWilaya")}</option>
                    {wilayas.map((w) => <option key={w.code} value={w.code}>{String(w.code).padStart(2, "0")} · {pick(w.nameFr, w.nameAr)}</option>)}
                  </Select>
                )}
              </Field>
              <Field id="f-commune" label={t("checkout.commune")} required error={communesFailed ? t("checkout.communesFailed") : errors.commune}>
                {(c) => <>
                  <Select {...c} value={communeId} disabled={!wilayaCode || communes.length === 0} onChange={(e) => { setCommuneId(e.target.value ? Number(e.target.value) : ""); fix("commune"); }} className="h-12">
                    <option value="">{t("checkout.chooseCommune")}</option>
                    {communes.map((x) => <option key={x.id} value={x.id}>{pick(x.nameFr, x.nameAr)}</option>)}
                  </Select>
                  {communesFailed && (
                    <button type="button" onClick={() => setCommunesTry((n) => n + 1)} className="text-link order-last flex min-h-11 items-center justify-self-start text-sm underline">
                      {t("checkout.retry")}
                    </button>
                  )}
                </>}
              </Field>
            </div>

            <div role="radiogroup" aria-label={t("checkout.mode")} className="grid gap-3 sm:grid-cols-2">
              {(["HOME", "DESK"] as const).map((m) => {
                const enabled = !wilaya || (m === "HOME" ? wilaya.homeEnabled : wilaya.deskEnabled);
                const fee = wilaya ? (m === "HOME" ? wilaya.homeFeeDa : wilaya.deskFeeDa) : null;
                return (
                  <label key={m} className={`border-ligne-forte has-checked:border-accent has-checked:bg-nacre has-checked:outline has-checked:outline-accent flex cursor-pointer items-start gap-3 rounded-xs border p-4 ${enabled ? "" : "cursor-not-allowed opacity-50"}`}>
                    <input type="radio" name="mode" value={m} checked={mode === m} disabled={!enabled} onChange={() => { setMode(m); fix("mode"); }} className="accent-accent mt-1 size-4" />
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
            {errors.mode && <p id="f-mode" tabIndex={-1} className="text-danger text-small outline-none">{errors.mode}</p>}
            {wilaya && <p className="text-brume text-small">{t("checkout.delay", { days: deliveryDays(t, wilaya.delayMinDays, wilaya.delayMaxDays) })}</p>}

            {mode === "HOME" && (
              <Field id="f-address" label={t("checkout.address")} required error={errors.address} hint={t("checkout.addressHint")}>
                {(c) => <input {...c} autoComplete="address-line1" enterKeyHint="next" value={address} onChange={(e) => { setAddress(e.target.value); fix("address"); }} className={field} />}
              </Field>
            )}
            {/* Optional: a link until the shopper wants it, so the button comes sooner on a phone. */}
            {noteOpen || note ? (
              <Field id="f-note" label={t("checkout.note")}>
                {(c) => <textarea {...c} rows={2} maxLength={LIMITS.note} value={note} onChange={(e) => setNote(e.target.value)} className={`${field} h-auto py-2`} />}
              </Field>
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
                      {l.display.brand} <bdi lang={langOf(l.display.nameAr)}>{pick(l.display.nameFr, l.display.nameAr)}</bdi>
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
            {errors.form && <FormAlert>{errors.form}</FormAlert>}
            {errors.form && reach && <ShopContact />}
            {/* The confirmation call is the only contact: the number is read back where the order is placed (D-093). */}
            {callOn && <p className="text-brume text-small">{t("checkout.callOn", { phone: `\u2066${formatAlgerianMobile(callOn)}\u2069` })}</p>}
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
