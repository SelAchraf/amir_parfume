import sanitizeHtml from "sanitize-html";
import type { Route } from "./+types/cms";
import { followMoves, store } from "~/services/store";
import { localeFromPath } from "~/lib/i18n";
import { translator } from "~/lib/i18n/translate";
import { pageTitle } from "~/lib/seo";
import { cmsMeta, excerpt, storeJsonLdFromApi } from "~/lib/seo.server";
import { frenchSpaces } from "~/lib/format";
import { plainText, splitCms } from "~/lib/cms-sections";
import { useLocale } from "~/lib/use-locale";
import { useShell } from "~/app/locale-boundary";
import { Breadcrumbs } from "~/components/store/breadcrumbs";
import { ContactDetails, DeliveryFees, FaqList, HelpNav, HelpSection, HelpToc, NeedHelp, OrderSteps, Prose } from "~/components/store/help";

const ALLOWED: sanitizeHtml.IOptions = {
  allowedTags: ["h2", "h3", "p", "strong", "em", "ul", "ol", "li", "a", "br", "blockquote"],
  allowedAttributes: { a: ["href", "rel", "target"] },
  allowedSchemes: ["https", "mailto", "tel"],
  transformTags: { a: sanitizeHtml.simpleTransform("a", { rel: "noopener" }) },
};

/** Legal texts: the only pages where the date matters to the reader. */
const DATED = new Set(["cgv", "confidentialite"]);

/** Loaders run on the server only, so sanitize-html never ships to the browser. */
export async function loader({ params, request }: Route.LoaderArgs) {
  const locale = localeFromPath(new URL(request.url).pathname);
  const [page, wilayas] = await Promise.all([
    followMoves(() => store.page(params.slug), (s) => `/page/${s}`, locale),
    // The page still reads well without the fees, so a failure here only hides them.
    params.slug === "livraison-retours" ? store.delivery().then((r) => r.items, () => []) : [],
  ]);
  const { bodyFr, bodyAr, ...info } = page;
  // Phone numbers stay on one line.
  const clean = (h: string) => sanitizeHtml(h, ALLOWED).replace(/\+213(?: \d{2,3}){4}/g, (n) => n.replaceAll(" ", "\u00a0"));
  const html = locale === "ar" ? clean(bodyAr) : frenchSpaces(clean(bodyFr));
  const weekday = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "Africa/Algiers" }).format(new Date());
  return {
    page: info,
    content: splitCms(html, clean),
    meta: cmsMeta({
      page: info,
      excerpt: excerpt(html),
      faq: params.slug === "faq" ? splitCms(html, clean).sections.map((f) => ({ title: f.title, text: plainText(f.html) })) : [],
      store: params.slug === "contact" ? await storeJsonLdFromApi().catch(() => null) : null,
      pathname: new URL(request.url).pathname,
      locale,
    }),
    wilayas,
    today: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(weekday),
  };
}

export function meta({ loaderData: d, location, matches }: Route.MetaArgs) {
  return d?.meta ?? [{ title: pageTitle(translator(matches)("notFound.title"), localeFromPath(location.pathname)) }, { name: "robots", content: "noindex" }];
}

export default function Cms({ loaderData }: Route.ComponentProps) {
  // Keyed: the wilaya filter and open questions must not carry over to the next help page.
  return <HelpPage key={loaderData.page.slug} {...loaderData} />;
}

function HelpPage({ page, content, wilayas, today }: Route.ComponentProps["loaderData"]) {
  const { t, locale, pick } = useLocale();
  const { settings } = useShell();
  const { slug } = page;
  const title = pick(page.titleFr, page.titleAr);
  const delivery = slug === "livraison-retours";
  const isFaq = slug === "faq";
  const { lead, sections } = content;
  // Pages that open on a heading have no paragraph to borrow.
  const intro = content.intro ?? (delivery ? t("help.introDelivery") : isFaq ? t("help.introFaq") : null);
  // Delivery: the order steps and the fees follow the first CMS section, before returns.
  const extra = delivery
    ? [
        { id: "etapes", title: t("help.stepsTitle"), body: <OrderSteps /> },
        ...(wilayas.length ? [{ id: "frais", title: t("help.feesTitle"), body: <DeliveryFees wilayas={wilayas} /> }] : []),
      ]
    : [];
  const parts = isFaq ? [] : sections.map((s) => ({ id: s.id, title: s.title, body: <Prose html={s.html} /> }));
  parts.splice(1, 0, ...extra);
  const toc = parts.length > 2 ? parts.map(({ id, title }) => ({ id, title })) : [];
  const dtf = new Intl.DateTimeFormat(locale === "ar" ? "ar-DZ" : "fr-FR", { dateStyle: "long", timeZone: "Africa/Algiers" });
  return (
    <div className="mx-auto min-h-[60svh] max-w-330 px-4 pt-8 pb-16 sm:px-8 lg:pt-12">
      <Breadcrumbs links={[{ label: t("footer.help") }]} current={title} />
      <header className="lg:border-ligne pb-6 lg:border-b lg:pb-10">
        <h1 className="page-title wrap-break-word">{title}</h1>
        {intro && <p className="text-brume mt-4 max-w-[60ch] text-lg leading-relaxed" dangerouslySetInnerHTML={{ __html: intro }} />}
        {DATED.has(slug) && <p className="text-brume mt-3 text-sm">{t("cms.updated", { date: dtf.format(new Date(page.updatedAt)) })}</p>}
      </header>
      <div className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-x-16 lg:pt-10">
        <HelpNav slug={slug} toc={toc} />
        <div className={`min-w-0 max-lg:pt-8 ${slug === "contact" ? "" : "max-w-160"}`}>
          {toc.length > 0 && <HelpToc toc={toc} />}
          {lead && <Prose html={lead} className="mb-8" />}
          {isFaq && <FaqList items={sections} />}
          {parts.length > 0 && <div>{parts.map((p) => <HelpSection key={p.id} id={p.id} title={p.title}>{p.body}</HelpSection>)}</div>}
          {slug === "contact" ? <ContactDetails settings={settings} /> : <NeedHelp settings={settings} today={today} />}
        </div>
      </div>
    </div>
  );
}
