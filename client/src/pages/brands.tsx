import { Link } from "react-router";
import type { Route } from "./+types/brands";
import { store } from "~/services/store";
import { localeFromPath } from "~/lib/i18n";
import { translator } from "~/lib/i18n/translate";
import { buildMeta, pageTitle } from "~/lib/seo";
import { useLocale } from "~/lib/use-locale";
import { BrandLogo } from "~/components/store/brand-logo";
import { Icon } from "~/components/store/icons";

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
      <h1 className="font-display opsz-60 text-[clamp(2.4rem,6vw,4.25rem)] leading-[1.02] rtl:leading-[1.5]">{t("brands.title")}</h1>
      <p className="text-brume mt-3">{t("brands.lede")}</p>
      <ul className="mt-10 grid sm:grid-cols-2">
        {loaderData.brands.map((b) => (
          <li key={b.slug} className="border-ligne border-b sm:odd:border-e sm:odd:pe-8 sm:even:ps-8">
            <Link to={path(`/marques/${b.slug}`)} className="group flex items-center gap-4 py-4 no-underline sm:gap-6">
              <BrandLogo brand={b} sizes="(min-width: 640px) 128px, 96px" className="w-24 sm:w-32" />
              <span className="min-w-0 flex-1">
                <span className="font-display opsz-24 group-hover:text-accent block text-[clamp(1.35rem,2.4vw,1.875rem)] leading-tight transition-colors">{b.name}</span>
                <span className="text-brume num text-sm">{t("listing.count", { count: b.count })}</span>
              </span>
              <Icon name="arrow" className="flip-rtl text-brume group-hover:text-accent size-4 shrink-0 transition-colors" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
