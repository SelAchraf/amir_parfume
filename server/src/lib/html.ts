import sanitizeHtml from "sanitize-html";

/**
 * Allow-list for CMS pages, identical to the storefront renderer (client/src/pages/cms.tsx), which
 * sanitizes again on output. Sanitizing on write keeps stored HTML clean for every future reader.
 */
const ALLOWED: sanitizeHtml.IOptions = {
  allowedTags: ["h2", "h3", "p", "strong", "em", "ul", "ol", "li", "a", "br", "blockquote"],
  allowedAttributes: { a: ["href", "rel", "target"] },
  allowedSchemes: ["https", "mailto", "tel"],
  transformTags: {
    a: sanitizeHtml.simpleTransform("a", { rel: "noopener" }),
    // What the admin editor produces for bold / italic / headings in some browsers.
    b: "strong",
    i: "em",
    h1: "h2",
    div: "p",
  },
};

export const sanitizeRichText = (html: string) =>
  sanitizeHtml(html, ALLOWED)
    .replace(/<p>(\s|&nbsp;|<br \/>)*<\/p>/g, "")
    .trim();
