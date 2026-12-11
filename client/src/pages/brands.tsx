import { Link } from "react-router";
import type { Route } from "./+types/brands";
import { store } from "~/services/store";
import { localeFromPath } from "~/lib/i18n";
import { translator } from "~/lib/i18n/translate";
import { buildMeta, pageTitle } from "~/lib/seo";
import { useLocale } from "~/lib/use-locale";
import { BrandLogo } from "~/components/store/brand-logo";

export async function loader() {
  return { brands: (await store.brands()).items };
}

export function meta({ location, matches }: Route.MetaArgs) {
  const locale = localeFromPath(location.pathname);
  const t = translator(matches);
  return buildMeta({ title: pageTitle(t("brands.title"), locale), description: t("brands.lede"), pathname: location.pathname, locale });
}

export default function Brands({ loaderData }: Route.ComponentProps) {
  const { t, path } = useLocale();
  return (
    <div className="mx-auto max-w-330 px-4 pt-8 pb-16 sm:px-8 lg:pt-12">
      <h1 className="page-title">{t("brands.title")}</h1>
      <p className="text-brume mt-3">{t("brands.lede")}</p>
      <ul className="mt-10 grid md:grid-cols-2">
        {loaderData.brands.map((b) => (
          <li key={b.slug} className="border-ligne border-b md:odd:border-e md:odd:pe-8 md:even:ps-8">
            <Link to={path(`/marques/${b.slug}`)} className="group flex flex-wrap items-center gap-4 py-4 no-underline sm:gap-6">
              <BrandLogo brand={b} sizes="(min-width: 640px) 128px, 96px" className="w-24 sm:w-32" />
              <span className="min-w-0 flex-[1_1_10rem]">
                <span className="font-display opsz-24 group-hover:text-accent block text-h3 break-words sm:text-3xl leading-tight transition-colors">{b.name}</span>
                <span className="text-brume num text-sm">{t("listing.count", { count: b.count })}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
