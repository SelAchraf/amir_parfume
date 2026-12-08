import { Fragment, useState } from "react";
import { Link } from "react-router";
import type { Route } from "./+types/activity";
import { users } from "~/services/admin";
import { Button, DateField, EmptyState, ListPanel, PageHeader, Select, cx, Pager, useListParams } from "~/components/admin/ui";
import { ADMIN_PAGE_SIZE } from "~/components/admin/list-page";
import { AUDIT_FAMILY_KEYS, adminTitle, useAdminI18n, useLabels } from "~/components/admin/i18n";
import { STATUS_TONE } from "~/components/admin/labels";
import type { AuditEntry, OrderStatus, ProductStatus, Role } from "~/types/admin";

export const meta: Route.MetaFunction = () => adminTitle("activity.title");

const FILTERS = ["userId", "action", "from", "to", "page"] as const;

/** Every admin write, newest first (SECURITY.md). Customer data never appears here (D-040). */
export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const url = new URL(request.url);
  const params = Object.fromEntries(FILTERS.map((k) => [k, url.searchParams.get(k) || undefined]));
  const [log, staff] = await Promise.all([users.audit({ ...params, pageSize: ADMIN_PAGE_SIZE }), users.list()]);
  return { log, staff };
}

/** Where an entry's target can be opened, when it still has a page of its own. */
function targetLink(e: AuditEntry): string | null {
  if (!e.entityId || /^(auth|owner)\./.test(e.action)) return null;
  switch (e.entity) {
    case "Order": return `/admin/commandes/${e.entityId}`;
    case "Product": return `/admin/produits/${e.entityId}`;
    case "Page": return `/admin/pages/${e.entityId}`;
    case "User": return "/admin/utilisateurs";
    case "Wilaya": return "/admin/livraison";
    case "Category": return "/admin/categories";
    case "Brand": return "/admin/marques";
    case "Attribute": case "AttributeValue": return "/admin/attributs";
    case "Note": return "/admin/notes";
    case "Variant": return "/admin/stock";
    default: return null;
  }
}

/** Audit diff keys that have a label in the forms (`activity.field.*`); amounts (…Da) shown in dinars. */
const FIELD_KEYS = new Set([
  "priceDa", "compareAtDa", "totalDa", "subtotalDa", "deliveryFeeDa", "lines", "count", "nameFr", "nameAr", "name", "slug", "status", "role", "isActive", "username",
  "number", "reason", "quantity", "delta", "codes", "homeFeeDa", "deskFeeDa", "homeDa", "deskDa", "filters", "ids", "adjust", "set", "qty", "phone", "note", "cancelReason", "lowStockThreshold",
  "format", "perLine", "truncated", "search",
]);
/** Lists that happen to hold two items are not a before → after pair. */
const LISTS = new Set(["codes", "ids"]);
const PRODUCT_STATUSES: readonly string[] = ["DRAFT", "ACTIVE", "ARCHIVED"] satisfies ProductStatus[];
const ROLES: readonly string[] = ["SUPER_ADMIN", "ADMIN", "VENDEUR"] satisfies Role[];
const isChange = (v: unknown, key: string): v is [unknown, unknown] => Array.isArray(v) && v.length === 2 && !LISTS.has(key);

/** { field: [before, after] } as "before → after"; anything else as key: value. */
function Diff({ diff }: { diff: unknown }) {
  const { t, fmt } = useAdminI18n();
  const L = useLabels();
  const field = (k: string) => (FIELD_KEYS.has(k) ? t(`activity.field.${k}`) : k);
  /** Status and role codes read as the labels used everywhere else. */
  const code = (v: string, key: string) =>
    key === "status" && v in STATUS_TONE ? L.orderStatus(v as OrderStatus)
      : key === "status" && PRODUCT_STATUSES.includes(v) ? L.productStatus(v as ProductStatus)
      : key === "role" && ROLES.includes(v) ? L.role(v as Role)
      : v;
  const shown = (v: unknown, key = "") =>
    v === null || v === undefined || v === ""
      ? t("activity.emptyValue")
      : typeof v === "number" && key.endsWith("Da") ? fmt.money(v)
      : typeof v === "boolean" ? t(v ? "activity.true" : "activity.false")
      : typeof v === "string" ? code(v, key)
      : JSON.stringify(v);
  /** One level of nesting ({ homeDa: 50 }, { "EDP 100 ml": [1, 2] }) as readable text. */
  const nested = (v: unknown) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.entries(v as Record<string, unknown>).map(([k, x]) => `${field(k)}${t("order.phone.colon")}${isChange(x, k) ? `${shown(x[0], k)} ${t("activity.arrow")} ${shown(x[1], k)}` : shown(x, k)}`).join(" · ")
      : null;
  if (!diff || typeof diff !== "object" || Array.isArray(diff)) return <p className="text-encre-2">{t("activity.noDetail")}</p>;
  const entries = Object.entries(diff as Record<string, unknown>);
  if (!entries.length) return <p className="text-encre-2">{t("activity.noDetail")}</p>;
  return (
    <dl className="grid grid-cols-[minmax(8rem,auto)_1fr] gap-x-4 gap-y-1">
      {entries.map(([k, v]) => (
        <Fragment key={k}>
          <dt className="text-encre-2 font-semibold">{field(k)}</dt>
          <dd className="min-w-0 break-words">
            {isChange(v, k) ? (
              <>
                <span className="text-encre-2 line-through decoration-trait-fort">{shown(v[0], k)}</span> <span aria-label={t("activity.becomes")}>{t("activity.arrow")}</span> <span>{shown(v[1], k)}</span>
              </>
            ) : (
              nested(v) ?? (Array.isArray(v) ? v.map((x) => shown(x)).join(", ") : shown(v, k))
            )}
          </dd>
        </Fragment>
      ))}
    </dl>
  );
}

/** What an order entry is about, in the line itself: its number and, for a status change, before → after. */
function OrderGist({ entry: e }: { entry: AuditEntry }) {
  const { t } = useAdminI18n();
  const L = useLabels();
  if (e.entity !== "Order" || !e.diff || typeof e.diff !== "object") return null;
  const { number, status } = e.diff as { number?: unknown; status?: unknown };
  const change = Array.isArray(status) && status.length === 2 && status.every((s) => typeof s === "string" && s in STATUS_TONE) ? (status as [OrderStatus, OrderStatus]) : null;
  return (
    <>
      {typeof number === "string" && <> · <span className="num whitespace-nowrap" dir="ltr">{number}</span></>}
      {change && <> · <span className="text-encre-2">{L.orderStatus(change[0])} <span aria-label={t("activity.becomes")}>{t("activity.arrow")}</span> {L.orderStatus(change[1])}</span></>}
    </>
  );
}

export default function Activity({ loaderData }: Route.ComponentProps) {
  const { log, staff } = loaderData;
  const { params, setParams, setParam, loading } = useListParams();
  const [open, setOpen] = useState<string | null>(null);
  const { t, fmt } = useAdminI18n();
  const labels = useLabels();
  /** No account left behind the entry: a background job, or an account deleted since. */
  const nobody = (action: string) => t(/^(auth|user)\./.test(action) ? "activity.deleted" : "activity.system");
  const filtered = FILTERS.some((k) => k !== "page" && params.get(k));

  return (
    <div>
      <PageHeader title={t("activity.title")} description={t("activity.intro")} />

      <div className="mb-4 flex flex-wrap items-end gap-2">
        <Select aria-label={t("activity.person")} value={params.get("userId") ?? ""} onChange={(e) => setParam("userId", e.target.value)} className="sm:w-52">
          <option value="">{t("activity.everyone")}</option>
          {staff.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </Select>
        <Select aria-label={t("activity.family")} value={params.get("action") ?? ""} onChange={(e) => setParam("action", e.target.value)} className="sm:w-52">
          <option value="">{t("activity.allFamilies")}</option>
          {AUDIT_FAMILY_KEYS.map((f) => <option key={f} value={f}>{t(`audit.families.${f.replace(/[.*]$/, "")}`)}</option>)}
        </Select>
        <DateField className="max-sm:w-full" label={t("periods.from")} value={params.get("from") ?? ""} onChange={(e) => setParam("from", e.target.value)} />
        <DateField className="max-sm:w-full" label={t("periods.to")} value={params.get("to") ?? ""} onChange={(e) => setParam("to", e.target.value)} />
        {filtered && <Button variant="ghost" onClick={() => setParams(new URLSearchParams(), { preventScrollReset: true })}>{t("activity.clear")}</Button>}
      </div>

      <ListPanel loading={loading}>
        {log.items.length === 0 ? (
          <EmptyState title={t(filtered ? "activity.emptyFiltered" : "activity.empty")} body={filtered ? t("activity.emptyFilteredBody") : undefined} />
        ) : (
          <ol className="divide-trait divide-y text-sm">
            {log.items.map((e) => {
              const to = targetLink(e);
              const expanded = open === e.id;
              return (
                <li key={e.id} className="px-4 py-0.5">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <time dateTime={e.createdAt} className="text-encre-2 num w-36 shrink-0 text-xs max-sm:-mb-1 max-sm:w-full max-sm:pt-2.5">{fmt.dateTime(e.createdAt)}</time>
                    <p className="min-w-0 flex-1 py-2">
                      <strong>{e.user?.name ?? nobody(e.action)}</strong> {labels.auditAction(e.action)}
                      <OrderGist entry={e} />
                      {to && (
                        <>
                          {" · "}
                          <Link to={to} className="text-accent -my-2.5 inline-block py-2.5 font-semibold">{t("activity.open")}</Link>
                        </>
                      )}
                    </p>
                    <button
                      type="button"
                      aria-expanded={expanded}
                      onClick={() => setOpen(expanded ? null : e.id)}
                      className={cx("text-encre-2 hover:text-encre min-h-10 px-2 text-xs underline", !e.diff && "invisible")}
                    >
                      {t(expanded ? "activity.hideDetail" : "activity.detail")}
                    </button>
                  </div>
                  {expanded && (
                    <div className="bg-papier mt-1 mb-2.5 rounded-xs px-3 py-2.5 text-[13px] sm:ms-39">
                      <Diff diff={e.diff} />
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </ListPanel>

      <Pager page={log.page} pages={log.pages} total={log.total} pageSize={log.pageSize} onPage={(p) => setParam("page", String(p))} />
    </div>
  );
}
