import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";
import type { Settings, Wilaya } from "~/types/store";
import type { CmsSection } from "~/lib/cms-sections";
import { formatAlgerianMobile, whatsappLink } from "~/lib/phone";
import { deliveryDays } from "~/lib/i18n/translate";
import { useLocale } from "~/lib/use-locale";
import { HELP_PAGES } from "./help-pages";
import { HoursTable } from "./hours";
import { Icon, type IconName } from "./icons";

export type TocItem = { id: string; title: string };
const H2 = "font-display opsz-24 text-2xl leading-tight wrap-break-word lg:text-3xl rtl:leading-normal";

/** Sanitized CMS HTML (allow-list in the loader, SECURITY.md). */
export const Prose = ({ html, className = "" }: { html: string; className?: string }) => (
  <div className={`prose-amir ${className}`} dangerouslySetInnerHTML={{ __html: html }} />
);

/** A titled, linkable part of a help page, ruled off from the one before. Focusable so the page list can move the keyboard here. */
export function HelpSection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} tabIndex={-1} aria-labelledby={`h-${id}`} className="border-ligne scroll-mt-16 border-t py-10 outline-none first:border-t-0 first:pt-0 lg:py-12">
      <h2 id={`h-${id}`} className={H2}>{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** The section being read: the first one inside the upper part of the screen. */
function useActiveSection(toc: TocItem[]) {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    const seen = new Set<string>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) seen.add(e.target.id);
          else seen.delete(e.target.id);
        }
        const first = toc.find((s) => seen.has(s.id));
        if (first) setActive(first.id);
      },
      { rootMargin: "-80px 0px -65% 0px" },
    );
    for (const s of toc) {
      const el = document.getElementById(s.id);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, [toc]);
  return active;
}

function TocLinks({ toc, active, className }: { toc: TocItem[]; active?: string | null; className: string }) {
  return toc.map((s) => (
    <li key={s.id}>
      <Link
        to={`#${s.id}`}
        aria-current={active === s.id ? "location" : undefined}
        onClick={() => document.getElementById(s.id)?.focus({ preventScroll: true })}
        className={`text-link text-brume aria-[current]:text-accent flex items-center ${className}`}
      >
        {s.title}
      </Link>
    </li>
  ));
}

/** Help pages: a swipe row on phones, a sticky list from 1024 px with the sections of the current page under its name. */
export function HelpNav({ slug, toc }: { slug: string; toc: TocItem[] }) {
  const { t, path } = useLocale();
  const row = useRef<HTMLUListElement>(null);
  const active = useActiveSection(toc);
  // Bring the current page into the row (never scrolls the page itself).
  useEffect(() => {
    const el = row.current;
    const item = el?.querySelector('[aria-current="page"]');
    if (!el || !item) return;
    const a = el.getBoundingClientRect();
    const b = item.getBoundingClientRect();
    el.scrollLeft += b.left + b.width / 2 - (a.left + a.width / 2);
  }, [slug]);
  return (
    <nav aria-label={t("footer.help")} className="max-lg:border-ligne max-lg:-mx-4 max-lg:border-b sm:max-lg:-mx-8 lg:sticky lg:top-24 lg:self-start">
      <ul ref={row} className="no-scrollbar flex gap-x-6 overflow-x-auto px-4 sm:px-8 lg:grid lg:overflow-visible lg:px-0">
        {HELP_PAGES.map((p) => (
          <li key={p.slug} className="shrink-0">
            <Link
              to={path(`/page/${p.slug}`)}
              aria-current={p.slug === slug ? "page" : undefined}
              className="text-brume hover:text-accent aria-[current]:text-accent aria-[current]:border-accent flex min-h-11 min-w-11 items-center border-b-2 border-transparent text-base whitespace-nowrap no-underline -outline-offset-2 aria-[current]:font-semibold lg:pointer-fine:min-h-10 lg:border-b-0"
            >
              {t(p.label)}
            </Link>
            {p.slug === slug && toc.length > 0 && (
              <ol aria-label={t("help.onThisPage")} className="mb-2 ps-4 max-lg:hidden">
                <TocLinks toc={toc} active={active} className="min-h-8 py-1 text-sm leading-snug pointer-coarse:min-h-11" />
              </ol>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** « Sur cette page », folded, for screens without the side list. */
export function HelpToc({ toc }: { toc: TocItem[] }) {
  const { t } = useLocale();
  return (
    <details className="group border-ligne bg-nacre mb-10 border lg:hidden">
      <summary className="flex min-h-12 list-none items-center justify-between gap-4 px-4 text-base font-semibold [&::-webkit-details-marker]:hidden">
        {t("help.onThisPage")}
        <Icon name="chevron" className="text-brume size-4 shrink-0 group-open:rotate-180" />
      </summary>
      <ol className="border-ligne border-t px-4 py-2">
        <TocLinks toc={toc} className="min-h-11 text-base" />
      </ol>
    </details>
  );
}

/** Questions as native disclosures: they open without JavaScript. */
export function FaqList({ items }: { items: CmsSection[] }) {
  return (
    <div className="border-ligne mb-12 border-t">
      {items.map((q) => (
        <details key={q.id} id={q.id} className="group border-ligne scroll-mt-16 border-b">
          <summary className="hover:text-accent flex min-h-16 list-none items-center justify-between gap-6 py-4 [&::-webkit-details-marker]:hidden">
            <h2 className="font-sans! text-base leading-snug! font-semibold">{q.title}</h2>
            <Icon name="plus" className="text-accent size-5 shrink-0 group-open:hidden" />
            <Icon name="minus" className="text-accent hidden size-5 shrink-0 group-open:block" />
          </summary>
          <Prose html={q.html} className="pe-11 pb-4" />
        </details>
      ))}
    </div>
  );
}

export function OrderSteps() {
  const { t } = useLocale();
  const steps = t("help.steps", { returnObjects: true }) as { title: string; text: string }[];
  return (
    <ol>
      {steps.map((s, i) => (
        <li key={s.title} className="grid grid-cols-[2.5rem_1fr] items-baseline py-3">
          <span aria-hidden className="text-accent text-lg font-semibold">{i + 1}</span>
          <div>
            <h3 className="font-sans! text-base leading-normal! font-semibold">{s.title}</h3>
            <p className="text-brume mt-0.5">{s.text}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Fees and delays of every wilaya, from the delivery settings. The filter is an extra: the full list is in the HTML. */
export function DeliveryFees({ wilayas }: { wilayas: Wilaya[] }) {
  const { t, pick, price } = useLocale();
  const [q, setQ] = useState("");
  const needle = fold(q.trim());
  const rows = wilayas.filter((w) => !needle || fold(`${String(w.code).padStart(2, "0")} ${w.nameFr} ${w.nameAr}`).includes(needle));
  const fee = (on: boolean, da: number) => (on ? <span className="num whitespace-nowrap">{price(da)}</span> : <span className="text-brume">{t("product.unavailable")}</span>);
  return (
    <div>
      <p className="text-brume">{t("help.feesHint")}</p>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("help.findWilaya")} aria-label={t("help.findWilaya")} className="field mt-4 h-12 w-full px-3 text-base outline-none" />
      <div role="region" aria-label={t("help.feesTitle")} tabIndex={0} className="border-ligne bg-nacre relative mt-3 h-112 overflow-y-auto border">
        <table className="w-full border-collapse text-base">
          <thead>
            <tr className="bg-poudre sticky top-0 text-small">
              <th scope="col" className="px-3 py-3 text-start font-semibold sm:px-4">{t("checkout.wilaya")}</th>
              <th scope="col" className="px-2 py-3 text-end font-semibold whitespace-nowrap">{t("product.home")}</th>
              <th scope="col" className="px-3 py-3 text-end font-semibold whitespace-nowrap sm:px-4">{t("product.desk")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((w) => (
              <tr key={w.code} className="border-ligne border-b last:border-b-0">
                <th scope="row" className="px-3 py-2.5 text-start font-normal sm:px-4">
                  <span className="num text-brume me-2">{String(w.code).padStart(2, "0")}</span>
                  {pick(w.nameFr, w.nameAr)}
                  <span className="text-brume block text-small">{deliveryDays(t, w.delayMinDays, w.delayMaxDays)}</span>
                </th>
                <td className="px-2 py-2.5 text-end">{fee(w.homeEnabled, w.homeFeeDa)}</td>
                <td className="px-3 py-2.5 text-end sm:px-4">{fee(w.deskEnabled, w.deskFeeDa)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p role="status" className="text-brume px-4 not-empty:py-4">{rows.length ? "" : t("help.noWilaya")}</p>
      </div>
    </div>
  );
}

/** Contact page: three ways to reach the shop, then hours and map. */
export function ContactDetails({ settings }: { settings: Settings }) {
  const { t, pick } = useLocale();
  const s = settings.store;
  if (!s) return null;
  const ways: { icon: IconName; label: string; value: string; href: string; ltr?: boolean; blank?: boolean }[] = [
    { icon: "pin", label: t("help.address"), value: pick(s.addressFr, s.addressAr), href: s.mapsUrl, blank: true },
    { icon: "phone", label: t("help.phone"), value: formatAlgerianMobile(s.phone), href: `tel:${s.phone}`, ltr: true },
    { icon: "whatsapp", label: "WhatsApp", value: formatAlgerianMobile(s.whatsapp), href: whatsappLink(s.whatsapp), ltr: true, blank: true },
  ];
  return (
    <>
      <ul className="border-ligne bg-nacre divide-ligne grid grid-cols-[minmax(0,1fr)] divide-y border md:grid-cols-3 md:divide-x md:divide-y-0">
        {ways.map((w) => (
          <li key={w.label}>
            <a href={w.href} {...(w.blank ? { target: "_blank", rel: "noopener" } : {})} className="hover:bg-poudre text-prune flex h-full items-center gap-4 p-4 no-underline transition-colors md:flex-col md:items-start md:p-6">
              <Icon name={w.icon} className="text-accent size-6 shrink-0" />
              <span className="min-w-0">
                <span className="text-brume block text-sm">{w.label}</span>
                <span className={`mt-0.5 block font-semibold wrap-break-word ${w.ltr ? "num" : ""}`}>{w.ltr ? <bdi dir="ltr">{w.value}</bdi> : w.value}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
      <div className="mt-12 grid gap-12 xl:grid-cols-2">
        {settings.hours && (
          <section aria-labelledby="h-hours">
            <h2 id="h-hours" className={`${H2} mb-3`}>{t("hours.title")}</h2>
            <HoursTable hours={settings.hours} />
          </section>
        )}
        <iframe
          title={t("cms.map")}
          src={`https://www.google.com/maps?q=${s.geo.lat},${s.geo.lng}&z=16&output=embed`}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          className="border-ligne aspect-4/3 size-full border grayscale-[.6] sepia-[.15]"
        />
      </div>
    </>
  );
}

/** End of every help page except Contact, which is this block in full. `today` is the weekday in Algiers, from the server. */
export function NeedHelp({ settings, today }: { settings: Settings; today: number }) {
  const { t, path } = useLocale();
  const s = settings.store;
  if (!s) return null;
  const h = settings.hours?.find((x) => x.day === today);
  return (
    <section aria-labelledby="h-help" className="bg-poudre p-6 sm:p-8">
      <h2 id="h-help" className={H2}>{t("help.needTitle")}</h2>
      <p className="mt-2">{t("help.needText")}</p>
      {settings.hours && (
        <p className="mt-1">
          {t("help.today")} <bdi dir={!h || h.closed ? undefined : "ltr"} className="num font-semibold whitespace-nowrap">{!h || h.closed ? t("hours.closed") : h.allDay ? t("hours.allDay") : `${h.open} – ${h.close}`}</bdi>
        </p>
      )}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <a href={whatsappLink(s.whatsapp)} target="_blank" rel="noopener" className="btn-primary h-12 px-5 max-sm:w-full"><Icon name="whatsapp" /> WhatsApp</a>
        <a href={`tel:${s.phone}`} className="btn-ghost h-12 px-5 max-sm:w-full">
          <Icon name="phone" /> <span className="sr-only">{t("help.phone")} </span><bdi dir="ltr" className="num">{formatAlgerianMobile(s.phone)}</bdi>
        </a>
        <Link to={path("/page/contact")} className="text-prune inline-flex min-h-11 items-center gap-2 text-sm font-semibold sm:ms-2">
          {t("help.contactLink")} <Icon name="arrow" className="flip-rtl size-4" />
        </Link>
      </div>
    </section>
  );
}
