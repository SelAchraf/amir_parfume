import { SITE_URL } from "~/lib/seo";
import { buildRobots } from "~/lib/sitemap";

/** /robots.txt. Set SITE_NOINDEX=1 on staging so it is never indexed (DEPLOYMENT.md). */
export function loader() {
  return new Response(buildRobots(SITE_URL, { noindex: process.env.SITE_NOINDEX === "1" }), {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=86400" },
  });
}
