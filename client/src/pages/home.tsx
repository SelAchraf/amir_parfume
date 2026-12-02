import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import type { Route } from "./+types/home";
import { localeFromPath } from "~/lib/i18n";
import { alternatePath } from "~/lib/paths";
import { buildMeta } from "~/lib/seo";
import { whatsappLink } from "~/lib/phone";
import { STORE } from "~/lib/store";

export function meta({ location }: Route.MetaArgs) {
  const locale = localeFromPath(location.pathname);
  return buildMeta({
    title:
      locale === "ar"
        ? "امير للعطور — المحمدية، الجزائر"
        : "Amir Parfume — Parfumerie à Mohammadia, Alger",
    description:
      locale === "ar"
        ? "عطور العود الشرقية والعطور العالمية والبدائل المستوحاة. الدفع عند الاستلام في 69 ولاية."
        : "Ouds orientaux, grands parfums et inspirations. Paiement à la livraison dans les 69 wilayas.",
    pathname: location.pathname,
    locale,
  });
}

/** Phase 2 holding page. Replaced by the « Vitrine » home in Phase 4. */
export default function Home() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language === "ar" ? "ar" : "fr";
  const other = locale === "ar" ? "fr" : "ar";
  return (
    <div className="relative isolate flex min-h-svh flex-col overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(46% 38% at 70% 30%, rgb(245 242 236 / 0.09), transparent 70%), conic-gradient(from 180deg at 70% -8%, transparent 168deg, rgb(245 242 236 / 0.06) 176deg, rgb(245 242 236 / 0.1) 180deg, rgb(245 242 236 / 0.06) 184deg, transparent 192deg)",
        }}
      />
      <header className="mx-auto flex w-full max-w-[1320px] items-center justify-between px-4 py-5 sm:px-8">
        <img
          src="/brand/logo-horizontal-dark.svg"
          alt="Amir Parfume"
          width={126}
          height={46}
          className="h-11 w-auto"
        />
        <Link
          to={alternatePath(locale === "ar" ? "/ar" : "/", other)}
          lang={other}
          aria-label={t("nav.switchLanguageLabel")}
          className="border-ligne text-fumee hover:text-ivoire hover:border-fumee-fonce rounded-xs border px-3 py-1.5 text-sm no-underline transition-colors"
        >
          {t("nav.switchLanguage")}
        </Link>
      </header>

      <main className="mx-auto grid w-full max-w-[1320px] flex-1 content-end px-4 pb-16 sm:px-8 sm:pb-24">
        <h1 className="text-display opsz-60 max-w-[14ch]">{t("home.title")}</h1>
        <p className="text-fumee mt-6 max-w-[46ch] text-lg">{t("home.body")}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <a
            href={whatsappLink(STORE.whatsapp)}
            className="bg-accent text-noir hover:bg-accent-vif inline-flex h-12 items-center rounded-xs px-6 text-sm font-semibold no-underline transition-colors"
          >
            {t("home.whatsapp")}
          </a>
          <a
            href={STORE.mapsUrl}
            className="border-ligne hover:border-fumee inline-flex h-12 items-center rounded-xs border px-6 text-sm font-semibold no-underline transition-colors"
          >
            {t("home.directions")}
          </a>
        </div>
        <p className="text-fumee border-ligne mt-14 border-t pt-5 text-sm">
          {STORE.address[locale]} ·{" "}
          <span className="num" dir="ltr">
            {STORE.phoneDisplay}
          </span>
        </p>
      </main>
    </div>
  );
}
