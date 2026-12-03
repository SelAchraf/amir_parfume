import { useState } from "react";
import { Link, useRevalidator } from "react-router";
import type { Route } from "./+types/users";
import { toApiError, users } from "~/services/admin";
import type { Role, StaffUser } from "~/types/admin";
import { Badge, Button, ErrorNote, Field, Input, PageHeader, Select, Sheet, useToast } from "~/components/admin/ui";
import { ROLES, auditActionLabel, formatDateTime } from "~/components/admin/labels";
import { useCan, useMe } from "./layout";

export async function clientLoader() {
  const [items, audit] = await Promise.all([users.list(), users.audit({ entity: "User", pageSize: 15 })]);
  return { items, audit: audit.items };
}

const manageable = (actor: Role, target: Role) => actor === "SUPER_ADMIN" || (actor === "ADMIN" && target !== "SUPER_ADMIN");

/** +213661234567 → 0661 23 45 67 */
const displayPhone = (e164: string | null) => {
  if (!e164) return null;
  const n = `0${e164.replace(/^\+213/, "")}`;
  return `${n.slice(0, 4)} ${n.slice(4, 6)} ${n.slice(6, 8)} ${n.slice(8, 10)}`;
};


type Draft = { username: string; name: string; phone: string; email: string; role: Role; password: string };
const blank: Draft = { username: "", name: "", phone: "", email: "", role: "VENDEUR", password: "" };
type Details = { id: string; username: string; name: string; phone: string; email: string };

export default function Users({ loaderData }: Route.ComponentProps) {
  const me = useMe();
  const writable = useCan()("users:write");
  const toast = useToast();
  const revalidator = useRevalidator();
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<Draft>(blank);
  const [details, setDetails] = useState<Details | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [temp, setTemp] = useState<{ name: string; username: string; password: string } | null>(null);
  const [now] = useState(() => Date.now());
  const roles = (Object.keys(ROLES) as Role[]).filter((r) => manageable(me.role, r));

  const explain = (err: unknown) => {
    const e = toApiError(err);
    setError(e.details?.map((d) => d.message).join(" · ") || e.message);
  };

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      await users.create({ ...draft, username: draft.username.trim(), name: draft.name.trim(), email: draft.email.trim(), phone: draft.phone.trim() });
      toast("success", `Compte « ${draft.username.trim().toLowerCase()} » créé. Communiquez le mot de passe en main propre.`);
      setCreating(false);
      setDraft(blank);
      revalidator.revalidate();
    } catch (err) {
      explain(err);
    } finally {
      setBusy(false);
    }
  };
  const saveDetails = async () => {
    if (!details) return;
    setBusy(true);
    setError(null);
    try {
      const { id, ...body } = details;
      await users.update(id, { ...body, username: body.username.trim(), name: body.name.trim(), email: body.email.trim(), phone: body.phone.trim() });
      toast("success", "Compte mis à jour.");
      setDetails(null);
      revalidator.revalidate();
    } catch (err) {
      explain(err);
    } finally {
      setBusy(false);
    }
  };
  const patch = async (u: StaffUser, body: Partial<StaffUser>, done: string) => {
    try {
      await users.update(u.id, body);
      toast("success", done);
      revalidator.revalidate();
    } catch (err) {
      toast("error", toApiError(err).message);
    }
  };
  const reset = async (u: StaffUser) => {
    if (!window.confirm(`Réinitialiser le mot de passe de ${u.name} ? Ses sessions seront fermées.`)) return;
    try {
      const { temporaryPassword } = await users.resetPassword(u.id);
      setTemp({ name: u.name, username: u.username, password: temporaryPassword });
      revalidator.revalidate();
    } catch (err) {
      toast("error", toApiError(err).message);
    }
  };

  const resetTotp = async (u: StaffUser) => {
    if (!window.confirm(`Désactiver la validation en deux étapes de ${u.name} ? À faire si son téléphone est perdu ; la personne pourra la réactiver dans « Mon compte ».`)) return;
    try {
      await users.resetTotp(u.id);
      toast("success", "Validation en deux étapes désactivée.");
      revalidator.revalidate();
    } catch (err) {
      toast("error", toApiError(err).message);
    }
  };

  return (
    <div>
      <PageHeader
        title="Utilisateurs"
        description="Comptes de l’équipe. Chacun se connecte avec son identifiant ; l’email et le téléphone servent seulement à le joindre."
        actions={writable && <Button variant="primary" onClick={() => { setError(null); setDraft(blank); setCreating(true); }}>Nouveau compte</Button>}
      />

      {temp && (
        <div role="status" className="border-avis/30 bg-avis-fond mb-4 grid gap-1 rounded-xs border px-4 py-3 text-sm">
          <p>Nouveau mot de passe temporaire de <strong>{temp.name}</strong> (identifiant <strong className="num">{temp.username}</strong>), affiché une seule fois :</p>
          <p className="num text-base font-bold select-all">{temp.password}</p>
          <p className="text-encre-2 text-xs">Transmettez-le de vive voix ; la personne le change ensuite dans « Mon compte ».</p>
          <div><Button size="sm" variant="ghost" onClick={() => setTemp(null)}>J’ai noté le mot de passe</Button></div>
        </div>
      )}

      <div className="border-trait bg-nacre mb-8 overflow-x-auto rounded-xs border">
        <table className="w-full min-w-225 text-sm">
          <thead className="border-trait text-encre-2 border-b text-xs">
            <tr>
              <th className="px-3 py-2.5 text-start font-semibold">Nom complet</th>
              <th className="px-3 py-2.5 text-start font-semibold">Identifiant</th>
              <th className="px-3 py-2.5 text-start font-semibold">Contact</th>
              <th className="px-3 py-2.5 text-start font-semibold">Rôle</th>
              <th className="px-3 py-2.5 text-start font-semibold">Dernière connexion</th>
              <th className="px-3 py-2.5 text-start font-semibold">État</th>
              <th className="px-3 py-2.5 text-end font-semibold"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-trait divide-y">
            {loaderData.items.map((u) => {
              const canEdit = writable && manageable(me.role, u.role) && u.id !== me.id;
              const locked = u.lockedUntil && new Date(u.lockedUntil).getTime() > now;
              const phone = displayPhone(u.phone);
              return (
                <tr key={u.id} className={u.isActive ? "" : "text-encre-2"}>
                  <td className="px-3 py-2.5">
                    <span className="font-semibold">{u.name}</span>
                    {u.id === me.id && <span className="text-encre-2"> (vous)</span>}
                  </td>
                  <td className="num px-3 py-2.5 whitespace-nowrap">{u.username}</td>
                  <td className="px-3 py-2.5 text-[13px]">
                    {phone && <a href={`tel:${u.phone}`} className="num block no-underline hover:underline">{phone}</a>}
                    {u.email && <a href={`mailto:${u.email}`} className="text-encre-2 block no-underline hover:underline">{u.email}</a>}
                    {!phone && !u.email && <span className="text-encre-2">—</span>}
                  </td>
                  <td className="px-3 py-2.5">
                    {canEdit ? (
                      <Select aria-label={`Rôle de ${u.name}`} value={u.role} className="h-8 w-36 text-[13px]" onChange={(e) => patch(u, { role: e.target.value as Role }, "Rôle modifié.")}>
                        {roles.map((r) => <option key={r} value={r}>{ROLES[r]}</option>)}
                      </Select>
                    ) : (
                      ROLES[u.role]
                    )}
                  </td>
                  <td className="text-encre-2 num px-3 py-2.5 text-xs whitespace-nowrap">{formatDateTime(u.lastLoginAt)}</td>
                  <td className="px-3 py-2.5">
                    <span className="inline-flex flex-wrap gap-1">
                      {!u.isActive ? <Badge>Désactivé</Badge> : locked ? <Badge tone="danger">Bloqué 15 min</Badge> : <Badge tone="success">Actif</Badge>}
                      {u.totpEnabledAt && <Badge>2 étapes</Badge>}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-end">
                    {canEdit && (
                      <span className="inline-flex flex-wrap justify-end gap-1">
                        <Button size="sm" variant="ghost" onClick={() => { setError(null); setDetails({ id: u.id, username: u.username, name: u.name, phone: phone ?? "", email: u.email ?? "" }); }}>Modifier</Button>
                        <Button size="sm" variant="ghost" onClick={() => reset(u)}>Nouveau mot de passe</Button>
                        {u.totpEnabledAt && <Button size="sm" variant="ghost" onClick={() => resetTotp(u)}>Retirer la 2FA</Button>}
                        <Button size="sm" variant={u.isActive ? "danger" : "secondary"} onClick={() => patch(u, { isActive: !u.isActive }, u.isActive ? "Compte désactivé." : "Compte réactivé.")}>
                          {u.isActive ? "Désactiver" : "Réactiver"}
                        </Button>
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h2 className="text-[15px] font-bold">Activité récente sur les comptes</h2>
        <Link to="/admin/activite" className="text-accent text-sm font-semibold">Tout le journal d’activité</Link>
      </div>
      <ul className="border-trait bg-nacre divide-trait divide-y rounded-xs border text-sm">
        {loaderData.audit.length === 0 && <li className="text-encre-2 px-4 py-4">Aucune activité.</li>}
        {loaderData.audit.map((a) => (
          <li key={a.id} className="flex flex-wrap justify-between gap-2 px-4 py-2.5">
            <span><strong>{a.user?.name ?? "Système"}</strong> {auditActionLabel(a.action)}</span>
            <span className="text-encre-2 text-xs">{formatDateTime(a.createdAt)}</span>
          </li>
        ))}
      </ul>

      <Sheet
        open={creating}
        onClose={() => setCreating(false)}
        title="Nouveau compte"
        footer={<><Button onClick={() => setCreating(false)}>Annuler</Button><Button variant="primary" busy={busy} onClick={create}>Créer le compte</Button></>}
      >
        <div className="grid gap-4">
          {error && <ErrorNote>{error}</ErrorNote>}
          <AccountFields value={draft} onChange={(v) => setDraft({ ...draft, ...v })} />
          <Field label="Rôle">{(id) => <Select id={id} value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value as Role })}>{roles.map((r) => <option key={r} value={r}>{ROLES[r]}</option>)}</Select>}</Field>
          <Field label="Mot de passe initial" required hint="12 caractères minimum, lettres et chiffres. La personne pourra le changer.">
            {(id, d) => <Input id={id} aria-describedby={d} type="text" autoComplete="new-password" className="num" value={draft.password} onChange={(e) => setDraft({ ...draft, password: e.target.value })} />}
          </Field>
        </div>
      </Sheet>

      <Sheet
        open={details !== null}
        onClose={() => setDetails(null)}
        title={details ? `Modifier « ${details.name} »` : ""}
        footer={<><Button onClick={() => setDetails(null)}>Annuler</Button><Button variant="primary" busy={busy} onClick={saveDetails}>Enregistrer</Button></>}
      >
        {details && (
          <div className="grid gap-4">
            {error && <ErrorNote>{error}</ErrorNote>}
            <AccountFields value={details} onChange={(v) => setDetails({ ...details, ...v })} usernameHint="Changer l’identifiant déconnecte la personne : elle se reconnecte avec le nouveau." />
          </div>
        )}
      </Sheet>
    </div>
  );
}

function AccountFields({
  value,
  onChange,
  usernameHint = "Sert à se connecter. 3 à 32 caractères : lettres, chiffres, point, tiret. Ex. karim.b",
}: {
  value: { username: string; name: string; phone: string; email: string };
  onChange: (v: Partial<{ username: string; name: string; phone: string; email: string }>) => void;
  usernameHint?: string;
}) {
  return (
    <>
      <Field label="Nom complet" required>{(id) => <Input id={id} autoComplete="off" value={value.name} onChange={(e) => onChange({ name: e.target.value })} />}</Field>
      <Field label="Identifiant de connexion" required hint={usernameHint}>
        {(id, d) => (
          <Input id={id} aria-describedby={d} className="num" autoComplete="off" autoCapitalize="none" spellCheck={false} value={value.username} onChange={(e) => onChange({ username: e.target.value.toLowerCase().replace(/\s/g, "") })} />
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Téléphone" hint="Mobile : 05, 06 ou 07. Optionnel.">
          {(id, d) => <Input id={id} aria-describedby={d} type="tel" inputMode="tel" className="num" autoComplete="off" placeholder="0661 23 45 67" value={value.phone} onChange={(e) => onChange({ phone: e.target.value })} />}
        </Field>
        <Field label="Email" hint="Optionnel, pour information.">
          {(id, d) => <Input id={id} aria-describedby={d} type="email" autoComplete="off" value={value.email} onChange={(e) => onChange({ email: e.target.value })} />}
        </Field>
      </div>
    </>
  );
}
