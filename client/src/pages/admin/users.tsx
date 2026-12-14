import { useState } from "react";
import { useRevalidator } from "react-router";
import type { Route } from "./+types/users";
import { toApiError, users } from "~/services/admin";
import type { Role, StaffUser } from "~/types/admin";
import { Badge, Button, ErrorNote, Field, Input, PageHeader, Select, Sheet, Switch, useToast, useConfirm, SheetCancel, FieldErrors, useFieldErrors } from "~/components/admin/ui";
import { adminTitle, useAdminI18n, useLabels } from "~/components/admin/i18n";
import { useCan, useMe } from "./layout";
import { useDirty } from "~/components/admin/use-dirty";
import { errorMessage, summaryOf } from "~/components/admin/form-errors";

export const meta: Route.MetaFunction = () => adminTitle("users.title");

const ROLE_KEYS: Role[] = ["SUPER_ADMIN", "ADMIN", "VENDEUR"];

export async function clientLoader() {
  return { items: await users.list() };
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
type Details = Draft & { id: string; isActive: boolean };

export default function Users({ loaderData }: Route.ComponentProps) {
  const me = useMe();
  const writable = useCan()("users:write");
  const toast = useToast();
  const confirm = useConfirm();
  const { t, fmt } = useAdminI18n();
  const labels = useLabels();
  const revalidator = useRevalidator();
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<Draft>(blank);
  const [details, setDetails] = useState<Details | null>(null);
  // Save stays off until a sheet's form differs from what it opened with.
  const [detailsOpened, setDetailsOpened] = useState<Details | null>(null);
  const createDirty = useDirty(blank, draft).dirty;
  const detailsDirty = useDirty(detailsOpened, details).dirty;
  const openDetails = (d: Details) => { setError(null); fe.clear(); setDetailsOpened(d); setDetails(d); };
  const [error, setError] = useState<string | null>(null);
  const fe = useFieldErrors();
  const [busy, setBusy] = useState(false);
  const [toggling, setToggling] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  const roles = ROLE_KEYS.filter((r) => manageable(me.role, r));
  // Only the super-admin changes a login name (server-enforced); an admin sees it locked.
  const canRename = me.role === "SUPER_ADMIN";
  // Only the super-admin resets an admin's password or 2FA (security audit S11); the server refuses it too.
  const canResetCredentials = (target: Role) => me.role === "SUPER_ADMIN" || target === "VENDEUR";
  const editedUser = loaderData.items.find((u) => u.id === details?.id);

  const explain = (err: unknown) => {
    const e = toApiError(err);
    fe.take(e);
    setError(summaryOf(e));
  };

  const create = async () => {
    setBusy(true);
    setError(null); fe.clear();
    try {
      await users.create({ ...draft, username: draft.username.trim(), name: draft.name.trim(), email: draft.email.trim(), phone: draft.phone.trim() });
      toast("success", t("users.created", { username: draft.username.trim().toLowerCase() }));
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
    if (!details || !detailsOpened) return;
    setBusy(true);
    setError(null); fe.clear();
    try {
      const { id, username, role, isActive, password, ...body } = details;
      await users.update(id, {
        name: body.name.trim(),
        email: body.email.trim(),
        phone: body.phone.trim(),
        ...(canRename ? { username: username.trim() } : {}),
        // Sent only when changed: each of these signs the person out.
        ...(role !== detailsOpened.role ? { role } : {}),
        ...(isActive !== detailsOpened.isActive ? { isActive } : {}),
        ...(password ? { password } : {}),
      });
      toast("success", t("users.updated"));
      setDetails(null);
      revalidator.revalidate();
    } catch (err) {
      explain(err);
    } finally {
      setBusy(false);
    }
  };
  const toggleActive = async (u: StaffUser) => {
    const ok = await confirm(
      u.isActive
        ? { title: t("users.deactivateConfirm", { name: u.name }), body: t("users.deactivateBody"), danger: true, confirmLabel: t("users.deactivate") }
        : { title: t("users.activateConfirm", { name: u.name }), body: t("users.activateBody"), confirmLabel: t("users.activate") },
    );
    if (!ok) return;
    setToggling(u.id);
    try {
      await users.update(u.id, { isActive: !u.isActive });
      toast("success", t(u.isActive ? "users.deactivated" : "users.activated"));
      await revalidator.revalidate();
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setToggling(null);
    }
  };
  const resetTotp = async (u: StaffUser) => {
    if (!(await confirm({ title: t("users.totpConfirm", { name: u.name }), body: t("users.totpBody"), danger: true, confirmLabel: t("users.remove2fa") }))) return;
    try {
      await users.resetTotp(u.id);
      toast("success", t("users.totpDone"));
      revalidator.revalidate();
    } catch (err) {
      toast("error", errorMessage(err));
    }
  };

  return (
    <FieldErrors value={fe.fields}>
    <div>
      <PageHeader
        title={t("users.title")}
        description={t("users.intro")}
        actions={writable && <Button variant="primary" onClick={() => { setError(null); fe.clear(); setDraft(blank); setCreating(true); }}>{t("users.new")}</Button>}
      />

      <div className="border-trait bg-nacre scroll-cue-x relative overflow-x-auto rounded-xs border">
        <table className="w-full min-w-225 text-sm">
          <thead className="border-trait text-encre-2 border-b text-xs">
            <tr>
              <th className="px-3 py-2.5 text-start font-semibold">{t("users.col.name")}</th>
              <th className="px-3 py-2.5 text-start font-semibold">{t("users.col.username")}</th>
              <th className="px-3 py-2.5 text-start font-semibold">{t("users.col.contact")}</th>
              <th className="px-3 py-2.5 text-start font-semibold">{t("users.col.role")}</th>
              <th className="px-3 py-2.5 text-start font-semibold">{t("users.col.lastLogin")}</th>
              <th className="px-3 py-2.5 text-start font-semibold">{t("common.state")}</th>
              <th className="px-3 py-2.5 text-end font-semibold"><span className="sr-only">{t("stock.col.actions")}</span></th>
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
                    {u.id === me.id && <span className="text-encre-2"> {t("users.you")}</span>}
                  </td>
                  <td className="num px-3 py-2.5 whitespace-nowrap">{u.username}</td>
                  <td className="px-3 py-2.5 text-[13px]">
                    {phone && <span className="block"><bdi dir="ltr" className="num">{phone}</bdi></span>}
                    {u.email && <span className="text-encre-2 block"><bdi dir="ltr">{u.email}</bdi></span>}
                    {!phone && !u.email && <span className="text-encre-2">—</span>}
                  </td>
                  <td className="px-3 py-2.5">
                    {labels.role(u.role)}
                  </td>
                  <td className="text-encre-2 num px-3 py-2.5 text-xs whitespace-nowrap">{fmt.dateTime(u.lastLoginAt)}</td>
                  <td className="px-3 py-2.5">
                    <span className="inline-flex flex-wrap gap-1">
                      {!u.isActive ? <Badge>{t("users.inactive")}</Badge> : locked ? <Badge tone="danger">{t("users.locked")}</Badge> : <Badge tone="success">{t("users.active")}</Badge>}
                      {u.totpEnabledAt && <Badge>{t("users.twoStep")}</Badge>}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-end">
                    {canEdit && (
                      <span className="inline-flex justify-end gap-1">
                        <Button size="sm" variant="ghost" onClick={() => openDetails({ id: u.id, username: u.username, name: u.name, phone: phone ?? "", email: u.email ?? "", role: u.role, isActive: u.isActive, password: "" })}>{t("common.edit")}</Button>
                        <Button size="sm" variant="ghost" className={u.isActive ? "hover:text-alerte" : undefined} busy={toggling === u.id} onClick={() => toggleActive(u)}>{t(u.isActive ? "users.deactivate" : "users.activate")}</Button>
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Sheet
        open={creating}
        onClose={() => setCreating(false)}
        dirty={createDirty}
        busy={busy}
        title={t("users.new")}
        footer={<><SheetCancel /><Button variant="primary" busy={busy} pristine={!createDirty} onClick={create}>{t("users.create")}</Button></>}
      >
        <div className="grid gap-4">
          {error && <ErrorNote>{error}</ErrorNote>}
          <AccountFields value={draft} onChange={(v) => setDraft({ ...draft, ...v })} />
          <Field name="role" label={t("users.col.role")} required>{(id) => <Select id={id} value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value as Role })}>{roles.map((r) => <option key={r} value={r}>{labels.role(r)}</option>)}</Select>}</Field>
          <Field name="password" label={t("users.initialPassword")} required hint={t("users.initialPasswordHint")}>
            {(id, d) => <Input id={id} aria-describedby={d} type="text" autoComplete="new-password" className="num" dir="ltr" value={draft.password} onChange={(e) => setDraft({ ...draft, password: e.target.value })} />}
          </Field>
        </div>
      </Sheet>

      <Sheet
        open={details !== null}
        onClose={() => setDetails(null)}
        dirty={detailsDirty}
        busy={busy}
        title={details ? t("users.editTitle", { name: details.name }) : ""}
        footer={<><SheetCancel /><Button variant="primary" busy={busy} pristine={!detailsDirty} onClick={saveDetails}>{t("common.save")}</Button></>}
      >
        {details && (
          <div className="grid gap-4">
            {error && <ErrorNote>{error}</ErrorNote>}
            <AccountFields value={details} onChange={(v) => setDetails({ ...details, ...v })} usernameHint={t(canRename ? "users.usernameChangeHint" : "users.usernameSuperOnly")} usernameLocked={!canRename} />
            <Field name="role" label={t("users.col.role")} required hint={t("users.roleHint")}>
              {(id, d) => <Select id={id} aria-describedby={d} value={details.role} onChange={(e) => setDetails({ ...details, role: e.target.value as Role })}>{roles.map((r) => <option key={r} value={r}>{labels.role(r)}</option>)}</Select>}
            </Field>
            <Field name="password" label={t("users.newPassword")} hint={t(editedUser && !canResetCredentials(editedUser.role) ? "users.credentialsSuperOnly" : "users.newPasswordHint")}>
              {(id, d) => <Input id={id} aria-describedby={d} type="text" autoComplete="new-password" autoCapitalize="none" spellCheck={false} className="num" dir="ltr" disabled={!!editedUser && !canResetCredentials(editedUser.role)} value={details.password} onChange={(e) => setDetails({ ...details, password: e.target.value })} />}
            </Field>
            <Switch checked={details.isActive} onChange={(isActive) => setDetails({ ...details, isActive })} label={t("users.activeLabel")} hint={t("users.activeHint")} />
            {editedUser?.totpEnabledAt && (
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold">{t("users.twoStepLabel")}</p>
                  <p className="text-encre-2 mt-0.5 text-xs">{t(canResetCredentials(editedUser.role) ? "users.totpBody" : "users.credentialsSuperOnly")}</p>
                </div>
                {canResetCredentials(editedUser.role) && <Button size="sm" variant="danger" className="shrink-0" disabled={busy} onClick={() => resetTotp(editedUser)}>{t("users.remove2fa")}</Button>}
              </div>
            )}
          </div>
        )}
      </Sheet>
    </div>
    </FieldErrors>
  );
}

function AccountFields({
  value,
  onChange,
  usernameHint,
  usernameLocked,
}: {
  value: { username: string; name: string; phone: string; email: string };
  onChange: (v: Partial<{ username: string; name: string; phone: string; email: string }>) => void;
  usernameHint?: string;
  usernameLocked?: boolean;
}) {
  const { t } = useAdminI18n();
  return (
    <>
      <div className="grid items-start gap-4 sm:grid-cols-2">
      <Field name="name" label={t("users.col.name")} required>{(id) => <Input id={id} autoComplete="off" value={value.name} onChange={(e) => onChange({ name: e.target.value })} />}</Field>
      <Field name="username" label={t("users.username")} required={!usernameLocked} hint={usernameHint ?? t("users.usernameHint")}>
        {(id, d) => (
          <Input id={id} aria-describedby={d} className="num" dir="ltr" autoComplete="off" autoCapitalize="none" spellCheck={false} disabled={usernameLocked} value={value.username} onChange={(e) => onChange({ username: e.target.value.toLowerCase().replace(/\s/g, "") })} />
        )}
      </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="phone" label={t("pos.phone")} hint={t("users.phoneHint")}>
          {(id, d) => <Input id={id} aria-describedby={d} type="tel" inputMode="tel" className="num" dir="ltr" autoComplete="off" placeholder="0661 23 45 67" value={value.phone} onChange={(e) => onChange({ phone: e.target.value })} />}
        </Field>
        <Field name="email" label={t("users.email")} hint={t("users.emailHint")}>
          {(id, d) => <Input id={id} aria-describedby={d} type="email" dir="ltr" autoComplete="off" value={value.email} onChange={(e) => onChange({ email: e.target.value })} />}
        </Field>
      </div>
    </>
  );
}
