import { useState } from "react";
import { useRevalidator } from "react-router";
import type { Route } from "./+types/users";
import { toApiError, users } from "~/services/admin";
import type { Role, StaffUser } from "~/types/admin";
import { Badge, Button, ErrorNote, Field, Input, PageHeader, Select, Sheet, useToast } from "~/components/admin/ui";
import { ROLES, formatDateTime } from "~/components/admin/labels";
import { useCan, useMe } from "./layout";

export async function clientLoader() {
  const [items, audit] = await Promise.all([users.list(), users.audit({ entity: "User", pageSize: 15 })]);
  return { items, audit: audit.items };
}

const manageable = (actor: Role, target: Role) => actor === "SUPER_ADMIN" || (actor === "ADMIN" && target !== "SUPER_ADMIN");

const ACTIONS: Record<string, string> = {
  "user.create": "a créé un compte",
  "user.update": "a modifié un compte",
  "user.reset_password": "a réinitialisé un mot de passe",
  "auth.locked": "compte bloqué après 5 essais",
  "auth.login": "s’est connecté",
  "auth.password_changed": "a changé son mot de passe",
  "owner.recover": "récupération propriétaire (serveur)",
};

export default function Users({ loaderData }: Route.ComponentProps) {
  const me = useMe();
  const writable = useCan()("users:write");
  const toast = useToast();
  const revalidator = useRevalidator();
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({ email: "", name: "", role: "VENDEUR" as Role, password: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [temp, setTemp] = useState<{ name: string; password: string } | null>(null);
  const [now] = useState(() => Date.now());
  const roles = (Object.keys(ROLES) as Role[]).filter((r) => manageable(me.role, r));

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      await users.create({ ...draft, email: draft.email.trim(), name: draft.name.trim() });
      toast("success", "Compte créé. Communiquez le mot de passe en main propre.");
      setCreating(false);
      setDraft({ email: "", name: "", role: "VENDEUR", password: "" });
      revalidator.revalidate();
    } catch (err) {
      const e = toApiError(err);
      setError(e.details?.map((d) => d.message).join(" · ") || e.message);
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
      setTemp({ name: u.name, password: temporaryPassword });
      revalidator.revalidate();
    } catch (err) {
      toast("error", toApiError(err).message);
    }
  };

  return (
    <div>
      <PageHeader
        title="Utilisateurs"
        description="Comptes de l’équipe. Un vendeur accède à la caisse, aux commandes et au catalogue en lecture seule."
        actions={writable && <Button variant="primary" onClick={() => { setError(null); setCreating(true); }}>Nouveau compte</Button>}
      />

      {temp && (
        <div role="status" className="border-or-fonce/40 bg-avis-fond mb-4 grid gap-1 rounded-xs border px-4 py-3 text-sm">
          <p>Mot de passe temporaire de <strong>{temp.name}</strong>, affiché une seule fois :</p>
          <p className="num text-base font-bold select-all">{temp.password}</p>
          <p className="text-encre-2 text-xs">Transmettez-le de vive voix ; la personne le change ensuite dans « Mon compte ».</p>
          <div><Button size="sm" variant="ghost" onClick={() => setTemp(null)}>J’ai noté le mot de passe</Button></div>
        </div>
      )}

      <div className="border-trait bg-blanc mb-8 overflow-x-auto rounded-xs border">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="border-trait text-encre-2 border-b text-[12px]">
            <tr>
              <th className="px-3 py-2.5 text-start font-semibold">Nom</th>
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
              return (
                <tr key={u.id} className={u.isActive ? "" : "text-encre-2"}>
                  <td className="px-3 py-2.5">
                    <span className="font-semibold">{u.name}</span>
                    {u.id === me.id && <span className="text-encre-2"> (vous)</span>}
                    <span className="text-encre-2 block text-xs">{u.email}</span>
                  </td>
                  <td className="px-3 py-2.5">
                    {canEdit ? (
                      <Select aria-label={`Rôle de ${u.name}`} value={u.role} className="h-8 w-40 text-[13px]" onChange={(e) => patch(u, { role: e.target.value as Role }, "Rôle modifié.")}>
                        {roles.map((r) => <option key={r} value={r}>{ROLES[r]}</option>)}
                      </Select>
                    ) : (
                      ROLES[u.role]
                    )}
                  </td>
                  <td className="text-encre-2 px-3 py-2.5 text-xs">{formatDateTime(u.lastLoginAt)}</td>
                  <td className="px-3 py-2.5">
                    {!u.isActive ? <Badge>Désactivé</Badge> : locked ? <Badge tone="danger">Bloqué 15 min</Badge> : <Badge tone="success">Actif</Badge>}
                  </td>
                  <td className="px-3 py-2.5 text-end">
                    {canEdit && (
                      <span className="inline-flex gap-1">
                        <Button size="sm" variant="ghost" onClick={() => reset(u)}>Réinitialiser le mot de passe</Button>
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

      <h2 className="mb-3 text-[15px] font-bold">Activité récente sur les comptes</h2>
      <ul className="border-trait bg-blanc divide-trait divide-y rounded-xs border text-sm">
        {loaderData.audit.length === 0 && <li className="text-encre-2 px-4 py-4">Aucune activité.</li>}
        {loaderData.audit.map((a) => (
          <li key={a.id} className="flex flex-wrap justify-between gap-2 px-4 py-2.5">
            <span><strong>{a.user?.name ?? "Système"}</strong> {ACTIONS[a.action] ?? a.action}</span>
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
          <Field label="Nom" required>{(id) => <Input id={id} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />}</Field>
          <Field label="Email" required>{(id) => <Input id={id} type="email" autoComplete="off" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} />}</Field>
          <Field label="Rôle">{(id) => <Select id={id} value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value as Role })}>{roles.map((r) => <option key={r} value={r}>{ROLES[r]}</option>)}</Select>}</Field>
          <Field label="Mot de passe initial" hint="12 caractères minimum, lettres et chiffres. La personne pourra le changer.">
            {(id, d) => <Input id={id} aria-describedby={d} type="text" autoComplete="new-password" className="num" value={draft.password} onChange={(e) => setDraft({ ...draft, password: e.target.value })} />}
          </Field>
        </div>
      </Sheet>
    </div>
  );
}
