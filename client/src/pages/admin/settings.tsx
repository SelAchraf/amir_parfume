import { useState, type ReactNode } from "react";
import type { Route } from "./+types/settings";
import { settings, toApiError } from "~/services/admin";
import { Button, Check, ErrorNote, Field, Input, PageHeader, Panel, Select, useToast } from "~/components/admin/ui";
import type { AllSettings, DayHours, StoreSettings } from "~/types/admin";

export const meta: Route.MetaFunction = () => [{ title: "Informations de la boutique — Amir Parfume" }];

export async function clientLoader() {
  return settings.all();
}

/** One panel = one settings key, saved on its own so a mistake in one form never blocks another. */
function useSave<K extends keyof AllSettings>(key: K) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (value: NonNullable<AllSettings[K]>) => {
    setBusy(true);
    setError(null);
    try {
      await settings.save(key, value);
      toast("success", "Enregistré. Le site est à jour.");
    } catch (err) {
      const e = toApiError(err);
      setError(e.details?.map((d) => d.message).join(" · ") || e.message);
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, save };
}

function Footer({ busy, onSave, children }: { busy: boolean; onSave: () => void; children?: ReactNode }) {
  return (
    <div className="mt-5 flex items-center gap-3">
      <Button variant="primary" busy={busy} onClick={onSave}>Enregistrer</Button>
      {children}
    </div>
  );
}

export default function Settings({ loaderData }: Route.ComponentProps) {
  return (
    <div className="max-w-5xl">
      <PageHeader title="Informations de la boutique" description="Coordonnées, horaires et textes affichés sur le site, les factures et les reçus." />
      <div className="grid gap-5">
        {loaderData.store && <StorePanel initial={loaderData.store} />}
        <HoursPanel initial={loaderData.hours} />
        <div className="grid gap-5 lg:grid-cols-2">
          <AnnouncementPanel initial={loaderData.announcement} />
          <SocialsPanel initial={loaderData.socials} />
          <OrdersPanel initial={loaderData.orders} />
          <PosPanel initial={loaderData.pos} />
        </div>
      </div>
    </div>
  );
}

function StorePanel({ initial }: { initial: StoreSettings }) {
  const [s, setS] = useState({ ...initial, email: initial.email ?? "", taglineAr: initial.taglineAr ?? "", legal: { rc: "", nif: "", nis: "", ai: "", ...initial.legal } });
  const { busy, error, save } = useSave("store");
  const text = (k: "name" | "nameAr" | "addressFr" | "addressAr" | "mapsUrl" | "phone" | "whatsapp" | "email" | "taglineAr", label: string, opts: { ar?: boolean; ltr?: boolean; required?: boolean; hint?: string } = {}) => (
    <Field label={label} required={opts.required} hint={opts.hint}>
      {(id, d) => <Input id={id} aria-describedby={d} value={s[k] ?? ""} dir={opts.ar ? "rtl" : opts.ltr ? "ltr" : undefined} lang={opts.ar ? "ar" : undefined} onChange={(e) => setS({ ...s, [k]: e.target.value })} />}
    </Field>
  );
  return (
    <Panel title="Boutique" description="Nom, adresse et contact : en-tête du site, page Contact, données structurées Google, factures.">
      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      <div className="grid gap-4 md:grid-cols-2">
        {text("name", "Nom (FR)", { required: true })}
        {text("nameAr", "Nom (AR)", { required: true, ar: true })}
        {text("addressFr", "Adresse (FR)", { required: true })}
        {text("addressAr", "Adresse (AR)", { required: true, ar: true })}
        {text("phone", "Téléphone", { required: true, ltr: true, hint: "Format international, ex. +213 540 56 76 53" })}
        {text("whatsapp", "WhatsApp", { required: true, ltr: true, hint: "Numéro utilisé par les boutons « Commander sur WhatsApp »" })}
        {text("email", "E-mail (facultatif)", { ltr: true })}
        {text("taglineAr", "Slogan (AR, facultatif)", { ar: true })}
        {text("mapsUrl", "Lien Google Maps", { required: true, ltr: true })}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Latitude">{(id) => <Input id={id} type="number" step="0.000001" className="num" value={s.geo.lat} onChange={(e) => setS({ ...s, geo: { ...s.geo, lat: Number(e.target.value) } })} />}</Field>
          <Field label="Longitude">{(id) => <Input id={id} type="number" step="0.000001" className="num" value={s.geo.lng} onChange={(e) => setS({ ...s, geo: { ...s.geo, lng: Number(e.target.value) } })} />}</Field>
        </div>
      </div>
      <fieldset className="border-trait mt-5 grid gap-3 border-t pt-4">
        <legend className="float-left mb-1 w-full text-[13px] font-semibold">Identifiants légaux</legend>
        <p className="text-encre-2 -mt-2 text-xs">Imprimés sur les factures. Tant qu’ils sont vides, le document s’intitule « Bon de commande ».</p>
        <div className="grid gap-3 sm:grid-cols-4">
          {(["rc", "nif", "nis", "ai"] as const).map((k) => (
            <Field key={k} label={k.toUpperCase()}>
              {(id) => <Input id={id} className="num" value={s.legal[k] ?? ""} onChange={(e) => setS({ ...s, legal: { ...s.legal, [k]: e.target.value } })} />}
            </Field>
          ))}
        </div>
      </fieldset>
      <Footer busy={busy} onSave={() => save({ ...s, email: s.email || null })} />
    </Panel>
  );
}

const DAYS = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
const ORDER = [1, 2, 3, 4, 5, 6, 0];
type Mode = "hours" | "allDay" | "closed";

function HoursPanel({ initial }: { initial: DayHours[] | null }) {
  const [hours, setHours] = useState<DayHours[]>(() => ORDER.map((day) => initial?.find((h) => h.day === day) ?? { day, open: "09:00", close: "21:00" }));
  const { busy, error, save } = useSave("hours");
  const mode = (h: DayHours): Mode => (h.closed ? "closed" : h.allDay ? "allDay" : "hours");
  const patch = (day: number, next: DayHours) => setHours(hours.map((h) => (h.day === day ? next : h)));
  const setMode = (h: DayHours, m: Mode) =>
    patch(h.day, m === "closed" ? { day: h.day, closed: true } : m === "allDay" ? { day: h.day, allDay: true } : { day: h.day, open: h.open ?? "09:00", close: h.close ?? "21:00" });
  return (
    <Panel title="Horaires d’ouverture" description="Affichés sur l’accueil et la page Contact ; le jour courant est mis en évidence.">
      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      <div className="grid gap-2">
        {hours.map((h) => (
          <div key={h.day} className="grid grid-cols-[6.5rem_10rem_1fr] items-center gap-3 text-sm">
            <span className="font-semibold">{DAYS[h.day]}</span>
            <Select aria-label={`${DAYS[h.day]} : type d’horaire`} value={mode(h)} onChange={(e) => setMode(h, e.target.value as Mode)} className="h-9">
              <option value="hours">Horaires</option>
              <option value="allDay">Ouvert 24 h/24</option>
              <option value="closed">Fermé</option>
            </Select>
            {mode(h) === "hours" && (
              <span className="flex items-center gap-2">
                <Input type="time" aria-label={`${DAYS[h.day]} : ouverture`} value={h.open ?? ""} onChange={(e) => patch(h.day, { ...h, open: e.target.value })} className="num h-9 w-32" />
                <span className="text-encre-2">–</span>
                <Input type="time" aria-label={`${DAYS[h.day]} : fermeture`} value={h.close ?? ""} onChange={(e) => patch(h.day, { ...h, close: e.target.value })} className="num h-9 w-32" />
              </span>
            )}
          </div>
        ))}
      </div>
      <Footer busy={busy} onSave={() => save(hours)} />
    </Panel>
  );
}

function AnnouncementPanel({ initial }: { initial: AllSettings["announcement"] }) {
  const [a, setA] = useState(initial ?? { enabled: false, fr: "", ar: "" });
  const { busy, error, save } = useSave("announcement");
  return (
    <Panel title="Bandeau d’annonce" description="Une ligne en haut de chaque page du site.">
      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      <div className="grid gap-4">
        <Check label="Afficher le bandeau" checked={a.enabled} onChange={(e) => setA({ ...a, enabled: e.target.checked })} />
        <Field label="Texte (FR)" hint={`${a.fr.length} / 140`}>{(id, d) => <Input id={id} aria-describedby={d} maxLength={140} value={a.fr} onChange={(e) => setA({ ...a, fr: e.target.value })} />}</Field>
        <Field label="Texte (AR)" hint={`${a.ar.length} / 140`}>{(id, d) => <Input id={id} aria-describedby={d} maxLength={140} dir="rtl" lang="ar" value={a.ar} onChange={(e) => setA({ ...a, ar: e.target.value })} />}</Field>
      </div>
      <Footer busy={busy} onSave={() => save(a)} />
    </Panel>
  );
}

function SocialsPanel({ initial }: { initial: AllSettings["socials"] }) {
  const [s, setS] = useState({ instagram: "", tiktok: "", facebook: "", ...initial });
  const { busy, error, save } = useSave("socials");
  return (
    <Panel title="Réseaux sociaux" description="Liens du pied de page. Laissez vide pour masquer.">
      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      <div className="grid gap-4">
        {(["instagram", "tiktok", "facebook"] as const).map((k) => (
          <Field key={k} label={k === "tiktok" ? "TikTok" : k[0]?.toUpperCase() + k.slice(1)}>
            {(id) => <Input id={id} dir="ltr" placeholder="https://" value={s[k] ?? ""} onChange={(e) => setS({ ...s, [k]: e.target.value })} />}
          </Field>
        ))}
      </div>
      <Footer busy={busy} onSave={() => save(s)} />
    </Panel>
  );
}

function OrdersPanel({ initial }: { initial: AllSettings["orders"] }) {
  const [o, setO] = useState({ autoReleaseUnconfirmedDays: initial?.autoReleaseUnconfirmedDays ?? 3, duplicateWindowMinutes: initial?.duplicateWindowMinutes ?? 30 });
  const { busy, error, save } = useSave("orders");
  return (
    <Panel title="Commandes" description="Règles appliquées aux commandes du site.">
      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      <div className="grid gap-4">
        <Field label="Annulation automatique (jours)" hint="Une commande « Nouvelle » sans appel depuis ce délai est annulée et son stock libéré. 0 = jamais.">
          {(id, d) => <Input id={id} aria-describedby={d} type="number" min={0} max={30} className="num w-28" value={o.autoReleaseUnconfirmedDays} onChange={(e) => setO({ ...o, autoReleaseUnconfirmedDays: Math.trunc(Number(e.target.value) || 0) })} />}
        </Field>
        <Field label="Fenêtre de doublon (minutes)" hint="Même numéro et mêmes articles dans ce délai : la commande est signalée « Doublon ? ».">
          {(id, d) => <Input id={id} aria-describedby={d} type="number" min={0} max={1440} className="num w-28" value={o.duplicateWindowMinutes} onChange={(e) => setO({ ...o, duplicateWindowMinutes: Math.trunc(Number(e.target.value) || 0) })} />}
        </Field>
      </div>
      <Footer busy={busy} onSave={() => save(o)} />
    </Panel>
  );
}

function PosPanel({ initial }: { initial: AllSettings["pos"] }) {
  const [width, setWidth] = useState<58 | 80>(initial?.receiptWidthMm ?? 80);
  const { busy, error, save } = useSave("pos");
  return (
    <Panel title="Caisse" description="Largeur du papier de l’imprimante de tickets (D-011).">
      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      <fieldset className="flex gap-6 text-sm">
        <legend className="sr-only">Largeur du ticket</legend>
        {([80, 58] as const).map((w) => (
          <label key={w} className="inline-flex items-center gap-2">
            <input type="radio" name="receipt" className="accent-accent size-4" checked={width === w} onChange={() => setWidth(w)} />
            <span className="num">{w} mm</span>
          </label>
        ))}
      </fieldset>
      <Footer busy={busy} onSave={() => save({ receiptWidthMm: width })} />
    </Panel>
  );
}
