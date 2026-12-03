import { useState, type FormEvent } from "react";
import { useNavigate, useOutletContext, useRevalidator } from "react-router";
import type { Route } from "./+types/account";
import { auth, toApiError } from "~/services/admin";
import { Button, ErrorNote, Field, Input, PageHeader, Panel, Switch, useToast } from "~/components/admin/ui";
import type { useOrderAlerts } from "~/components/admin/order-alerts";
import { ROLES } from "~/components/admin/labels";
import { TwoFactorPanel } from "~/components/admin/two-factor";
import { useMe } from "./layout";

export async function clientLoader() {
  return { profile: await auth.profile() };
}

/** +213661234567 → 0661 23 45 67 */
const localPhone = (e164: string | null) => {
  if (!e164) return "";
  const n = `0${e164.replace(/^\+213/, "")}`;
  return `${n.slice(0, 4)} ${n.slice(4, 6)} ${n.slice(6, 8)} ${n.slice(8, 10)}`;
};

export default function Account({ loaderData }: Route.ComponentProps) {
  const me = useMe();
  const toast = useToast();
  const navigate = useNavigate();
  const revalidator = useRevalidator();
  const { profile } = loaderData;
  // The layout's alerts (outlet context): one poller and one mute preference for the whole admin.
  const alerts = useOutletContext<ReturnType<typeof useOrderAlerts>>();

  const [info, setInfo] = useState({ name: profile.name, phone: localPhone(profile.phone), email: profile.email ?? "" });
  const [infoError, setInfoError] = useState<string | null>(null);
  const [infoBusy, setInfoBusy] = useState(false);

  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const saveInfo = async (e: FormEvent) => {
    e.preventDefault();
    setInfoBusy(true);
    setInfoError(null);
    try {
      const saved = await auth.saveProfile({ name: info.name.trim(), phone: info.phone.trim(), email: info.email.trim() });
      setInfo({ name: saved.name, phone: localPhone(saved.phone), email: saved.email ?? "" });
      toast("success", "Informations enregistrées.");
      // The sidebar shows the name from the admin layout loader.
      revalidator.revalidate();
    } catch (err) {
      const e2 = toApiError(err);
      setInfoError(e2.details?.map((d) => d.message).join(" · ") || e2.message);
    } finally {
      setInfoBusy(false);
    }
  };

  const change = async (e: FormEvent) => {
    e.preventDefault();
    if (next !== confirm) return setError("Les deux nouveaux mots de passe ne correspondent pas.");
    setBusy(true);
    setError(null);
    try {
      await auth.changePassword(current, next);
      setCurrent(""); setNext(""); setConfirm("");
      toast("success", "Mot de passe modifié. Vos autres appareils ont été déconnectés.");
    } catch (err) {
      const e2 = toApiError(err);
      setError(e2.details?.[0]?.message ?? e2.message);
    } finally {
      setBusy(false);
    }
  };

  const logoutAll = async () => {
    await auth.logoutAll();
    navigate("/admin/connexion");
  };

  return (
    <div className="max-w-2xl">
      <PageHeader title="Mon compte" description={<>Identifiant de connexion <strong className="num">{me.username}</strong> · {ROLES[me.role]}</>} />
      <div className="grid gap-6">
        <Panel title="Mes informations" description="Votre identifiant et votre rôle ne peuvent être changés que par un autre administrateur.">
          <form onSubmit={saveInfo} className="grid gap-4">
            {infoError && <ErrorNote>{infoError}</ErrorNote>}
            <Field label="Nom complet" required>{(id) => <Input id={id} autoComplete="name" value={info.name} onChange={(e) => setInfo({ ...info, name: e.target.value })} />}</Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Téléphone" hint="Mobile : 05, 06 ou 07. Optionnel.">
                {(id, d) => <Input id={id} aria-describedby={d} type="tel" inputMode="tel" autoComplete="tel" className="num" value={info.phone} onChange={(e) => setInfo({ ...info, phone: e.target.value })} />}
              </Field>
              <Field label="Email" hint="Optionnel, pour information.">
                {(id, d) => <Input id={id} aria-describedby={d} type="email" autoComplete="email" value={info.email} onChange={(e) => setInfo({ ...info, email: e.target.value })} />}
              </Field>
            </div>
            <div><Button type="submit" variant="primary" busy={infoBusy} disabled={!info.name.trim()}>Enregistrer</Button></div>
          </form>
        </Panel>
        <Panel title="Changer le mot de passe" description="12 caractères minimum, avec des lettres et des chiffres.">
          <form onSubmit={change} className="grid gap-4">
            {error && <ErrorNote>{error}</ErrorNote>}
            <input type="text" autoComplete="username" value={me.username} readOnly hidden />
            <Field label="Mot de passe actuel">{(id) => <Input id={id} type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />}</Field>
            <Field label="Nouveau mot de passe">{(id) => <Input id={id} type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />}</Field>
            <Field label="Confirmer le nouveau mot de passe">{(id) => <Input id={id} type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />}</Field>
            <div><Button type="submit" variant="primary" busy={busy} disabled={!current || next.length < 12}>Modifier le mot de passe</Button></div>
          </form>
        </Panel>
        {me.permissions.includes("orders:read") && (
          <Panel title="Alertes" description="Réglage propre à ce navigateur.">
            <Switch
              label="Son des nouvelles commandes"
              hint="Deux notes douces quand une commande arrive sur le site."
              checked={!alerts.muted}
              onChange={alerts.toggleMute}
            />
          </Panel>
        )}
        <TwoFactorPanel username={me.username} enabledAt={profile.totpEnabledAt} onChange={() => revalidator.revalidate()} />
        <Panel title="Sessions" description="Déconnecte ce navigateur et tous vos autres appareils (téléphone, caisse…).">
          <Button variant="danger" onClick={logoutAll}>Se déconnecter partout</Button>
        </Panel>
      </div>
    </div>
  );
}
