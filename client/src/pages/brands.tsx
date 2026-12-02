import { Link } from "react-router";
import type { Route } from "./+types/brands";
import { store } from "~/services/store";
import { localeFromPath } from "~/lib/i18n";
import { translator } from "~/lib/i18n/translate";
import { buildMeta, pageTitle } from "~/lib/seo";
import { useLocale } from "~/lib/use-locale";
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
      <h1 className="font-display opsz-60 text-[clamp(2.4rem,6vw,4.25rem)] leading-[1.02]">{t("brands.title")}</h1>
      <p className="text-brume mt-3">{t("brands.lede")}</p>
      <ul className="mt-10 grid sm:grid-cols-2">
        {loaderData.brands.map((b) => (
          <li key={b.slug} className="border-ligne border-b sm:odd:border-e sm:odd:pe-8 sm:even:ps-8">
            <Link to={path(`/marques/${b.slug}`)} className="group flex items-baseline justify-between gap-4 py-5 no-underline">
              <span className="font-display opsz-24 group-hover:text-accent text-[clamp(1.6rem,3vw,2.25rem)] leading-tight transition-colors">{b.name}</span>
              <span className="text-brume flex items-center gap-3 text-sm">
                <span className="num">{t("brands.count", { count: b.count })}</span>
                <Icon name="arrow" className="flip-rtl size-4" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
