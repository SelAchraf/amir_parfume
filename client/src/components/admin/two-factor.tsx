import { useEffect, useState, type FormEvent } from "react";
import { auth, toApiError } from "~/services/admin";
import { formatDateTime } from "./labels";
import { Badge, Button, ErrorNote, Field, Input, Panel, useToast } from "./ui";

/**
 * Optional TOTP 2FA (D-049). Off → (password) → key shown as QR + text → first code → on.
 * Turning it off asks for the password and a current code.
 */
export function TwoFactorPanel({ username, enabledAt, onChange }: { username: string; enabledAt: string | null; onChange: () => void }) {
  const toast = useToast();
  const [stage, setStage] = useState<"idle" | "password" | "scan" | "disable">("idle");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setStage("idle");
    setPassword("");
    setCode("");
    setSetup(null);
    setError(null);
  };

  const run = async (e: FormEvent, action: () => Promise<void>) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      const e2 = toApiError(err);
      setError(e2.status === 429 ? "Trop de tentatives. Patientez 15 minutes avant de réessayer." : (e2.details?.[0]?.message ?? e2.message));
      setCode("");
    } finally {
      setBusy(false);
    }
  };

  const digits = code.replace(/\s/g, "");
  const codeField = (
    <Field label="Code à 6 chiffres">
      {(id) => (
        <Input
          id={id}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={7}
          className="num w-40 tracking-[0.2em]"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ""))}
        />
      )}
    </Field>
  );
  const passwordField = (
    <>
      <input type="text" autoComplete="username" value={username} readOnly hidden />
      <Field label="Confirmez avec votre mot de passe">{(id) => <Input id={id} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
    </>
  );

  return (
    <Panel
      title="Validation en deux étapes"
      description="Optionnelle. À la connexion, en plus du mot de passe, un code à 6 chiffres affiché par une application sur votre téléphone (Google Authenticator, Microsoft Authenticator, 2FAS…)."
    >
      <div className="grid gap-4">
        <p className="flex flex-wrap items-center gap-2 text-sm">
          {enabledAt ? (
            <>
              <Badge tone="success">Activée</Badge>
              <span className="text-encre-2">depuis le {formatDateTime(enabledAt)}</span>
            </>
          ) : (
            <Badge>Désactivée</Badge>
          )}
        </p>
        {error && <ErrorNote>{error}</ErrorNote>}

        {stage === "idle" && (
          <div>
            {enabledAt ? (
              <Button variant="danger" onClick={() => setStage("disable")}>Désactiver</Button>
            ) : (
              <Button variant="primary" onClick={() => setStage("password")}>Activer</Button>
            )}
          </div>
        )}

        {stage === "password" && (
          <form
            className="grid gap-4"
            onSubmit={(e) =>
              run(e, async () => {
                setSetup(await auth.totpSetup(password));
                setPassword("");
                setStage("scan");
              })
            }
          >
            {passwordField}
            <div className="flex gap-2">
              <Button type="submit" variant="primary" busy={busy} disabled={!password}>Continuer</Button>
              <Button onClick={reset}>Annuler</Button>
            </div>
          </form>
        )}

        {stage === "scan" && setup && (
          <form
            className="grid gap-4"
            onSubmit={(e) =>
              run(e, async () => {
                await auth.totpEnable(digits);
                toast("success", "Validation en deux étapes activée.");
                reset();
                onChange();
              })
            }
          >
            <ol className="grid list-decimal gap-1 ps-5 text-sm">
              <li>Dans l’application, ajoutez un compte et scannez ce code.</li>
              <li>Saisissez ensuite le code à 6 chiffres qu’elle affiche.</li>
            </ol>
            <div className="flex flex-wrap items-start gap-5">
              <QrCode value={setup.uri} label="QR code de la clé, pour l’application d’authentification" />
              <div className="grid min-w-0 gap-1 text-sm">
                <p className="text-encre-2">Impossible de scanner ? Saisissez cette clé :</p>
                <p dir="ltr" className="num bg-papier rounded-xs px-2 py-1.5 font-semibold tracking-wider break-all select-all">
                  {setup.secret.replace(/(.{4})/g, "$1 ").trim()}
                </p>
                <p className="text-encre-2 text-xs">Type : basé sur l’heure. Ne partagez ni ce code ni cette clé.</p>
              </div>
            </div>
            {codeField}
            <div className="flex gap-2">
              <Button type="submit" variant="primary" busy={busy} disabled={digits.length !== 6}>Activer</Button>
              <Button onClick={reset}>Annuler</Button>
            </div>
          </form>
        )}

        {stage === "disable" && (
          <form
            className="grid gap-4"
            onSubmit={(e) =>
              run(e, async () => {
                await auth.totpDisable(password, digits);
                toast("success", "Validation en deux étapes désactivée.");
                reset();
                onChange();
              })
            }
          >
            {passwordField}
            {codeField}
            <div className="flex gap-2">
              <Button type="submit" variant="danger" busy={busy} disabled={!password || digits.length !== 6}>Désactiver</Button>
              <Button onClick={reset}>Annuler</Button>
            </div>
          </form>
        )}
      </div>
    </Panel>
  );
}

/** QR code drawn as one SVG path (dark modules), with the 4-module quiet zone scanners need. */
function QrCode({ value, label }: { value: string; label: string }) {
  const [path, setPath] = useState<{ d: string; size: number } | null>(null);
  useEffect(() => {
    let live = true;
    void import("qrcode-generator").then(({ default: qrcode }) => {
      const qr = qrcode(0, "M");
      qr.addData(value);
      qr.make();
      const n = qr.getModuleCount();
      let d = "";
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + 4} ${r + 4}h1v1h-1z`;
      if (live) setPath({ d, size: n + 8 });
    });
    return () => {
      live = false;
    };
  }, [value]);
  return (
    <div className="border-trait size-44 shrink-0 rounded-xs border bg-white p-1">
      {path && (
        <svg role="img" aria-label={label} viewBox={`0 0 ${path.size} ${path.size}`} className="size-full" shapeRendering="crispEdges">
          <path d={path.d} fill="#000" />
        </svg>
      )}
    </div>
  );
}
