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
  return [{ title: ar ? "الصفحة غير موجودة — امير للعطور" : "Page introuvable — Amir Parfume" }, { name: "robots", content: "noindex" }];
}

export default function NotFound() {
  return <NotFoundView />;
}

/** Shared 404 / 410 view (also used by route error boundaries). */
export function NotFoundView({ gone }: { gone?: boolean }) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language === "ar" ? "ar" : "fr";
  return (
    <div className="mx-auto max-w-330 px-4 py-24 sm:px-8">
      <p className="num text-brume text-sm">{gone ? 410 : 404}</p>
      <h1 className="font-display opsz-60 mt-2 text-[clamp(2.4rem,6vw,4rem)] leading-[1.02]">{t(gone ? "gone.title" : "notFound.title")}</h1>
      <p className="text-brume mt-4 max-w-[52ch]">{t(gone ? "gone.body" : "notFound.body")}</p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link to={localizePath("/parfums", locale)} className="btn-primary h-12 px-6">{t("cart.emptyCta")}</Link>
        <Link to={localizePath("/", locale)} className="btn-ghost h-12 px-6">{t("notFound.back")}</Link>
      </div>
    </div>
  );
}
