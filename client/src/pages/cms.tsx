import sanitizeHtml from "sanitize-html";
import type { Route } from "./+types/cms";
import { followMoves, store } from "~/services/store";
import { localeFromPath } from "~/lib/i18n";
import { translator } from "~/lib/i18n/translate";
import { buildMeta, jsonLd, pageTitle } from "~/lib/seo";
import { frenchSpaces } from "~/lib/format";
import { useLocale } from "~/lib/use-locale";
import { useShell } from "~/app/locale-boundary";
import { HoursTable } from "~/components/store/hours";

const ALLOWED: sanitizeHtml.IOptions = {
  allowedTags: ["h2", "h3", "p", "strong", "em", "ul", "ol", "li", "a", "br", "blockquote"],
  allowedAttributes: { a: ["href", "rel", "target"] },
  allowedSchemes: ["https", "mailto", "tel"],
  transformTags: { a: sanitizeHtml.simpleTransform("a", { rel: "noopener" }) },
};

/** Loaders run on the server only, so sanitize-html never ships to the browser. */
export async function loader({ params, request }: Route.LoaderArgs) {
  const locale = localeFromPath(new URL(request.url).pathname);
  const page = await followMoves(() => store.page(params.slug), (s) => `/page/${s}`, locale);
  const html = sanitizeHtml(locale === "ar" ? page.bodyAr : page.bodyFr, ALLOWED);
  // FAQ: every <h2> question followed by its answer paragraphs → FAQPage structured data.
  const faq =
    page.slug === "faq"
      ? [...html.matchAll(/<h2>(.*?)<\/h2>([\s\S]*?)(?=<h2>|$)/g)].map((m) => ({ q: sanitizeHtml(m[1] ?? "", { allowedTags: [] }), a: sanitizeHtml(m[2] ?? "", { allowedTags: [] }).trim() }))
      : [];
  return { page, html, faq };
}

export function meta({ loaderData: d, location, matches }: Route.MetaArgs) {
  const locale = localeFromPath(location.pathname);
  if (!d) return [{ title: pageTitle(translator(matches)("notFound.title"), locale) }, { name: "robots", content: "noindex" }];
  const title = locale === "ar" ? d.page.titleAr : d.page.titleFr;
  const description = (locale === "ar" ? d.page.seoDescAr : d.page.seoDescFr) ?? d.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 155);
  return [
    ...buildMeta({ title: (locale === "ar" ? d.page.seoTitleAr : d.page.seoTitleFr) ?? pageTitle(title, locale), description, pathname: location.pathname, locale }),
    ...(d.faq.length
      ? [jsonLd({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: d.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) })]
      : []),
  ];
}

export default function Cms({ loaderData }: Route.ComponentProps) {
  const { t, locale } = useLocale();
  const { settings } = useShell();
  const { page, html } = loaderData;
  const dtf = new Intl.DateTimeFormat(locale === "ar" ? "ar-DZ" : "fr-FR", { dateStyle: "long", timeZone: "Africa/Algiers" });
  const s = settings.store;
  return (
    <article className="mx-auto min-h-[60svh] max-w-330 px-4 pt-8 pb-16 sm:px-8 lg:pt-12 *:max-w-176">
      <h1 className="font-display opsz-60 text-[clamp(2.4rem,6vw,4rem)] leading-[1.02] rtl:leading-[1.5]">{locale === "ar" ? page.titleAr : page.titleFr}</h1>
      <p className="text-brume mt-3 text-sm">{t("cms.updated", { date: dtf.format(new Date(page.updatedAt)) })}</p>
      <div
        className="prose-amir mt-10"
        // Sanitized on the server with an allow-list (SECURITY.md).
        dangerouslySetInnerHTML={{ __html: locale === "fr" ? frenchSpaces(html) : html }}
      />
      {page.slug === "contact" && s && (
        <div className="mt-12 grid gap-10">
          {settings.hours && <HoursTable hours={settings.hours} />}
          <iframe
            title={t("cms.map")}
            src={`https://www.google.com/maps?q=${s.geo.lat},${s.geo.lng}&z=16&output=embed`}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            className="border-ligne aspect-4/3 w-full border grayscale-[.6] sepia-[.15]"
          />
        </div>
      )}
    </article>
  );
}
