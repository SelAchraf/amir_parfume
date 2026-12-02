import { data, Link } from "react-router";
import { useTranslation } from "react-i18next";
import type { Route } from "./+types/not-found";
import { localeFromPath } from "~/lib/i18n";
import { localizePath } from "~/lib/paths";

export function loader() {
  return data(null, { status: 404 });
}

export function meta({ location }: Route.MetaArgs) {
  const ar = localeFromPath(location.pathname) === "ar";
  return [
    { title: ar ? "الصفحة غير موجودة — امير للعطور" : "Page introuvable — Amir Parfume" },
    { name: "robots", content: "noindex" },
  ];
}

export default function NotFound() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language === "ar" ? "ar" : "fr";
  return (
    <main className="mx-auto max-w-2xl px-4 py-24">
      <p className="num text-fumee text-sm">404</p>
      <h1 className="text-h2 opsz-40 mt-2">{t("notFound.title")}</h1>
      <p className="text-fumee mt-4">{t("notFound.body")}</p>
      <Link to={localizePath("/", locale)} className="text-accent mt-8 inline-block">
        {t("notFound.back")}
      </Link>
    </main>
  );
}
