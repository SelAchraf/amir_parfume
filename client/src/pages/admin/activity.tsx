import { Fragment, useState } from "react";
import { Link, useSearchParams } from "react-router";
import type { Route } from "./+types/activity";
import { users } from "~/services/admin";
import { Button, EmptyState, Input, PageHeader, Select, cx } from "~/components/admin/ui";
import { AUDIT_FAMILY_KEYS, adminTitle, useAdminI18n, useLabels } from "~/components/admin/i18n";
import { STATUS_TONE } from "~/components/admin/labels";
import type { AuditEntry, OrderStatus, ProductStatus, Role } from "~/types/admin";

export const meta: Route.MetaFunction = () => adminTitle("activity.title");

const FILTERS = ["userId", "action", "from", "to", "page"] as const;

/** Every admin write, newest first (SECURITY.md). Customer data never appears here (D-040). */
export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const url = new URL(request.url);
  const params = Object.fromEntries(FILTERS.map((k) => [k, url.searchParams.get(k) || undefined]));
  const [log, staff] = await Promise.all([users.audit({ ...params, pageSize: 50 }), users.list()]);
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

export default function Activity({ loaderData }: Route.ComponentProps) {
  const { log, staff } = loaderData;
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState<string | null>(null);
  const { t, fmt } = useAdminI18n();
  const labels = useLabels();
  /** No account left behind the entry: a background job, or an account deleted since. */
  const nobody = (action: string) => t(/^(auth|user)\./.test(action) ? "activity.deleted" : "activity.system");
  const setParam = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    if (k !== "page") next.delete("page");
    setParams(next, { preventScrollReset: true });
  };
  const filtered = FILTERS.some((k) => k !== "page" && params.get(k));
  const page = log.page;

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
        <Input type="date" aria-label={t("common.from")} value={params.get("from") ?? ""} onChange={(e) => setParam("from", e.target.value)} className="num w-40" />
        <Input type="date" aria-label={t("common.to")} value={params.get("to") ?? ""} onChange={(e) => setParam("to", e.target.value)} className="num w-40" />
        {filtered && <Button variant="ghost" onClick={() => setParams(new URLSearchParams(), { preventScrollReset: true })}>{t("activity.clear")}</Button>}
      </div>

      <div className="border-trait bg-nacre rounded-xs border">
        {log.items.length === 0 ? (
          <EmptyState title={t(filtered ? "activity.emptyFiltered" : "activity.empty")} body={filtered ? t("activity.emptyFilteredBody") : undefined} />
        ) : (
          <ol className="divide-trait divide-y text-sm">
            {log.items.map((e) => {
              const to = targetLink(e);
              const expanded = open === e.id;
              return (
                <li key={e.id} className="px-4 py-2.5">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <time dateTime={e.createdAt} className="text-encre-2 num w-36 shrink-0 text-xs">{fmt.dateTime(e.createdAt)}</time>
                    <p className="min-w-0 flex-1">
                      <strong>{e.user?.name ?? nobody(e.action)}</strong> {labels.auditAction(e.action)}
                      {to && (
                        <>
                          {" · "}
                          <Link to={to} className="text-accent font-semibold">{t("activity.open")}</Link>
                        </>
                      )}
                    </p>
                    <button
                      type="button"
                      aria-expanded={expanded}
                      onClick={() => setOpen(expanded ? null : e.id)}
                      className={cx("text-encre-2 hover:text-encre text-xs underline", !e.diff && "invisible")}
                    >
                      {t(expanded ? "activity.hideDetail" : "activity.detail")}
                    </button>
                  </div>
                  {expanded && (
                    <div className="bg-papier mt-2 rounded-xs px-3 py-2.5 text-[13px] sm:ms-39">
                      <Diff diff={e.diff} />
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {log.pages > 1 && (
        <nav aria-label={t("common.pagination")} className="mt-4 flex items-center justify-between gap-4 text-sm">
          <Button size="sm" disabled={page <= 1} onClick={() => setParam("page", String(page - 1))}>{t("activity.newer")}</Button>
          <span className="text-encre-2 num">{t("common.pageOf", { page, pages: log.pages })} · {t("activity.total", { count: log.total })}</span>
          <Button size="sm" disabled={page >= log.pages} onClick={() => setParam("page", String(page + 1))}>{t("activity.older")}</Button>
        </nav>
      )}
    </div>
  );
}
