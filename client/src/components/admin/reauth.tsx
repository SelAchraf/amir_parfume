import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { auth, setReauth, toApiError } from "~/services/admin";
import { useAdminI18n } from "./i18n";
import { errorTextOf } from "./form-errors";
import { Button, ErrorNote, Field, Input } from "./ui";
import { useModalLayer } from "./use-modal-layer";

/**
 * Sign in again without leaving the screen (forms audit FM24). Mounted once in the admin layout: when a save
 * meets an expired session, the dialog opens over the form, and the save goes through once signed in.
 * Cancelling leaves the form as it is, with the usual « session expirée » message.
 */
export function ReauthProvider({ username }: { username: string }) {
  const [pending, setPending] = useState<((ok: boolean) => void) | null>(null);
  const waiting = useRef<Promise<boolean> | null>(null);
  useEffect(() => {
    setReauth(() => {
      // Several writes failing together share one dialog.
      waiting.current ??= new Promise<boolean>((resolve) => setPending(() => resolve)).finally(() => { waiting.current = null; });
      return waiting.current;
    });
    return () => setReauth(null);
  }, []);
  if (!pending) return null;
  const done = (ok: boolean) => { pending(ok); setPending(null); };
  return <ReauthDialog username={username} onDone={done} />;
}

function ReauthDialog({ username, onDone }: { username: string; onDone: (ok: boolean) => void }) {
  const { t } = useAdminI18n();
  const ref = useRef<HTMLDialogElement>(null);
  useModalLayer(ref, () => onDone(false));
  const id = useId();
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [needsCode, setNeedsCode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await auth.login(username, password, needsCode ? code.replace(/\s/g, "") : undefined);
      onDone(true);
    } catch (err) {
      const apiErr = toApiError(err);
      if (apiErr.code === "TOTP_REQUIRED") setNeedsCode(true);
      else setError(apiErr.status === 429 ? t("totp.tooMany") : errorTextOf(apiErr));
    } finally {
      setBusy(false);
    }
  };
  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-t`}
      aria-describedby={`${id}-b`}
      className="admin bg-nacre text-encre border-trait m-auto w-[min(400px,calc(100vw-2rem))] max-w-none rounded-xs border p-0 shadow-[0_16px_48px_color-mix(in_oklab,var(--color-prune)_22%,transparent)] backdrop:bg-prune/40"
    >
      <form onSubmit={submit} noValidate className="grid gap-4 px-6 pt-5 pb-5">
        <div className="grid gap-1.5">
          <h2 id={`${id}-t`} className="text-[17px] leading-snug font-bold">{t("reauth.title")}</h2>
          <p id={`${id}-b`} className="text-encre-2 text-sm text-pretty">{t("reauth.body", { username, interpolation: { escapeValue: false } })}</p>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        {needsCode ? (
          <Field label={t("login.code")} required>
            {(fid) => <Input id={fid} inputMode="numeric" autoComplete="one-time-code" dir="ltr" maxLength={7} className="num text-center tracking-[0.3em]" value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ""))} autoFocus />}
          </Field>
        ) : (
          <Field label={t("login.password")} required>
            {(fid) => <Input id={fid} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />}
          </Field>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={() => onDone(false)}>{t("common.cancel")}</Button>
          <Button type="submit" variant="primary" busy={busy}>{t("reauth.submit")}</Button>
        </div>
      </form>
    </dialog>
  );
}
