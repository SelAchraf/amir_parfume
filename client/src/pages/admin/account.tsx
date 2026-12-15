import { useState, type FormEvent, type ReactNode } from "react";
import { useBlocker, useNavigate, useOutletContext, useRevalidator, useSearchParams } from "react-router";
import type { Route } from "./+types/account";
import { auth, toApiError } from "~/services/admin";
import { useSingleKeys } from "~/components/admin/single-keys";
import { Button, ErrorNote, Field, Input, PageHeader, Panel, SectionTabs, Switch, sectionPanelProps, useLeaveGuard, useToast, type SectionTab, FieldErrors, useFieldErrors } from "~/components/admin/ui";
import type { useOrderAlerts } from "~/components/admin/order-alerts";
import { adminTitle, useAdminI18n } from "~/components/admin/i18n";
import { TwoFactorPanel } from "~/components/admin/two-factor";
import { useMe } from "./layout";
import { useDirty } from "~/components/admin/use-dirty";
import { summaryOf } from "~/components/admin/form-errors";

export const meta: Route.MetaFunction = () => adminTitle("account.title");

export async function clientLoader() {
  return { profile: await auth.profile() };
}

/** +213661234567 → 0661 23 45 67 */
const localPhone = (e164: string | null) => {
  if (!e164) return "";
  const n = `0${e164.replace(/^\+213/, "")}`;
  return `${n.slice(0, 4)} ${n.slice(4, 6)} ${n.slice(6, 8)} ${n.slice(8, 10)}`;
};

type AccountSection = "info" | "password" | "alerts" | "keys" | "totp" | "sessions";

export default function Account({ loaderData }: Route.ComponentProps) {
  const me = useMe();
  const toast = useToast();
  const { t } = useAdminI18n();
  const singleKeys = useSingleKeys();
  const navigate = useNavigate();
  const revalidator = useRevalidator();
  const { profile } = loaderData;
  const [params, setParams] = useSearchParams();
  const showAlerts = me.permissions.includes("orders:read");
  const tabs: SectionTab<AccountSection>[] = [
    { id: "info", label: t("account.info") },
    { id: "password", label: t("account.passwordTitle") },
    ...(showAlerts ? [{ id: "alerts" as const, label: t("account.alerts") }] : []),
    { id: "keys", label: t("account.keys") },
    { id: "totp", label: t("totp.title") },
    { id: "sessions", label: t("account.sessions") },
  ];
  // The open section lives in the URL (?section=); every panel stays mounted (only hidden), so
  // typing in one and switching tabs loses nothing.
  const active = tabs.find((x) => x.id === params.get("section"))?.id ?? "info";
  const select = (id: AccountSection) =>
    setParams(
      (p) => {
        p.set("section", id);
        return p;
      },
      { replace: true, preventScrollReset: true },
    );
  const section = (id: AccountSection, node: ReactNode) => (
    <div {...sectionPanelProps("account", id, active)} tabIndex={0} className="focus-visible:outline-offset-4">
      {node}
    </div>
  );
  // The layout's alerts (outlet context): one poller and one mute preference for the whole admin.
  const alerts = useOutletContext<ReturnType<typeof useOrderAlerts>>();

  // Login names are the super-admin's to change (server-enforced); others see theirs read-only.
  const canRename = me.role === "SUPER_ADMIN";
  const [info, setInfo] = useState({
    username: profile.username,
    name: profile.name,
    phone: localPhone(profile.phone),
    email: profile.email ?? "",
  });
  const [loadedInfo] = useState(info);
  const { dirty: infoDirty, commit: commitInfo } = useDirty(loadedInfo, info);
  const [infoError, setInfoError] = useState<string | null>(null);
  const fe = useFieldErrors();
  const [infoBusy, setInfoBusy] = useState(false);

  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Leaving with the profile or a password half typed asks first (forms audit FM20).
  const anyDirty = infoDirty || Boolean(current || next || confirm);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => anyDirty && currentLocation.pathname !== nextLocation.pathname);
  useLeaveGuard(blocker);
  const [busy, setBusy] = useState(false);

  const saveInfo = async (e: FormEvent) => {
    e.preventDefault();
    setInfoBusy(true);
    setInfoError(null); fe.clear();
    try {
      const saved = await auth.saveProfile({
        name: info.name.trim(),
        phone: info.phone.trim(),
        email: info.email.trim(),
        ...(canRename ? { username: info.username.trim() } : {}),
      });
      const next = { username: saved.username, name: saved.name, phone: localPhone(saved.phone), email: saved.email ?? "" };
      setInfo(next);
      commitInfo(next);
      toast("success", t("account.infoSaved"));
      // The sidebar and this page's header show the name and login from the admin layout loader.
      revalidator.revalidate();
    } catch (err) {
      const e2 = toApiError(err);
      fe.take(e2);
      setInfoError(summaryOf(e2));
    } finally {
      setInfoBusy(false);
    }
  };

  const change = async (e: FormEvent) => {
    e.preventDefault();
    if (next !== confirm) return setError(t("account.mismatch"));
    setBusy(true);
    setError(null); fe.clear();
    try {
      await auth.changePassword(current, next);
      setCurrent("");
      setNext("");
      setConfirm("");
      toast("success", t("account.passwordChanged"));
    } catch (err) {
      const e2 = toApiError(err);
      fe.take(e2);
      setError(summaryOf(e2));
    } finally {
      setBusy(false);
    }
  };

  const logoutAll = async () => {
    await auth.logoutAll();
    navigate("/admin/connexion");
  };

  return (
    <FieldErrors value={fe.fields}>
    <div>
      <PageHeader title={t("account.title")} />
      <div className="mb-6">
        <SectionTabs idBase="account" label={t("account.title")} tabs={tabs} active={active} onSelect={select} />
      </div>
      <div>
        {section("info", <Panel title={t("account.info")} description={t(canRename ? "account.infoHintSuper" : "account.infoHint")}>
          <form onSubmit={saveInfo} className="grid gap-4">
            {infoError && <ErrorNote>{infoError}</ErrorNote>}
            <div className="grid items-start gap-4 sm:grid-cols-2">
            <Field name="name" label={t("users.col.name")} required>
              {(id) => (
                <Input
                  id={id}
                  autoComplete="name"
                  value={info.name}
                  onChange={(e) => setInfo({ ...info, name: e.target.value })}
                />
              )}
            </Field>
            <Field name="username" label={t("users.username")} required={canRename} hint={t(canRename ? "account.usernameHint" : "users.usernameSuperOnly")}>
              {(id, d) => (
                <Input
                  id={id}
                  aria-describedby={d}
                  className="num"
                  dir="ltr"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  disabled={!canRename}
                  value={info.username}
                  onChange={(e) => setInfo({ ...info, username: e.target.value.toLowerCase().replace(/\s/g, "") })}
                />
              )}
            </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field name="phone" label={t("pos.phone")} hint={t("users.phoneHint")}>
                {(id, d) => (
                  <Input
                    id={id}
                    aria-describedby={d}
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    className="num"
                    dir="ltr"
                    value={info.phone}
                    onChange={(e) => setInfo({ ...info, phone: e.target.value })}
                  />
                )}
              </Field>
              <Field name="email" label={t("users.email")} hint={t("users.emailHint")}>
                {(id, d) => (
                  <Input
                    id={id}
                    aria-describedby={d}
                    type="email"
                    dir="ltr"
                    autoComplete="email"
                    value={info.email}
                    onChange={(e) => setInfo({ ...info, email: e.target.value })}
                  />
                )}
              </Field>
            </div>
            <div>
              <Button
                type="submit"
                variant="primary"
                busy={infoBusy}
                pristine={!infoDirty}
                disabled={!info.name.trim() || (canRename && info.username.trim().length < 3)}
              >
                {t("common.save")}
              </Button>
            </div>
          </form>
        </Panel>)}
        {section("password", <Panel title={t("account.passwordTitle")} description={t("account.passwordHint")}>
          <form onSubmit={change} className="grid gap-4">
            {error && <ErrorNote>{error}</ErrorNote>}
            <input type="text" autoComplete="username" value={me.username} readOnly hidden />
            <div className="grid gap-4">
              <Field name="currentPassword" label={t("account.current")} required>
                {(id) => (
                  <Input
                    id={id}
                    type="password"
                    autoComplete="current-password"
                    value={current}
                    onChange={(e) => setCurrent(e.target.value)}
                  />
                )}
              </Field>
              <Field name="newPassword" label={t("account.new")} required>
                {(id) => (
                  <Input
                    id={id}
                    type="password"
                    autoComplete="new-password"
                    value={next}
                    onChange={(e) => setNext(e.target.value)}
                  />
                )}
              </Field>
              <Field label={t("account.confirm")} required>
                {(id) => (
                  <Input
                    id={id}
                    type="password"
                    autoComplete="new-password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                  />
                )}
              </Field>
            </div>
            <div>
              <Button
                type="submit"
                variant="primary"
                busy={busy}
                disabled={!current || next.length < 12}
              >
                {t("account.change")}
              </Button>
            </div>
          </form>
        </Panel>)}
        {showAlerts && section("alerts",
          <Panel title={t("account.alerts")} description={t("account.alertsHint")}>
            <Switch
              label={t("account.sound")}
              hint={t("account.soundHint")}
              checked={!alerts.muted}
              onChange={alerts.toggleMute}
            />
          </Panel>,
        )}
        {section("keys",
          <Panel title={t("account.keys")} description={t("account.alertsHint")}>
            <Switch label={t("account.singleKeys")} hint={t("account.singleKeysHint")} checked={singleKeys.on} onChange={singleKeys.toggle} />
          </Panel>,
        )}
        {section("totp", <TwoFactorPanel
          username={me.username}
          enabledAt={profile.totpEnabledAt}
          onChange={() => revalidator.revalidate()}
        />)}
        {section("sessions", <Panel title={t("account.sessions")} description={t("account.sessionsHint")}>
          <Button variant="danger" onClick={logoutAll}>
            {t("account.logoutAll")}
          </Button>
        </Panel>)}
      </div>
    </div>
    </FieldErrors>
  );
}
