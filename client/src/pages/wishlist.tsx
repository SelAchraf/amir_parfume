import type { Route } from "./+types/wishlist";
import { localeFromPath } from "~/lib/i18n";
import { translator } from "~/lib/i18n/translate";
import { pageTitle } from "~/lib/seo";
import { useLocale } from "~/lib/use-locale";
import { useWishlist } from "~/features/wishlist/wishlist";
import { ProductCard } from "~/components/product/product-card";

export function meta({ location, matches }: Route.MetaArgs) {
  const locale = localeFromPath(location.pathname);
  return [{ title: pageTitle(translator(matches)("wishlist.title"), locale) }, { name: "robots", content: "noindex,follow" }];
}

export default function Wishlist() {
  const { t } = useLocale();
  const { items } = useWishlist();
  return (
    <div className="mx-auto max-w-330 px-4 pt-8 pb-16 sm:px-8 lg:pt-12">
      <h1 className="font-display opsz-60 text-[clamp(2.4rem,6vw,4rem)] leading-[1.02]">{t("wishlist.title")}</h1>
      <p className="text-fumee mt-3 text-sm">{t("wishlist.note")}</p>
      {items.length === 0 ? (
        <p className="text-fumee mt-10 max-w-[52ch]">{t("wishlist.empty")}</p>
      ) : (
        <ul className="mt-10 grid grid-cols-2 gap-x-3 gap-y-10 sm:gap-x-5 lg:grid-cols-4">
          {items.map((c) => <li key={c.id}><ProductCard card={c} /></li>)}
        </ul>
      )}
    </div>
  );
}
