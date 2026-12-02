import { api } from "~/services/api";
import { SITE_URL } from "~/lib/seo";
import { buildSitemap, type SitemapData } from "~/lib/sitemap";

/** /sitemap.xml, built on the server from the live catalogue (SEO.md §5). */
export async function loader() {
  const data = await api.get<SitemapData>("/store/sitemap");
  return new Response(buildSitemap(data, SITE_URL), {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}
