import { Link } from "react-router";
import type { Settings } from "~/types/store";
import { useLocale } from "~/lib/use-locale";
import { formatAlgerianMobile, whatsappLink } from "~/lib/phone";
import { HELP_PAGES } from "./help-pages";
import { HoursTable } from "./hours";
import { Icon } from "./icons";

const DEVELOPER_URL = "https://www.linkedin.com/in/mohamed-achraf-selougha-79886836a/";

const SOCIALS = [
  { id: "facebook", label: "Facebook" },
  { id: "instagram", label: "Instagram" },
  { id: "tiktok", label: "TikTok" },
] as const;

export function Footer({ settings }: { settings: Settings }) {
  const { t, path, locale } = useLocale();
  const s = settings.store;
  const col = "text-prune mb-2 font-sans! text-sm font-semibold! lg:mb-3";
  const link = "text-link text-brume inline-flex min-h-11 min-w-11 items-center lg:pointer-fine:min-h-8";
  const contact = "text-link text-brume inline-flex min-h-11 items-center gap-2.5";
  return (
    <footer className="border-ligne text-brume @container mt-24 border-t text-sm">
      <div className="narrow-1col mx-auto grid max-w-330 grid-cols-2 gap-x-6 gap-y-10 px-4 py-16 sm:px-8 lg:grid-cols-[1.3fr_1fr_1fr_1.3fr]">
        <div className="max-lg:col-span-2">
          <img src="/brand/logo-horizontal-light.svg" alt="Amir Parfume" width={140} height={51} className="h-12 w-auto" loading="lazy" />
          <p className="mt-4 max-w-[34ch]">{t("footer.about")}</p>
          {s && (
            <address className="mt-2 grid justify-items-start not-italic">
              <a href={s.mapsUrl} target="_blank" rel="noopener" className={contact}>
                <Icon name="pin" className="size-5 shrink-0" />
                <span>{locale === "ar" ? s.addressAr : s.addressFr}<span className="sr-only"> (Google Maps)</span></span>
              </a>
              <a href={whatsappLink(s.whatsapp)} target="_blank" rel="noopener" className={contact}>
                <Icon name="whatsapp" className="size-5 shrink-0" />
                <span><span className="num" dir="ltr">{formatAlgerianMobile(s.whatsapp)}</span><span className="sr-only"> (WhatsApp)</span></span>
              </a>
              {s.email && (
                <a href={`mailto:${s.email}`} className={`${contact} max-w-full`}>
                  <Icon name="mail" className="size-5 shrink-0" />
                  <bdi dir="ltr" className="min-w-0 wrap-anywhere">{s.email}</bdi>
                </a>
              )}
            </address>
          )}
        </div>
        <div>
          <h2 className={col}>{t("footer.shop")}</h2>
          <ul className="grid">
            <li><Link to={path("/parfums/homme")} className={link}>{t("nav.homme")}</Link></li>
            <li><Link to={path("/parfums/femme")} className={link}>{t("nav.femme")}</Link></li>
            <li><Link to={path("/parfums/mixte")} className={link}>{t("nav.mixte")}</Link></li>
            <li><Link to={path("/marques")} className={link}>{t("nav.brands")}</Link></li>
          </ul>
        </div>
        <div>
          <h2 className={col}>{t("footer.help")}</h2>
          <ul className="grid">
            <li><Link to={path("/suivi")} className={link}>{t("nav.track")}</Link></li>
            {HELP_PAGES.map((p) => <li key={p.slug}><Link to={path(`/page/${p.slug}`)} className={link}>{t("footer" in p ? p.footer : p.label)}</Link></li>)}
          </ul>
        </div>
        <div className="max-lg:col-span-2">
          <h2 className={col}>{t("hours.title")}</h2>
          {settings.hours && <HoursTable hours={settings.hours} className="text-sm" />}
        </div>
      </div>
      <div className="border-ligne mx-auto flex max-w-330 flex-wrap items-center justify-between gap-x-4 border-t px-4 py-4 sm:px-8">
        <p className="text-pretty">
          {t("footer.rights", { year: new Date().getFullYear() })} {t("footer.developedBy")}{" "}
          <a href={DEVELOPER_URL} target="_blank" rel="noopener" dir="ltr" className="text-link text-brume py-3.5 font-bold whitespace-nowrap">SMA Tech</a>
        </p>
        <span className="flex flex-wrap gap-x-4">
          {SOCIALS.map(({ id, label }) => {
            const url = settings.socials?.[id];
            return url && (
              <a key={id} href={url} target="_blank" rel="noopener" className={`${link} gap-2`}>
                <Icon name={id} className="size-5 shrink-0" /> {label}
              </a>
            );
          })}
        </span>
      </div>
    </footer>
  );
}
