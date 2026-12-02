import { Link } from "react-router";
import type { Settings } from "~/types/store";
import { useLocale } from "~/lib/use-locale";
import { whatsappLink } from "~/lib/phone";
import { HoursTable } from "./hours";

export function Footer({ settings }: { settings: Settings }) {
  const { t, path, locale } = useLocale();
  const s = settings.store;
  const col = "text-ivoire mb-4 micro";
  const link = "text-fumee hover:text-ivoire no-underline";
  return (
    <footer className="border-ligne text-fumee mt-24 border-t text-sm">
      <div className="mx-auto grid max-w-330 gap-10 px-4 py-16 sm:px-8 md:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_1.3fr]">
        <div>
          <img src="/brand/logo-horizontal-dark.svg" alt="Amir Parfume" width={140} height={51} className="h-12 w-auto" loading="lazy" />
          <p className="mt-4 max-w-[34ch]">{t("footer.about")}</p>
          {s && (
            <address className="mt-4 not-italic">
              {locale === "ar" ? s.addressAr : s.addressFr}
              <br />
              <a href={`tel:${s.phone}`} className={`${link} num`} dir="ltr">0{s.phone.replace(/^\+213/, "").replace(/(\d{3})(\d{2})(\d{2})(\d{2})/, "$1 $2 $3 $4")}</a>
            </address>
          )}
        </div>
        <div>
          <h2 className={col}>{t("footer.shop")}</h2>
          <ul className="grid gap-2">
            <li><Link to={path("/parfums/homme")} className={link}>{t("nav.homme")}</Link></li>
            <li><Link to={path("/parfums/femme")} className={link}>{t("nav.femme")}</Link></li>
            <li><Link to={path("/parfums/mixte")} className={link}>{t("nav.mixte")}</Link></li>
            <li><Link to={path("/marques")} className={link}>{t("nav.brands")}</Link></li>
            <li><Link to={path("/favoris")} className={link}>{t("nav.wishlist")}</Link></li>
          </ul>
        </div>
        <div>
          <h2 className={col}>{t("footer.help")}</h2>
          <ul className="grid gap-2">
            <li><Link to={path("/suivi")} className={link}>{t("nav.track")}</Link></li>
            <li><Link to={path("/page/livraison-retours")} className={link}>{t("footer.delivery")}</Link></li>
            <li><Link to={path("/page/faq")} className={link}>{t("footer.faq")}</Link></li>
            <li><Link to={path("/page/a-propos")} className={link}>{t("footer.about2")}</Link></li>
            <li><Link to={path("/page/contact")} className={link}>{t("footer.contact")}</Link></li>
            {s && <li><a href={whatsappLink(s.whatsapp)} className={link}>WhatsApp</a></li>}
          </ul>
        </div>
        <div>
          <h2 className={col}>{t("hours.title")}</h2>
          {settings.hours && <HoursTable hours={settings.hours} className="text-sm" />}
        </div>
      </div>
      <div className="border-ligne mx-auto flex max-w-330 flex-wrap justify-between gap-4 border-t px-4 py-6 sm:px-8">
        <span>{t("footer.rights", { year: new Date().getFullYear() })}</span>
        <span className="flex flex-wrap gap-4">
          <Link to={path("/page/cgv")} className={link}>{t("footer.terms")}</Link>
          <Link to={path("/page/confidentialite")} className={link}>{t("footer.privacy")}</Link>
          {settings.socials?.instagram && <a href={settings.socials.instagram} className={link} rel="noopener">Instagram</a>}
          {settings.socials?.tiktok && <a href={settings.socials.tiktok} className={link} rel="noopener">TikTok</a>}
        </span>
      </div>
    </footer>
  );
}
