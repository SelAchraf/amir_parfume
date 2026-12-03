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
  return <div className="bg-papier min-h-svh" />;
}

const safeNext = (s: string | null) => (s && s.startsWith("/admin") && !s.startsWith("//") ? s : "/admin");

export default function Login() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Second step, only for accounts with 2FA on (D-049): the password stays in memory for the retry.
  const [needsCode, setNeedsCode] = useState(false);
  const [code, setCode] = useState("");

  const restart = () => {
    setNeedsCode(false);
    setCode("");
    setPassword("");
    setError(null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await auth.login(username.trim(), password, needsCode ? code.replace(/\s/g, "") : undefined);
      navigate(safeNext(params.get("suite")), { replace: true });
    } catch (err) {
      const apiErr = toApiError(err);
      if (apiErr.code === "TOTP_REQUIRED") {
        setNeedsCode(true);
      } else if (apiErr.code === "TOTP_INVALID") {
        setError(apiErr.message);
        setCode("");
      } else {
        // Wrong password, lockout or rate limit: back to the first step.
        restart();
        setError(apiErr.status === 429 ? "Trop de tentatives. Patientez 15 minutes avant de réessayer." : apiErr.message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-papier relative isolate grid min-h-svh place-items-center px-4 py-12">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
        style={{ background: "radial-gradient(50% 40% at 50% 18%, var(--color-nacre), transparent 72%)" }}
      />
      <div className="w-full max-w-sm">
        <img src="/brand/logo-horizontal-light.svg" alt="Amir Parfume" width={185} height={68} className="mx-auto mb-8 h-16 w-auto" />
        <form onSubmit={submit} className="admin bg-nacre border-trait grid gap-4 rounded-xs border p-6" noValidate>
          <h1 className="font-display opsz-24 text-2xl">{needsCode ? "Validation en deux étapes" : "Administration"}</h1>
          {error && <ErrorNote>{error}</ErrorNote>}
          {needsCode ? (
            <>
              <p className="text-encre-2 text-sm text-pretty">
                Ouvrez votre application d’authentification et saisissez le code à 6 chiffres affiché pour Amir Parfume.
              </p>
              <Field label="Code de vérification">
                {(id) => (
                  <Input
                    id={id}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9 ]*"
                    maxLength={7}
                    className="num text-center text-lg tracking-[0.3em]"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ""))}
                    autoFocus
                  />
                )}
              </Field>
              <Button type="submit" variant="primary" busy={busy} disabled={code.replace(/\s/g, "").length !== 6} className="mt-2 w-full">
                Valider
              </Button>
              <button type="button" onClick={restart} className="text-encre-2 hover:text-encre justify-self-start text-sm underline-offset-4 hover:underline">
                Changer d’identifiant
              </button>
              <p className="text-encre-2 text-xs text-pretty">Téléphone perdu ? Un administrateur peut désactiver la validation en deux étapes de votre compte.</p>
            </>
          ) : (
            <>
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
            </>
          )}
        </form>
      </div>
    </div>
  );
}
