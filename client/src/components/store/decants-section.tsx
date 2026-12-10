import { Link } from "react-router";
import type { Home } from "~/types/store";
import { useLocale } from "~/lib/use-locale";
import { ProductCard } from "~/components/product/product-card";
import { Icon } from "./icons";

/**
 * D-086, the home page's closing section: décants, the cheapest way into a perfume. From `lg` up: the editorial
 * picture on the start side, the text and the button beside it, then one row of four cards across the width. On
 * phones the button comes after the cards. The picture is mirrored for Arabic so the vials face the text, and ships
 * as pre-encoded WebP in /public/home like the hero (D-074): the site's own picture, not a catalogue upload.
 * Hidden when no perfume is sold as a décant.
 */
export function DecantsSection({ decants }: { decants: Home["decants"] }) {
  const { t, path, price, locale } = useLocale();
  if (!decants.products.length) return null;
  const rtl = locale === "ar" ? "-rtl" : "";
  return (
    // Last on the page: the negative margin takes back the footer's own, so the band sits on the footer's hairline.
    <section aria-labelledby="h-decants" className="bg-poudre -mb-24 py-16 lg:py-28">
      <div className="mx-auto grid max-w-330 gap-y-8 px-4 sm:px-8 lg:grid-cols-12 lg:gap-x-12 lg:gap-y-0">
        <div className="overflow-hidden lg:col-span-5 lg:row-span-2">
          <img
            src={`/home/decants${rtl}-800.webp`}
            srcSet={[800, 1280, 2000].map((w) => `/home/decants${rtl}-${w}.webp ${w}w`).join(", ")}
            sizes="(min-width: 1320px) 500px, (min-width: 1024px) 38vw, 92vw"
            width={2000}
            height={1129}
            alt={t("decants.imageAlt")}
            loading="lazy"
            decoding="async"
            className="settle-in aspect-[16/10] size-full object-cover"
          />
        </div>
        <div className="lg:col-span-7 lg:col-start-6 lg:self-end">
          <h2 id="h-decants" className="section-title rtl:leading-[1.5]">{t("nav.decants")}</h2>
          <p className="text-brume mt-4 max-w-[46ch] text-lg">{t("decants.intro")}</p>
          {decants.minPrice != null && (
            <p className="mt-4 text-lg">
              {t("decants.from")} <bdi className="num font-semibold">{price(decants.minPrice)}</bdi>
            </p>
          )}
        </div>
        <ul className="grid grid-cols-2 gap-x-3 gap-y-10 sm:gap-x-5 lg:col-span-12 lg:mt-16 lg:grid-cols-4">
          {decants.products.map((c) => (
            <li key={c.id}>
              <ProductCard card={c} />
            </li>
          ))}
        </ul>
        <div className="lg:col-span-7 lg:col-start-6 lg:row-start-2 lg:pt-6">
          <Link to={path("/decants")} prefetch="intent" className="btn-primary h-12 px-6 text-base max-sm:w-full">
            {t("decants.cta")} <Icon name="arrow" className="flip-rtl size-4.5" />
          </Link>
        </div>
      </div>
    </section>
  );
}
