import { data } from "react-router";
import type { Route } from "./+types/not-found";
import { EmptyState } from "~/components/store/empty-state";
import { localeFromPath } from "~/lib/i18n";
import { translator } from "~/lib/i18n/translate";
import { pageTitle } from "~/lib/seo";
import { useLocale } from "~/lib/use-locale";

export function loader() {
  return data(null, { status: 404 });
}

export function meta({ location, matches }: Route.MetaArgs) {
  return [{ title: pageTitle(translator(matches)("notFound.title"), localeFromPath(location.pathname)) }, { name: "robots", content: "noindex" }];
}

export default function NotFound() {
  const { t } = useLocale();
  return (
    <div className="mx-auto max-w-330 px-4 pt-8 pb-16 sm:px-8 lg:pt-12">
      <h1 className="page-title">{t("notFound.title")}</h1>
      <EmptyState text={t("notFound.body")} />
    </div>
  );
}
