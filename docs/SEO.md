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
| Scent family (D-100) | `/parfums/famille/oud-boise` (indexed from 3 products) | `/ar/parfums/famille/oud-boise` |
| Décants (D-086) | `/decants` (the listing with `decant=1` forced; own title, intro, `ItemList`; in the sitemap while a perfume is sold as a décant) | `/ar/decants` |
| Category | `/rayon/orientaux` | `/ar/rayon/orientaux` |
| Brand list / page | `/marques` · `/marques/lattafa` | `/ar/marques/lattafa` |
| Product | `/parfum/lattafa-khamrah` | `/ar/parfum/lattafa-khamrah` |
| CMS | `/page/livraison-retours` | `/ar/page/livraison-retours` |
| Search, cart, checkout, tracking | `/recherche` `/panier` `/commande` `/suivi` | same under `/ar` (all `noindex`) |

The product URL drops the gender segment that §9.3 suggested (`/parfums/homme/…`). The gender can be edited, and a URL that changes with it would cost a 301 every time. The breadcrumb still shows the gender. A changed slug creates a `SlugRedirect` and returns a **301**. A deleted product returns **410**.

**One address per page (D-099):**
- a path with capital letters or a trailing slash answers **301** to the lowercase path without the slash, in one hop with the query kept (`/Parfum/Lattafa-Khamrah/` → `/parfum/lattafa-khamrah`);
- a slug the api refuses is a **404**;
- `/parfums?decant=1` answers 301 to `/decants`;
- `?page=N` alone is its own canonical and stays indexable.

## 3. Per-page checklist

- [x] Unique `<title>` (≤ 60) and meta description (≤ 155). Admin-editable (product, category, brand, page; counters at 60 / 155) with fallbacks. Built in the loaders by `client/src/lib/seo.server.ts`, server only (D-099):
  - **product:** `{Name} {Concentration} {Size} – {Brand} | Amir Parfume`. The concentration is left out when the name holds it, then the size, then the brand, to fit 60. The description is cut at a word and followed by « Dès {prix} · Paiement à la livraison, livraison dans les 69 wilayas. » (and the Arabic);
  - **listings:** the shop, genders, /decants and /marques have their own wording (audit 2026-12 §4.3). Rayons and brands use their SEO fields, else their name and description. An Arabic brand title uses the Arabic name: « عطور لطافة (Lattafa) | امير للعطور »;
  - **CMS:** the page's paragraphs (never its headings), cut at a word.
- [x] One `<h1>`; semantic landmarks; descriptive alt text
- [x] `<html lang dir>`; canonical; hreflang `fr-DZ`, `ar-DZ`, `x-default` (→ FR)
- [x] Filtered or sorted listings: canonical → the unfiltered listing, plus `noindex,follow` when a query string other than `page` is present
- [x] Rayon and brand pages with fewer than 3 products online (`INDEX_MIN_PRODUCTS`): `noindex,follow` and out of the sitemap, back on their own at 3 (D-099)
- [x] Open Graph + Twitter card with the page's picture as a JPEG (Cloudinary `f_jpg`), its width, height and alt, `og:locale:alternate`, one `og:type`; a product's photo as a 1200×630 card padded on the page ground (D-100); site default `og-image.jpg` (1200×630)
- [x] Breadcrumbs on listing and product pages

## 4. Structured data (JSON-LD)

- `Product` with **one `Offer` per size**: name (« Eau de parfum 100 ml », « Décant 10 ml »), `sku`, `gtin13` when a barcode is a global EAN-13 (in-store 2… codes never), price in DZD, availability from the size's own stock (the opened bottle's ml for a décant, D-082), `itemCondition` New, seller, URL with `?v=` (D-099).
- `AggregateRating`: **never** (no reviews, D-012)
- `BreadcrumbList` on listing, product and help pages
- `ItemList` (product links, names, photos) on unfiltered listings; `Brand` with its logo on brand pages and inside `Product`
- `Store` (an Organization) on the home page and on Contact, everything from Réglages: name, address, locality and region from the commune and wilaya ids, postcode from the address text, geo, telephone, `openingHoursSpecification`, sameAs, plus `priceRange` from the catalogue
- `BreadcrumbList` + `ItemList` of the houses on `/marques`
- `Organization` (PNG logo, profiles, contact) and `WebSite` (with the Arabic name) on the home page (D-100)
- `FAQPage` on the FAQ page

## 5. Technical

- `sitemap.xml` generated from the DB: products (with every photo), rayons, brands and scent families with at least 3 products online, /decants while a décant is on sale, and pages, in both languages, with `xhtml:link` alternates and lastmod
- `robots.txt`: disallow `/admin`, `/api`, `/panier`, `/commande`, `/suivi`, `/recherche`, `/favoris` (and `/ar/` equivalents); link to the sitemap
- Local SEO: name, address and phone in the footer and on Contact identical to the Google Business Profile; Maps embed on Contact
- Validate with the Rich Results Test; set up Search Console (steps in DEPLOYMENT.md)

## Status (2026-12-14, SEO audit, D-099)
Live: server-rendered pages; one address per page (lowercase, no trailing slash, 301 in one hop); 301 for renamed products, categories, brands and pages; 404 for unknown or invalid slugs; 410 for deleted products.

Meta, previews and JSON-LD are built on the server: `Store` (home, Contact), `Product` with one `Offer` per size, `BreadcrumbList` (products, listings, CMS), `ItemList` (listings, /marques), `Brand`, `FAQPage`. No `AggregateRating` (no reviews, D-012).

`sitemap.xml` (FR + AR with hreflang alternates, real lastmod, product image) and `robots.txt` are live (D-045). On the audit's demo stack every sitemap URL answers 200, and Lighthouse SEO is 100 on home, listing, product and /decants in FR and AR (`docs/audits/seo-2026-12.md`).

Search Console, the Rich Results Test and the Google Business Profile check need the production domain: steps in DEPLOYMENT.md §10, items in TASKS.
