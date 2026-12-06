import { Link, Outlet, redirect, useLocation, useOutlet } from "react-router";
import type { Route } from "./+types/pages";
import { pages } from "~/services/admin";
import { EmptyState, PageHeader, buttonClass, cx, tabBarClass, tabClass, useActiveInView } from "~/components/admin/ui";
import { adminTitle, useAdminI18n } from "~/components/admin/i18n";

export const meta: Route.MetaFunction = () => adminTitle("pages.title");

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const items = await pages.list();
  // « Pages » alone opens the first page, as the orders bar opens on « Toutes ».
  const path = new URL(request.url).pathname.replace(/\/$/, "");
  if (path === "/admin/pages" && items[0]) throw redirect(`/admin/pages/${items[0].id}`);
  return { items };
}

export default function Pages({ loaderData }: Route.ComponentProps) {
  const { items } = loaderData;
  const { t, pick } = useAdminI18n();
  const outlet = useOutlet();
  const { pathname } = useLocation();
  const current = pathname.replace(/\/$/, "").split("/").pop() ?? "";
  const barRef = useActiveInView<HTMLElement>(current);
  const creating = current === "nouvelle";
  const toReview = items.filter((p) => p.needsReview).length;

  return (
    <div>
      <PageHeader
        title={t("pages.title")}
        description={toReview ? <span className="num">{t("pages.toReview", { count: toReview })}</span> : t("pages.intro")}
        actions={!creating && <Link to="/admin/pages/nouvelle" className={buttonClass("primary")}>{t("pages.new")}</Link>}
      />

      {items.length > 0 && (
        <nav ref={barRef} aria-label={t("pages.title")} className={cx(tabBarClass, "mb-6")}>
          {items.map((p) => {
            const active = p.id === current;
            return (
              <Link key={p.id} to={`/admin/pages/${p.id}`} aria-current={active ? "page" : undefined} data-active={active} className={cx(tabClass(active), "no-underline")}>
                {pick(p.titleFr, p.titleAr)}
                {p.needsReview ? (
                  <span className="bg-avis size-1.5 rounded-full" role="img" aria-label={t("pages.review")} title={t("pages.review")} />
                ) : !p.isPublished ? (
                  <span className="text-encre-2 text-xs font-normal">{t("pages.draft")}</span>
                ) : null}
              </Link>
            );
          })}
          {creating && (
            <span aria-current="page" data-active className={tabClass(true)}>
              {t("pages.new")}
            </span>
          )}
        </nav>
      )}

      {outlet ? (
        <Outlet />
      ) : (
        <div className="border-trait bg-nacre rounded-xs border">
          <EmptyState title={t("pages.empty")} action={<Link to="/admin/pages/nouvelle" className={buttonClass("primary")}>{t("pages.new")}</Link>} />
        </div>
      )}
    </div>
  );
}
