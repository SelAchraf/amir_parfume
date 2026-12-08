export type CmsSection = { id: string; title: string; html: string };
export type CmsContent = { intro: string | null; lead: string; sections: CmsSection[] };

const ENTITIES: Record<string, string> = { "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " ", "&amp;": "&" };

/** Text of a sanitized fragment, for headings, JSON-LD and the meta description. */
export const plainText = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&(?:lt|gt|quot|#39|nbsp|amp);/g, (e) => ENTITIES[e] ?? e)
    .replace(/ +(?=[.,)])/g, "")
    .replace(/[ \n\t]+/g, " ")
    .trim();

const anchor = (title: string) =>
  title
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/**
 * Cuts sanitized CMS HTML at its <h2>s. The first paragraph, when it comes before any <h2>, becomes the page intro.
 * Anchor ids are made here, on the server, so the sanitizer's allow-list needs no `id` (Arabic titles get `section-n`).
 * `clean` closes whatever tags the cut left open.
 */
export function splitCms(html: string, clean: (html: string) => string = (h) => h): CmsContent {
  const [before = "", ...rest] = html.split("<h2>");
  const first = /^\s*<p>([\s\S]*?)<\/p>/.exec(before);
  const used = new Set<string>();
  const sections = rest.flatMap((part, i) => {
    const end = part.indexOf("</h2>");
    const title = plainText(part.slice(0, end));
    if (!title) return [];
    const base = anchor(title) || `section-${i + 1}`;
    const id = used.has(base) ? `${base}-${i + 1}` : base;
    used.add(id);
    return [{ id, title, html: clean(part.slice(end + 5)) }];
  });
  return { intro: first?.[1] ?? null, lead: clean(first ? before.slice(first[0].length) : before).trim(), sections };
}
