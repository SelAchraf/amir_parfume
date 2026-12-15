# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
Pinned by the owner's brief: pnpm workspaces; client React + Vite + TypeScript + Tailwind + Framer Motion + react-i18next; server Express + Prisma + PostgreSQL; images on Cloudinary. Production on a Hostinger VPS; staging on Vercel + Render + Supabase. See docs/DECISIONS.md.

## Users
- **Shoppers in Algeria**, mostly on mid-range Android phones on 4G, who arrive from Instagram (@amir_parfume_, ≈31.7K followers) or TikTok (@amir_parfume). They want a scent they recognise or one "inspiré de" a famous perfume, at a fair DA price, paid in cash on delivery to any of the 69 wilayas.
- **The owner**, on a desktop, adds and edits about 50 products and confirms orders by phone.
- **Shop staff (vendeurs)**, at the counter in Mohammadia, ring up walk-in sales on the POS.

## Product Purpose
Turn Instagram and TikTok attention into confirmed cash-on-delivery orders, and run the physical shop (POS, stock) from the same system. Success means orders that are confirmed rather than fake, a site that loads fast on Algerian mobile networks, and an owner who manages everything without a developer.

## Positioning
A neighbourhood boutique in Mohammadia (Algiers) carrying authentic oriental oud houses (Lattafa, Ard Al Zaafaran) next to honest alternatives to international fragrances. It is open around the clock four days a week, and its staff know every scent on the shelf.

## Operating Context
- Orders are cash on delivery only. Every order is confirmed by a phone call before it ships. No carrier is chosen yet, so tracking is entered manually.
- The shop and the website share one stock pool. Counter sales go through the POS with a barcode scanner (hardware not bought yet).
- French by default, Arabic with full RTL.

## Capabilities and Constraints
See docs/PROJECT.md (scope) and docs/DECISIONS.md (D-001 to D-017). Deferred: promotions, online payment, carrier API. Out: customer accounts, reviews, tracking pixels, cost prices, English.

## Brand Commitments
- Name **Amir Parfume** (spelling kept). Arabic name « امير للعطور ». Tagline « عطور لطافة و أرض زعفران ».
- The logo stays monochrome (noir line art; a light-ground and a dark-ground variant). The site palette is **« Atelier Rosé »** (D-051): blush cream, nacre and powder neutrals, plum-brown ink and one deep-rose accent. It does not reuse the logo colours (noir, ivoire, smoke grey, champagne). The admin uses the same palette, calmer, with a light powder sidebar (D-052).
- Logo: crown + flacon line-art, redrawn as vector (docs/design/logo/).
- Dupes are always labelled « Inspiré de » / « مستوحى من », never "copie".

## Evidence on Hand
- Store facts: address Mohammadia 16131, phone 0540 56 76 53, WhatsApp +213540567653, opening hours, Google Maps listing (docs/PROJECT.md).
- **No product photos yet.** Mockups and seeds use clearly labelled placeholder renders. Do not invent reviews, ratings, sales counts or customer numbers.

## Product Principles
1. Trust before persuasion: cash on delivery, 69 wilayas, a real shop address and honest dupe labelling are shown everywhere a shopper hesitates.
2. One-thumb checkout: an order fits on one mobile screen and asks nothing that isn't needed.
3. The scent is the product: notes, family and character get as much room as the price.
4. Bilingual by construction: every string, slug and layout works in FR and in AR (RTL) from day one.
5. The owner runs it alone: admin flows favour speed for one desktop user over configurability.

## Accessibility & Inclusion
WCAG 2.2 AA (D-101). Every page passes at a 360 px width. prefers-reduced-motion is respected. RTL works throughout.
