import { Link } from "react-router";
import type { Route } from "./+types/pages";
import { pages } from "~/services/admin";
import { Badge, EmptyState, Num, PageHeader, buttonClass } from "~/components/admin/ui";
import { adminTitle, useAdminI18n } from "~/components/admin/i18n";

export const meta: Route.MetaFunction = () => adminTitle("pages.title");

export async function clientLoader() {
  return { items: await pages.list() };
}

export default function Pages({ loaderData }: Route.ComponentProps) {
  const { items } = loaderData;
  const { t, fmt, pick } = useAdminI18n();
  const toReview = items.filter((p) => p.needsReview).length;
  return (
    <div className="max-w-4xl">
      <PageHeader
        title={t("pages.title")}
        description={toReview ? <span className="num">{t("pages.toReview", { count: toReview })}</span> : t("pages.intro")}
        actions={<Link to="/admin/pages/nouvelle" className={buttonClass("primary")}>{t("pages.new")}</Link>}
      />
      <div className="border-trait bg-nacre rounded-xs border">
        {items.length === 0 ? (
          <EmptyState title={t("pages.empty")} />
        ) : (
          <ul className="divide-trait divide-y">
            {items.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <span>
                  <Link to={`/admin/pages/${p.id}`} className="font-semibold no-underline hover:underline">{pick(p.titleFr, p.titleAr)}</Link>
                  <span className="text-encre-2 block text-xs">
                    <Num>/page/{p.slug}</Num> · {t("pages.updated")} <span className="num">{fmt.dateTime(p.updatedAt)}</span>
                  </span>
                </span>
                <span className="flex gap-1">
                  {p.needsReview && <Badge tone="warning">{t("pages.review")}</Badge>}
                  <Badge tone={p.isPublished ? "success" : "neutral"}>{t(p.isPublished ? "pages.published" : "pages.draft")}</Badge>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
