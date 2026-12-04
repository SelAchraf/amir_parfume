import { useState } from "react";
import { Link, useRevalidator } from "react-router";
import type { Route } from "./+types/users";
import { toApiError, users } from "~/services/admin";
import type { Role, StaffUser } from "~/types/admin";
import { Badge, Button, ErrorNote, Field, Input, PageHeader, Select, Sheet, useToast, useConfirm, SheetCancel } from "~/components/admin/ui";
import { adminTitle, useAdminI18n, useLabels } from "~/components/admin/i18n";
import { useCan, useMe } from "./layout";
import { Trans } from "react-i18next";
import { useDirty } from "~/components/admin/use-dirty";

export const meta: Route.MetaFunction = () => adminTitle("users.title");

const ROLE_KEYS: Role[] = ["SUPER_ADMIN", "ADMIN", "VENDEUR"];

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
  const openDetails = (d: Details) => { setError(null); setDetailsOpened(d); setDetails(d); };
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [temp, setTemp] = useState<{ name: string; username: string; password: string } | null>(null);
  const [now] = useState(() => Date.now());
  const roles = ROLE_KEYS.filter((r) => manageable(me.role, r));

  const explain = (err: unknown) => {
    const e = toApiError(err);
    setError(e.details?.map((d) => d.message).join(" · ") || e.message);
  };

  const create = async () => {
    setBusy(true);
    setError(null);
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
    if (!details) return;
    setBusy(true);
    setError(null);
    try {
      const { id, ...body } = details;
      await users.update(id, { ...body, username: body.username.trim(), name: body.name.trim(), email: body.email.trim(), phone: body.phone.trim() });
      toast("success", t("users.updated"));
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
    if (!(await confirm({ title: t("users.resetConfirm", { name: u.name }), danger: true, confirmLabel: t("users.newPassword") }))) return;
    try {
      const { temporaryPassword } = await users.resetPassword(u.id);
      setTemp({ name: u.name, username: u.username, password: temporaryPassword });
      revalidator.revalidate();
    } catch (err) {
      toast("error", toApiError(err).message);
    }
  };

  const resetTotp = async (u: StaffUser) => {
    if (!(await confirm({ title: t("users.totpConfirm", { name: u.name }), body: t("users.totpBody"), danger: true, confirmLabel: t("users.remove2fa") }))) return;
    try {
      await users.resetTotp(u.id);
      toast("success", t("users.totpDone"));
      revalidator.revalidate();
    } catch (err) {
      toast("error", toApiError(err).message);
    }
  };

  return (
    <div>
      <PageHeader
        title={t("users.title")}
        description={t("users.intro")}
        actions={writable && <Button variant="primary" onClick={() => { setError(null); setDraft(blank); setCreating(true); }}>{t("users.new")}</Button>}
      />

      {temp && (
        <div role="status" className="border-avis/30 bg-avis-fond mb-4 grid gap-1 rounded-xs border px-4 py-3 text-sm">
          <p><Trans t={t} i18nKey="users.temp" values={{ name: temp.name, username: temp.username }} components={[<strong />, <strong className="num" />]} /></p>
          <p className="num text-base font-bold select-all" dir="ltr">{temp.password}</p>
          <p className="text-encre-2 text-xs">{t("users.tempHint")}</p>
          <div><Button size="sm" variant="ghost" onClick={() => setTemp(null)}>{t("users.tempDone")}</Button></div>
        </div>
      )}

      <div className="border-trait bg-nacre relative mb-8 overflow-x-auto rounded-xs border">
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
                    {phone && <a href={`tel:${u.phone}`} dir="ltr" className="num block no-underline hover:underline">{phone}</a>}
                    {u.email && <a href={`mailto:${u.email}`} className="text-encre-2 block no-underline hover:underline">{u.email}</a>}
                    {!phone && !u.email && <span className="text-encre-2">—</span>}
                  </td>
                  <td className="px-3 py-2.5">
                    {canEdit ? (
                      <Select aria-label={t("users.roleOf", { name: u.name })} value={u.role} size="sm" className="w-36" onChange={(e) => patch(u, { role: e.target.value as Role }, t("users.roleChanged"))}>
                        {roles.map((r) => <option key={r} value={r}>{labels.role(r)}</option>)}
                      </Select>
                    ) : (
                      labels.role(u.role)
                    )}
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
                      <span className="inline-flex flex-wrap justify-end gap-1">
                        <Button size="sm" variant="ghost" onClick={() => openDetails({ id: u.id, username: u.username, name: u.name, phone: phone ?? "", email: u.email ?? "" })}>{t("common.edit")}</Button>
                        <Button size="sm" variant="ghost" onClick={() => reset(u)}>{t("users.newPassword")}</Button>
                        {u.totpEnabledAt && <Button size="sm" variant="ghost" onClick={() => resetTotp(u)}>{t("users.remove2fa")}</Button>}
                        <Button size="sm" variant={u.isActive ? "danger" : "secondary"} onClick={() => patch(u, { isActive: !u.isActive }, t(u.isActive ? "users.deactivated" : "users.reactivated"))}>
                          {t(u.isActive ? "users.deactivate" : "users.reactivate")}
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
        <h2 className="text-[15px] font-bold">{t("users.recent")}</h2>
        <Link to="/admin/activite" className="text-accent text-sm font-semibold">{t("users.allActivity")}</Link>
      </div>
      <ul className="border-trait bg-nacre divide-trait divide-y rounded-xs border text-sm">
        {loaderData.audit.length === 0 && <li className="text-encre-2 px-4 py-4">{t("activity.none")}</li>}
        {loaderData.audit.map((a) => (
          <li key={a.id} className="flex flex-wrap justify-between gap-2 px-4 py-2.5">
            <span><strong>{a.user?.name ?? t("activity.system")}</strong> {labels.auditAction(a.action)}</span>
            <span className="text-encre-2 num text-xs">{fmt.dateTime(a.createdAt)}</span>
          </li>
        ))}
      </ul>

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
          <Field label={t("users.col.role")}>{(id) => <Select id={id} value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value as Role })}>{roles.map((r) => <option key={r} value={r}>{labels.role(r)}</option>)}</Select>}</Field>
          <Field label={t("users.initialPassword")} required hint={t("users.initialPasswordHint")}>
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
            <AccountFields value={details} onChange={(v) => setDetails({ ...details, ...v })} usernameHint={t("users.usernameChangeHint")} />
          </div>
        )}
      </Sheet>
    </div>
  );
}

function AccountFields({
  value,
  onChange,
  usernameHint,
}: {
  value: { username: string; name: string; phone: string; email: string };
  onChange: (v: Partial<{ username: string; name: string; phone: string; email: string }>) => void;
  usernameHint?: string;
}) {
  const { t } = useAdminI18n();
  return (
    <>
      <Field label={t("users.col.name")} required>{(id) => <Input id={id} autoComplete="off" value={value.name} onChange={(e) => onChange({ name: e.target.value })} />}</Field>
      <Field label={t("users.username")} required hint={usernameHint ?? t("users.usernameHint")}>
        {(id, d) => (
          <Input id={id} aria-describedby={d} className="num" dir="ltr" autoComplete="off" autoCapitalize="none" spellCheck={false} value={value.username} onChange={(e) => onChange({ username: e.target.value.toLowerCase().replace(/\s/g, "") })} />
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("pos.phone")} hint={t("users.phoneHint")}>
          {(id, d) => <Input id={id} aria-describedby={d} type="tel" inputMode="tel" className="num" dir="ltr" autoComplete="off" placeholder="0661 23 45 67" value={value.phone} onChange={(e) => onChange({ phone: e.target.value })} />}
        </Field>
        <Field label={t("users.email")} hint={t("users.emailHint")}>
          {(id, d) => <Input id={id} aria-describedby={d} type="email" dir="ltr" autoComplete="off" value={value.email} onChange={(e) => onChange({ email: e.target.value })} />}
        </Field>
      </div>
    </>
  );
}
