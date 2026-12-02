import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { auth, toApiError } from "~/services/admin";
import { Button, ErrorNote, Field, Input, PageHeader, Panel, useToast } from "~/components/admin/ui";
import { ROLES } from "~/components/admin/labels";
import { useMe } from "./layout";

export default function Account() {
  const me = useMe();
  const toast = useToast();
  const navigate = useNavigate();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
      <PageHeader title="Mon compte" description={`${me.email} · ${ROLES[me.role]}`} />
      <div className="grid gap-6">
        <Panel title="Changer le mot de passe" description="12 caractères minimum, avec des lettres et des chiffres.">
          <form onSubmit={change} className="grid gap-4">
            {error && <ErrorNote>{error}</ErrorNote>}
            <Field label="Mot de passe actuel">{(id) => <Input id={id} type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />}</Field>
            <Field label="Nouveau mot de passe">{(id) => <Input id={id} type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />}</Field>
            <Field label="Confirmer le nouveau mot de passe">{(id) => <Input id={id} type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />}</Field>
            <div><Button type="submit" variant="primary" busy={busy} disabled={!current || next.length < 12}>Modifier le mot de passe</Button></div>
          </form>
        </Panel>
        <Panel title="Sessions" description="Déconnecte ce navigateur et tous vos autres appareils (téléphone, caisse…).">
          <Button variant="danger" onClick={logoutAll}>Se déconnecter partout</Button>
        </Panel>
      </div>
    </div>
  );
}
