import { useState, type FormEvent } from "react";
import { redirect, useNavigate, useRevalidator, useSearchParams } from "react-router";
import type { Route } from "./+types/login";
import { auth, toApiError } from "~/services/admin";
import { Button, ErrorNote, Field, Input } from "~/components/admin/ui";
import { RequiredNote } from "~/components/ui/required-mark";
import { AdminIcon } from "~/components/admin/icons";
import { errorTextOf } from "~/components/admin/form-errors";
import { AdminI18nProvider, adminInstance, adminT, loadAdminI18n, useAdminI18n } from "~/components/admin/i18n";

export const meta: Route.MetaFunction = () => [{ title: `${adminT("login.title")} — Amir Parfume` }, { name: "robots", content: "noindex,nofollow" }];

/** Already signed in → straight to the admin. */
export async function clientLoader() {
  try {
    await auth.me();
  } catch {
    await loadAdminI18n();
    return null;
  }
  throw redirect("/admin");
}
export function HydrateFallback() {
  return <div className="bg-papier min-h-svh" />;
}

const safeNext = (s: string | null) => (s && s.startsWith("/admin") && !s.startsWith("//") ? s : "/admin");

export default function Login() {
  const [inst] = useState(() => adminInstance());
  return (
    <AdminI18nProvider i18n={inst}>
      <LoginForm />
    </AdminI18nProvider>
  );
}

function LoginForm() {
  const { t, locale, setLocale } = useAdminI18n();
  const revalidator = useRevalidator();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Second step, only for accounts with 2FA on (D-049): the password stays in memory for the retry.
  const [needsCode, setNeedsCode] = useState(false);
  const [code, setCode] = useState("");
  // Pressing with a field missing names it (D-092, a11y audit A15) instead of a button that does nothing.
  const [missing, setMissing] = useState<{ username?: boolean; password?: boolean; code?: boolean }>({});

  const restart = () => {
    setNeedsCode(false);
    setCode("");
    setPassword("");
    setError(null);
    setMissing({});
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const gaps = needsCode ? { code: code.replace(/\s/g, "").length !== 6 } : { username: !username.trim(), password: !password };
    setMissing(gaps);
    if (Object.values(gaps).some(Boolean)) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>("form [aria-invalid=true]")?.focus());
      return;
    }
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
        setError(errorTextOf(apiErr));
        setCode("");
      } else {
        // Wrong password, lockout or rate limit: back to the first step.
        restart();
        setError(apiErr.status === 429 ? t("totp.tooMany") : errorTextOf(apiErr));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-papier relative isolate grid min-h-svh place-items-center px-4 py-12" dir={locale === "ar" ? "rtl" : "ltr"} lang={locale === "ar" ? "ar-DZ" : "fr-DZ"}>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
        style={{ background: "radial-gradient(50% 40% at 50% 18%, var(--color-nacre), transparent 72%)" }}
      />
      <main className="w-full max-w-sm">
        <img src="/brand/logo-horizontal-light.svg" alt="Amir Parfume" width={185} height={68} className="mx-auto mb-8 h-16 w-auto" />
        <form onSubmit={submit} className="admin bg-nacre border-trait grid gap-4 rounded-xs border p-6" noValidate>
          <h1 className="font-display opsz-24 text-2xl">{needsCode ? t("totp.title") : t("shell.title")}</h1>
          {error && <ErrorNote>{error}</ErrorNote>}
          <RequiredNote className="text-encre-2 -mt-2 text-xs">{t("common.requiredNote")}</RequiredNote>
          {needsCode ? (
            <>
              <p className="text-encre-2 text-sm text-pretty">{t("login.codeIntro")}</p>
              <Field label={t("login.code")} required error={missing.code ? t("login.codeMissing") : undefined}>
                {(id) => (
                  <Input
                    id={id}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9 ]*"
                    dir="ltr"
                    maxLength={7}
                    className="num text-center text-lg tracking-[0.3em]"
                    required
                    value={code}
                    onChange={(e) => { setCode(e.target.value.replace(/[^\d ]/g, "")); setMissing({}); }}
                    autoFocus
                  />
                )}
              </Field>
              <Button type="submit" variant="primary" busy={busy} className="mt-2 w-full">
                {t("login.verify")}
              </Button>
              <button type="button" onClick={restart} className="text-encre-2 hover:text-encre justify-self-start text-sm underline-offset-4 hover:underline">
                {t("login.changeUser")}
              </button>
              <p className="text-encre-2 text-xs text-pretty">{t("login.lostPhone")}</p>
            </>
          ) : (
            <>
              <Field label={t("users.col.username")} required error={missing.username ? t("errors.REQUIRED") : undefined}>
                {(id) => (
                  <Input
                    id={id}
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    dir="ltr"
                    required
                    value={username}
                    onChange={(e) => { setUsername(e.target.value); setMissing((m) => ({ ...m, username: false })); }}
                    autoFocus
                  />
                )}
              </Field>
              <Field label={t("login.password")} required error={missing.password ? t("errors.REQUIRED") : undefined}>
                {(id) => <Input id={id} type="password" autoComplete="current-password" required value={password} onChange={(e) => { setPassword(e.target.value); setMissing((m) => ({ ...m, password: false })); }} />}
              </Field>
              <Button type="submit" variant="primary" busy={busy} className="mt-2 w-full">
                {t("login.submit")}
              </Button>
              <p className="text-encre-2 text-xs text-pretty">{t("login.forgot")}</p>
            </>
          )}
        </form>
        <button
          type="button"
          onClick={async () => {
            await setLocale(locale === "ar" ? "fr" : "ar");
            void revalidator.revalidate();
          }}
          className="text-encre-2 hover:text-encre mx-auto mt-5 flex min-h-10 items-center gap-2 text-sm"
        >
          <AdminIcon name="translate" className="size-4.5" />
          <span lang={t("shell.switchToLang")}>{t("shell.switchTo")}</span>
          <span className="sr-only"> — {t("shell.switchLabel")}</span>
        </button>
      </main>
    </div>
  );
}
