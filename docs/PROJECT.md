# Amir Parfume — Project

> Phase 0 output. This records the owner's questionnaire answers (2026-12-02). Items marked **OPEN** are still waiting for an answer.

## 1. Business

| Item | Value |
|---|---|
| Store name | **Amir Parfume** (spelling kept as in the logo; display name on Instagram is « امير للعطور ») |
| Instagram | https://www.instagram.com/amir_parfume_/ (≈31.7K followers) |
| TikTok | https://www.tiktok.com/@amir_parfume |
| Google Maps | https://maps.app.goo.gl/w5T8URGdyFyXDLYe6 ("Amir Parfume", geo 36.7267615, 3.1525325) |
| Address / commune | Mohammadia 16131, wilaya d'Alger (16) |
| Phone | 0540 56 76 53 (+213 540 56 76 53) |
| WhatsApp | +213540567653 (wa.me/213540567653), confirmed by the owner |
| Opening hours | Mon 09:00–23:30 · Tue 24h · Wed 24h · Thu 09:00–23:30 · Fri 24h · Sat 24h · Sun 09:00–23:00 (from Google Maps, 2026-12-02) |
| Domain | None yet; to be chosen before production (Phase 9) |
| Market | Algeria only, DZD (DA), 69 wilayas |
| Locations | One store and one stock pool, shared by the website and the boutique (POS) |

Instagram bio, for positioning: original oriental oud perfumes, alternatives to international fragrances ("bدائل"), and bakhoor. It also says "delivery to 58 wilayas with Yalidine", which is out of date: Algeria now has 69 wilayas.

## 2. Scope

**Sells:** full-size perfumes (men, women, unisex; designer, niche, oriental, dupes), **décants/samples**, **coffrets/gift sets**, **body mists and perfume oils**, **bakhoor** (بخور).

**Launch catalog:** about 50 products. There are no photos yet. Photos will be collected after the build from a source website the owner will name (see D-014).

### In scope at launch
- Guest checkout, cash on delivery only, home delivery and stop-desk, per-wilaya fees, no free-shipping threshold
- Order confirmation by phone, with a call-agent workflow
- Local wishlist
- French (default) and Arabic with full RTL
- Admin: catalog, orders, stock, delivery fees, store settings, CMS pages, users and roles, POS
- New-order alerts: sound and badge inside the admin

### Deferred (designed so they can be added later without rework)
- Promotions: promo codes, quantity offers, packs, flash sales. Only the product-level compare-at price exists at launch.
- Online payment (CIB / Edahabia / BaridiMob)
- Delivery-company API (no carrier chosen yet; parcels tracked manually)
- POS hardware. Nothing has been bought yet, so the receipt width (58 / 80 mm) is a setting.

### Explicitly out
- Customer accounts
- Reviews and ratings, newsletter, WhatsApp opt-in
- Tracking pixels (Meta, TikTok, GA4)
- Cost price and margin tracking
- English
- Importing existing customer or order data

## 3. Users

| User | Device | Needs |
|---|---|---|
| Shopper | Mid-range Android on 4G, mostly arriving from Instagram or TikTok | Find a scent quickly, trust the shop, order with cash on delivery in under a minute |
| Owner (Super-admin) | Desktop | Dense, efficient admin. Edits products day to day. |
| Admin | Desktop | Everything except managing super-admins |
| Vendeur | Shop counter | POS; view and confirm orders; read-only catalog and stock |

## 4. Glossary (FR / AR)

| FR | AR | Meaning |
|---|---|---|
| Homme / Femme / Mixte | رجالي / نسائي / مختلط | Gender |
| Eau de parfum (EDP) | ماء العطر | Concentration |
| Extrait | خلاصة العطر | Highest concentration |
| Décant | عينة / تقسيم | Small volume decanted from a full bottle |
| Coffret | علبة هدايا | Gift set |
| Inspiré de | مستوحى من | Dupe link to the original fragrance |
| Notes de tête / cœur / fond | المقدمة / القلب / القاعدة | Notes pyramid |
| Paiement à la livraison | الدفع عند الاستلام | Cash on delivery |
| Domicile / Stop-desk | للمنزل / مكتب التوصيل | Delivery mode |
| Wilaya / Commune | ولاية / بلدية | Province / municipality |
| Vente boutique | البيع في المحل | In-store sale (POS) |
