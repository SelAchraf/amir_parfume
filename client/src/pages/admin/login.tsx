import { useState, type FormEvent } from "react";
import { redirect, useNavigate, useSearchParams } from "react-router";
import type { Route } from "./+types/login";
import { auth, toApiError } from "~/services/admin";
import { Button, ErrorNote, Field, Input } from "~/components/admin/ui";

export const meta: Route.MetaFunction = () => [{ title: "Connexion — Amir Parfume" }, { name: "robots", content: "noindex,nofollow" }];

/** Already signed in → straight to the admin. */
export async function clientLoader() {
  try {
    await auth.me();
  } catch {
    return null;
  }
  throw redirect("/admin");
}
export function HydrateFallback() {
  return <div className="bg-noir min-h-svh" />;
}

const safeNext = (s: string | null) => (s && s.startsWith("/admin") && !s.startsWith("//") ? s : "/admin");

export default function Login() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await auth.login(username.trim(), password);
      navigate(safeNext(params.get("suite")), { replace: true });
    } catch (err) {
      const apiErr = toApiError(err);
      setError(apiErr.status === 429 ? "Trop de tentatives. Patientez 15 minutes avant de réessayer." : apiErr.message);
      setPassword("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-noir relative isolate grid min-h-svh place-items-center px-4 py-12">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
        style={{ background: "radial-gradient(40% 36% at 50% 22%, rgb(245 242 236 / 0.08), transparent 70%)" }}
      />
      <div className="w-full max-w-sm">
        <img src="/brand/logo-horizontal-dark.svg" alt="Amir Parfume" width={185} height={68} className="mx-auto mb-8 h-16 w-auto" />
        <form onSubmit={submit} className="admin border-ligne grid gap-4 rounded-xs border p-6" noValidate>
          <h1 className="font-display opsz-24 text-2xl">Administration</h1>
          {error && <ErrorNote>{error}</ErrorNote>}
          <Field label="Identifiant">
            {(id) => (
              <Input
                id={id}
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoFocus
              />
            )}
          </Field>
          <Field label="Mot de passe">
            {(id) => <Input id={id} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />}
          </Field>
          <Button type="submit" variant="primary" busy={busy} disabled={!username || !password} className="mt-2 w-full">
            Se connecter
          </Button>
          <p className="text-encre-2 text-xs text-pretty">Mot de passe oublié ? Demandez à un administrateur de le réinitialiser.</p>
        </form>
      </div>
    </div>
  );
}
