# SEO

## 1. Rendering

The storefront is **server-rendered** (React Router framework mode, see D-019), so crawlers and WhatsApp, Instagram and Facebook previews receive real HTML with prices and stock. The admin is client-only and `noindex`.

## 2. URL scheme

French is the default and has no prefix; Arabic is under `/ar`. Slugs are Latin (transliterated) and shared by both languages, so a product keeps one identity.

| Page | FR | AR |
|---|---|---|
| Home | `/` | `/ar` |
| Shop | `/parfums` | `/ar/parfums` |
| Gender | `/parfums/homme` · `/femme` · `/mixte` | `/ar/parfums/homme`… |
| Décants (D-086) | `/decants` (the listing with `decant=1` forced; own title, intro, `ItemList`; in the sitemap while a perfume is sold as a décant) | `/ar/decants` |
| Category | `/rayon/orientaux` | `/ar/rayon/orientaux` |
| Brand list / page | `/marques` · `/marques/lattafa` | `/ar/marques/lattafa` |
| Product | `/parfum/lattafa-khamrah` | `/ar/parfum/lattafa-khamrah` |
| CMS | `/page/livraison-retours` | `/ar/page/livraison-retours` |
| Search, cart, checkout, tracking | `/recherche` `/panier` `/commande` `/suivi` | same under `/ar` (all `noindex`) |

The product URL drops the gender segment that §9.3 suggested (`/parfums/homme/…`). The gender can be edited, and a URL that changes with it would cost a 301 every time. The breadcrumb still shows the gender. A changed slug creates a `SlugRedirect` and returns a **301**. A deleted product returns **410**.

## 3. Per-page checklist

- [x] Unique `<title>` and meta description. Admin-editable (product, category, brand, page) with fallbacks:
  - product: `{Name} {Concentration} {Size} – {Brand} | Amir Parfume` / description from the first 155 characters of the description, plus « Paiement à la livraison, 69 wilayas »
- [x] One `<h1>`; semantic landmarks; descriptive alt text
- [x] `<html lang dir>`; canonical; hreflang `fr-DZ`, `ar-DZ`, `x-default` (→ FR)
- [x] Filtered or sorted listings: canonical → the unfiltered listing, plus `noindex,follow` when a query string is present
- [x] Open Graph + Twitter card with the product image; site default `og-image.png` (Cloudinary 1200×630 crop once photos are on Cloudinary)
- [x] Breadcrumbs on listing and product pages

## 4. Structured data (JSON-LD)

- `Product` + `Offer` (priceCurrency DZD, price, availability, url, itemCondition New, seller). One Offer per variant through `AggregateOffer` when several sizes exist.
- `AggregateRating`: **never** (no reviews, D-012)
- `BreadcrumbList` on listing, product and help pages
- `ItemList` (product links, names, photos) on unfiltered listings; `Brand` with its logo on brand pages and inside `Product`
- `Organization` + `Store` (name Amir Parfume, address Mohammadia 16131 Alger DZ, geo 36.7267615 / 3.1525325, telephone +213540567653, `openingHoursSpecification` from settings, sameAs Instagram and TikTok)
- `FAQPage` on the FAQ page

## 5. Technical

- `sitemap.xml` generated from the DB: products, categories, brands and pages in both languages, with `xhtml:link` alternates and lastmod
- `robots.txt`: disallow `/admin`, `/api`, `/panier`, `/commande`, `/suivi`, `/recherche` (and `/ar/` equivalents); link to the sitemap
- Local SEO: name, address and phone in the footer and on Contact identical to the Google Business Profile; Maps embed on Contact
- Validate with the Rich Results Test; set up Search Console (steps in DEPLOYMENT.md)

## Status (Phase 7)
Live: server-rendered pages; 301 for renamed products, categories, brands and pages; 404 for unknown ones; 410 for deleted products; JSON-LD `Store` (home), `Product` + `Offer`/`AggregateOffer` and `BreadcrumbList` (product, listings), `FAQPage` (FAQ). No `AggregateRating` (no reviews, D-012).
`sitemap.xml` (FR + AR with hreflang alternates, lastmod, product image) and `robots.txt` are live (D-045). Every URL in the dev sitemap answers 200. Search Console and the Rich Results Test need the production domain: steps in DEPLOYMENT.md §10.
