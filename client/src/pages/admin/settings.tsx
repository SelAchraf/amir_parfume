import { useState, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import type { Route } from "./+types/settings";
import { settings, toApiError } from "~/services/admin";
import { Button, Check, ErrorNote, Field, Input, Num, PageHeader, Panel, Select, SectionTabs, sectionPanelProps, useToast, type SectionTab } from "~/components/admin/ui";
import type { AllSettings, DayHours, StoreSettings } from "~/types/admin";
import { useDirty } from "~/components/admin/use-dirty";
import { adminTitle, useAdminI18n } from "~/components/admin/i18n";

export const meta: Route.MetaFunction = () => adminTitle("settings.title");

export async function clientLoader() {
  return settings.all();
}

/**
 * One panel = one settings key, saved on its own so a mistake in one form never blocks another.
 * `form` is the panel's state: Save stays off until it differs from what was loaded or last saved.
 */
function useSave<K extends keyof AllSettings>(key: K, form: unknown) {
  const toast = useToast();
  const { t } = useAdminI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loaded] = useState(form);
  const { dirty, commit } = useDirty(loaded, form);
  const save = async (value: NonNullable<AllSettings[K]>) => {
    setBusy(true);
    setError(null);
    try {
      await settings.save(key, value);
      commit();
      toast("success", t("settings.saved"));
    } catch (err) {
      const e = toApiError(err);
      setError(e.details?.map((d) => d.message).join(" · ") || e.message);
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, save, pristine: !dirty };
}

function Footer({ busy, pristine, onSave, children }: { busy: boolean; pristine: boolean; onSave: () => void; children?: ReactNode }) {
  const { t } = useAdminI18n();
  return (
    <div className="mt-5 flex items-center gap-3">
      <Button variant="primary" busy={busy} pristine={pristine} onClick={onSave}>{t("common.save")}</Button>
      {children}
    </div>
  );
}

type Section = "store" | "hours" | "banner" | "socials" | "orders" | "pos";

export default function Settings({ loaderData }: Route.ComponentProps) {
  const { t } = useAdminI18n();
  const [params, setParams] = useSearchParams();
  const tabs: SectionTab<Section>[] = [
    ...(loaderData.store ? [{ id: "store" as const, label: t("settings.store.title") }] : []),
    { id: "hours", label: t("settings.hours.title") },
    { id: "banner", label: t("settings.banner.title") },
    { id: "socials", label: t("settings.socials.title") },
    { id: "orders", label: t("orders.title") },
    { id: "pos", label: t("settings.pos.title") },
  ];
  // The open section lives in the URL (?section=), so a reload or a shared link lands on it.
  const asked = params.get("section");
  const active = tabs.find((x) => x.id === asked)?.id ?? tabs[0]?.id ?? "hours";
  const select = (id: Section) =>
    setParams((p) => {
      p.set("section", id);
      return p;
    }, { replace: true, preventScrollReset: true });
  // Every panel stays mounted (only hidden), so typing in one section and switching tabs loses nothing.
  const panel = (id: Section, node: ReactNode) => (
    <div {...sectionPanelProps("settings", id, active)} tabIndex={0} className="focus-visible:outline-offset-4">
      {node}
    </div>
  );
  return (
    <div>
      <PageHeader title={t("settings.title")} description={t("settings.intro")} />
      <div className="mb-6">
        <SectionTabs idBase="settings" label={t("settings.title")} tabs={tabs} active={active} onSelect={select} />
      </div>
      {loaderData.store && panel("store", <StorePanel initial={loaderData.store} />)}
      {panel("hours", <HoursPanel initial={loaderData.hours} />)}
      {panel("banner", <AnnouncementPanel initial={loaderData.announcement} />)}
      {panel("socials", <SocialsPanel initial={loaderData.socials} />)}
      {panel("orders", <OrdersPanel initial={loaderData.orders} />)}
      {panel("pos", <PosPanel initial={loaderData.pos} />)}
    </div>
  );
}

/** The phone keyboard each store field needs (the type stays text: the server checks the format and says what is wrong). */
const KEYBOARD: Partial<Record<string, "tel" | "email" | "url">> = { phone: "tel", whatsapp: "tel", email: "email", mapsUrl: "url" };

function StorePanel({ initial }: { initial: StoreSettings }) {
  const [s, setS] = useState({ ...initial, email: initial.email ?? "", taglineAr: initial.taglineAr ?? "", legal: { rc: "", nif: "", nis: "", ai: "", ...initial.legal } });
  const { busy, error, save, pristine } = useSave("store", s);
  const { t } = useAdminI18n();
  const text = (k: "name" | "nameAr" | "addressFr" | "addressAr" | "mapsUrl" | "phone" | "whatsapp" | "email" | "taglineAr", label: string, opts: { ar?: boolean; fr?: boolean; ltr?: boolean; required?: boolean; hint?: string } = {}) => (
    <Field label={label} required={opts.required} hint={opts.hint}>
      {(id, d) => <Input id={id} aria-describedby={d} inputMode={KEYBOARD[k]} value={s[k] ?? ""} dir={opts.ar ? "rtl" : opts.ltr || opts.fr ? "ltr" : undefined} lang={opts.ar ? "ar" : opts.fr ? "fr" : undefined} onChange={(e) => setS({ ...s, [k]: e.target.value })} />}
    </Field>
  );
  return (
    <Panel title={t("settings.store.title")} description={t("settings.store.hint")}>
      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      <div className="grid gap-4 md:grid-cols-2">
        {text("name", t("settings.store.nameFr"), { required: true, fr: true })}
        {text("nameAr", t("settings.store.nameAr"), { required: true, ar: true })}
        {text("addressFr", t("settings.store.addressFr"), { required: true, fr: true })}
        {text("addressAr", t("settings.store.addressAr"), { required: true, ar: true })}
        {text("phone", t("settings.store.phone"), { required: true, ltr: true, hint: t("settings.store.phoneHint") })}
        {text("whatsapp", "WhatsApp", { required: true, ltr: true, hint: t("settings.store.whatsappHint") })}
        {text("email", t("settings.store.email"), { ltr: true })}
        {text("taglineAr", t("settings.store.tagline"), { ar: true })}
        {text("mapsUrl", t("settings.store.maps"), { required: true, ltr: true })}
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("settings.store.lat")} required>{(id) => <Input id={id} type="number" step="0.000001" className="num" value={s.geo.lat} onChange={(e) => setS({ ...s, geo: { ...s.geo, lat: Number(e.target.value) } })} />}</Field>
          <Field label={t("settings.store.lng")} required>{(id) => <Input id={id} type="number" step="0.000001" className="num" value={s.geo.lng} onChange={(e) => setS({ ...s, geo: { ...s.geo, lng: Number(e.target.value) } })} />}</Field>
        </div>
      </div>
      <fieldset className="border-trait mt-5 grid gap-3 border-t pt-4">
        <legend className="float-start mb-1 w-full text-[13px] font-semibold">{t("settings.store.legal")}</legend>
        <p className="text-encre-2 -mt-2 text-xs">{t("settings.store.legalHint")}</p>
        <div className="grid gap-3 sm:grid-cols-4">
          {(["rc", "nif", "nis", "ai"] as const).map((k) => (
            <Field key={k} label={k.toUpperCase()}>
              {(id) => <Input id={id} className="num" value={s.legal[k] ?? ""} onChange={(e) => setS({ ...s, legal: { ...s.legal, [k]: e.target.value } })} />}
            </Field>
          ))}
        </div>
      </fieldset>
      <Footer busy={busy} pristine={pristine} onSave={() => save({ ...s, email: s.email || null })} />
    </Panel>
  );
}

const ORDER = [1, 2, 3, 4, 5, 6, 0];
type Mode = "hours" | "allDay" | "closed";

function HoursPanel({ initial }: { initial: DayHours[] | null }) {
  const [hours, setHours] = useState<DayHours[]>(() => ORDER.map((day) => initial?.find((h) => h.day === day) ?? { day, open: "09:00", close: "21:00" }));
  const { busy, error, save, pristine } = useSave("hours", hours);
  const { t } = useAdminI18n();
  const mode = (h: DayHours): Mode => (h.closed ? "closed" : h.allDay ? "allDay" : "hours");
  const patch = (day: number, next: DayHours) => setHours(hours.map((h) => (h.day === day ? next : h)));
  const setMode = (h: DayHours, m: Mode) =>
    patch(h.day, m === "closed" ? { day: h.day, closed: true } : m === "allDay" ? { day: h.day, allDay: true } : { day: h.day, open: h.open ?? "09:00", close: h.close ?? "21:00" });
  return (
    <Panel title={t("settings.hours.title")} description={t("settings.hours.hint")}>
      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      <div className="grid gap-2">
        {hours.map((h) => (
          <div key={h.day} className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 text-sm sm:grid-cols-[6.5rem_10rem_1fr]">
            <span className="font-semibold">{t(`settings.days.${h.day}`)}</span>
            <Select aria-label={t("settings.hours.type", { day: t(`settings.days.${h.day}`) })} value={mode(h)} onChange={(e) => setMode(h, e.target.value as Mode)} className="h-9 pointer-coarse:h-10">
              <option value="hours">{t("settings.hours.hours")}</option>
              <option value="allDay">{t("settings.hours.allDay")}</option>
              <option value="closed">{t("settings.hours.closed")}</option>
            </Select>
            {mode(h) === "hours" && (
              <span className="col-start-2 flex items-center gap-2 sm:col-start-auto">
                <Input type="time" aria-label={t("settings.hours.open", { day: t(`settings.days.${h.day}`) })} value={h.open ?? ""} onChange={(e) => patch(h.day, { ...h, open: e.target.value })} className="num h-9 w-full min-w-0 pointer-coarse:h-10 sm:w-32" />
                <span className="text-encre-2">–</span>
                <Input type="time" aria-label={t("settings.hours.close", { day: t(`settings.days.${h.day}`) })} value={h.close ?? ""} onChange={(e) => patch(h.day, { ...h, close: e.target.value })} className="num h-9 w-full min-w-0 pointer-coarse:h-10 sm:w-32" />
              </span>
            )}
          </div>
        ))}
      </div>
      <Footer busy={busy} pristine={pristine} onSave={() => save(hours)} />
    </Panel>
  );
}

function AnnouncementPanel({ initial }: { initial: AllSettings["announcement"] }) {
  const [a, setA] = useState(initial ?? { enabled: false, fr: "", ar: "" });
  const { busy, error, save, pristine } = useSave("announcement", a);
  const { t } = useAdminI18n();
  return (
    <Panel title={t("settings.banner.title")} description={t("settings.banner.hint")}>
      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      <div className="grid gap-4">
        <Check label={t("settings.banner.show")} checked={a.enabled} onChange={(e) => setA({ ...a, enabled: e.target.checked })} />
        <Field label={t("settings.banner.fr")} required={a.enabled} hint={<Num>{a.fr.length} / 140</Num>}>{(id, d) => <Input id={id} aria-describedby={d} maxLength={140} dir="ltr" lang="fr" value={a.fr} onChange={(e) => setA({ ...a, fr: e.target.value })} />}</Field>
        <Field label={t("settings.banner.ar")} required={a.enabled} hint={<Num>{a.ar.length} / 140</Num>}>{(id, d) => <Input id={id} aria-describedby={d} maxLength={140} dir="rtl" lang="ar" value={a.ar} onChange={(e) => setA({ ...a, ar: e.target.value })} />}</Field>
      </div>
      <Footer busy={busy} pristine={pristine} onSave={() => save(a)} />
    </Panel>
  );
}

function SocialsPanel({ initial }: { initial: AllSettings["socials"] }) {
  const [s, setS] = useState({ instagram: "", tiktok: "", facebook: "", ...initial });
  const { busy, error, save, pristine } = useSave("socials", s);
  const { t } = useAdminI18n();
  return (
    <Panel title={t("settings.socials.title")} description={t("settings.socials.hint")}>
      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      <div className="grid gap-4">
        {(["instagram", "tiktok", "facebook"] as const).map((k) => (
          <Field key={k} label={k === "tiktok" ? "TikTok" : k[0]?.toUpperCase() + k.slice(1)}>
            {(id) => <Input id={id} dir="ltr" inputMode="url" placeholder="https://" value={s[k] ?? ""} onChange={(e) => setS({ ...s, [k]: e.target.value })} />}
          </Field>
        ))}
      </div>
      <Footer busy={busy} pristine={pristine} onSave={() => save(s)} />
    </Panel>
  );
}

function OrdersPanel({ initial }: { initial: AllSettings["orders"] }) {
  const [o, setO] = useState({ autoReleaseUnconfirmedDays: initial?.autoReleaseUnconfirmedDays ?? 3, duplicateWindowMinutes: initial?.duplicateWindowMinutes ?? 30 });
  const { busy, error, save, pristine } = useSave("orders", o);
  const { t } = useAdminI18n();
  return (
    <Panel title={t("orders.title")} description={t("settings.orders.hint")}>
      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      <div className="grid gap-4">
        <Field label={t("settings.orders.release")} hint={t("settings.orders.releaseHint")}>
          {(id, d) => <Input id={id} aria-describedby={d} type="number" inputMode="numeric" min={0} max={30} className="num w-28" value={o.autoReleaseUnconfirmedDays} onChange={(e) => setO({ ...o, autoReleaseUnconfirmedDays: Math.trunc(Number(e.target.value) || 0) })} />}
        </Field>
        <Field label={t("settings.orders.window")} hint={t("settings.orders.windowHint")}>
          {(id, d) => <Input id={id} aria-describedby={d} type="number" inputMode="numeric" min={0} max={1440} className="num w-28" value={o.duplicateWindowMinutes} onChange={(e) => setO({ ...o, duplicateWindowMinutes: Math.trunc(Number(e.target.value) || 0) })} />}
        </Field>
      </div>
      <Footer busy={busy} pristine={pristine} onSave={() => save(o)} />
    </Panel>
  );
}

function PosPanel({ initial }: { initial: AllSettings["pos"] }) {
  const [width, setWidth] = useState<58 | 80>(initial?.receiptWidthMm ?? 80);
  const { busy, error, save, pristine } = useSave("pos", width);
  const { t } = useAdminI18n();
  return (
    <Panel title={t("settings.pos.title")} description={t("settings.pos.hint")}>
      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      <fieldset className="flex gap-6 text-sm">
        <legend className="sr-only">{t("settings.pos.width")}</legend>
        {([80, 58] as const).map((w) => (
          <label key={w} className="inline-flex min-h-10 items-center gap-2">
            <input type="radio" name="receipt" className="accent-accent size-4" checked={width === w} onChange={() => setWidth(w)} />
            <Num>{t("settings.pos.mm", { w })}</Num>
          </label>
        ))}
      </fieldset>
      <Footer busy={busy} pristine={pristine} onSave={() => save({ receiptWidthMm: width })} />
    </Panel>
  );
}
