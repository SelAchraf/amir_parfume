import { Link } from "react-router";
import type { Route } from "./+types/pages";
import { pages } from "~/services/admin";
import { Badge, EmptyState, PageHeader } from "~/components/admin/ui";
import { formatDateTime } from "~/components/admin/labels";

export const meta: Route.MetaFunction = () => [{ title: "Pages — Amir Parfume" }];

export async function clientLoader() {
  return { items: await pages.list() };
}

export default function Pages({ loaderData }: Route.ComponentProps) {
  const { items } = loaderData;
  const toReview = items.filter((p) => p.needsReview).length;
  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Pages"
        description={toReview ? <span className="num">{toReview} page(s) rédigée(s) automatiquement à relire avant publication.</span> : "Textes d’information du site, en français et en arabe."}
        actions={<Link to="/admin/pages/nouvelle" className="bg-encre text-blanc inline-flex h-10 items-center rounded-xs px-4 text-sm font-semibold no-underline hover:bg-black">Nouvelle page</Link>}
      />
      <div className="border-trait bg-blanc rounded-xs border">
        {items.length === 0 ? (
          <EmptyState title="Aucune page" />
        ) : (
          <ul className="divide-trait divide-y">
            {items.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <span>
                  <Link to={`/admin/pages/${p.id}`} className="font-semibold no-underline hover:underline">{p.titleFr}</Link>
                  <span className="text-encre-2 ms-2" lang="ar" dir="rtl">{p.titleAr}</span>
                  <span className="text-encre-2 block text-xs">
                    /page/{p.slug} · modifiée le <span className="num">{formatDateTime(p.updatedAt)}</span>
                  </span>
                </span>
                <span className="flex gap-1">
                  {p.needsReview && <Badge tone="warning">À relire</Badge>}
                  <Badge tone={p.isPublished ? "success" : "neutral"}>{p.isPublished ? "Publiée" : "Brouillon"}</Badge>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
