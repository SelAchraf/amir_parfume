import { useState } from "react";
import { useRevalidator } from "react-router";
import type { Route } from "./+types/blacklist";
import { blacklist, toApiError } from "~/services/admin";
import { Button, EmptyState, ListPanel, ErrorNote, Field, Input, ListSearch, ListStatus, PageHeader, Pager, Panel, useListParams, useToast, FieldErrors, useFieldErrors } from "~/components/admin/ui";
import { listQuery, pastLastPage } from "~/components/admin/list-page";
import { adminTitle, useAdminI18n } from "~/components/admin/i18n";
import { isAlgerianMobile } from "@shared/rules.js";
import { errorMessage, summaryOf } from "~/components/admin/form-errors";

export const meta: Route.MetaFunction = () => adminTitle("blacklist.title");

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const query = listQuery(request);
  const list = await blacklist.list(query);
  const back = pastLastPage(request, list);
  if (back) throw back;
  return { list, q: query.q ?? "" };
}

export default function Blacklist({ loaderData }: Route.ComponentProps) {
  const { list, q } = loaderData;
  const { setParams, setParam, loading } = useListParams();
  const toast = useToast();
  const { t, fmt } = useAdminI18n();
  const revalidator = useRevalidator();
  const [phone, setPhone] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const fe = useFieldErrors();
  const [busy, setBusy] = useState<string | null>(null);

  const add = async () => {
    setBusy("add");
    setError(null); fe.clear();
    try {
      await blacklist.add(phone, reason);
      toast("success", t("blacklist.blocked"));
      setPhone("");
      setReason("");
      void revalidator.revalidate();
    } catch (err) {
      const e = toApiError(err);
      fe.take(e);
      setError(summaryOf(e));
    } finally {
      setBusy(null);
    }
  };
  const remove = async (p: string) => {
    setBusy(p);
    try {
      await blacklist.remove(p);
      toast("success", t("order.phone.unblocked"));
      void revalidator.revalidate();
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <FieldErrors value={fe.fields}>
    <div>
      <PageHeader title={t("blacklist.title")} description={t("blacklist.intro")} />
      <div className="grid gap-5">
        <Panel title={t("blacklist.add")}>
          {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
          <form
            className="grid items-end gap-3 sm:grid-cols-[14rem_1fr_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              void add();
            }}
          >
            <Field name="phone" label={t("order.customer.phone")} required>{(id) => <Input id={id} inputMode="tel" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0661 23 45 67" />}</Field>
            <Field name="reason" label={t("stock.adj.reason")}>{(id) => <Input id={id} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("blacklist.reasonPlaceholder")} />}</Field>
            <Button type="submit" variant="danger" busy={busy === "add"} disabled={!isAlgerianMobile(phone)}>{t("blacklist.block")}</Button>
          </form>
        </Panel>
        <div>
        <ListSearch placeholder={t("blacklist.search")} />
        <ListStatus total={list.total} />
        <ListPanel loading={loading}>
          {list.items.length === 0 ? (
            q ? (
              <EmptyState title={t("blacklist.noMatch", { q })} action={<Button onClick={() => setParams(new URLSearchParams())}>{t("common.clearSearch")}</Button>} />
            ) : (
              <EmptyState title={t("blacklist.empty")} body={t("blacklist.emptyBody")} />
            )
          ) : (
            <ul className="divide-trait divide-y">
              {list.items.map((b) => (
                <li key={b.phoneNormalized} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
                  <span>
                    <span className="num font-semibold" dir="ltr">{b.phoneDisplay}</span>
                    {b.reason && <span className="text-encre-2"> · {b.reason}</span>}
                    <span className="text-encre-2 block text-xs">
                      <span className="num">{fmt.dateTime(b.createdAt)}</span>
                      {b.createdBy ? ` · ${b.createdBy.name}` : ""}
                    </span>
                  </span>
                  <Button size="sm" busy={busy === b.phoneNormalized} onClick={() => remove(b.phoneNormalized)}>{t("blacklist.unblock")}</Button>
                </li>
              ))}
            </ul>
          )}
        </ListPanel>
        <Pager page={list.page} pages={list.pages} total={list.total} pageSize={list.pageSize} onPage={(p) => setParam("page", String(p))} />
        </div>
      </div>
    </div>
    </FieldErrors>
  );
}
