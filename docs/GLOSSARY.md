# Glossary — French ↔ Arabic

One word per concept, on the storefront and in the admin (D-097, D-098). The dictionary tests refuse the retired words. That list lives in `client/src/lib/i18n/glossary.test-util.ts`: change both together.

The storefront speaks to shoppers and the admin to staff, so a few concepts have one word on each side, by choice. Never mix them within one side.

| FR | Storefront AR | Admin AR | Retired (refused by the tests) |
|---|---|---|---|
| commande | الطلب | الطلبية | admin: الطلبات |
| panier | السلة | السلة | |
| livraison | التوصيل | التوصيل | |
| à domicile | إلى المنزل | إلى المنزل | للمنزل |
| stop-desk | مكتب التوصيل | مكتب التوصيل | |
| retrait à la boutique | الاستلام من المحل | من المحل | الاستلام من المتجر |
| paiement à la livraison | الدفع عند الاستلام | الدفع عند الاستلام | |
| wilaya · commune | الولاية · البلدية | الولاية · البلدية | |
| la boutique (Mohammadia) | المحل | المحل | « المتجر » only for the shop as a business (Réglages) |
| le site | الموقع | الموقع | |
| marque | الماركة | العلامة | |
| catégorie | القسم | القسم | |
| note (olfactive) | نفحة | نفحة | نوتة |
| notes de tête · cœur · fond | نفحات المقدمة · نفحات القلب · نفحات القاعدة | same | النفحات العليا, النفحات الأساسية |
| mixte | للجنسين | للجنسين | مختلط |
| décant | عينة | عيّنة | |
| flacon · flacon ouvert | قارورة · القارورة المفتوحة | same | |
| contenance | الحجم | السعة | |
| brume | رذاذ معطّر | رذاذ معطّر | بخاخ معطر |
| filtres | عوامل التصفية | عوامل التصفية | الفلاتر, المرشّحات, فلتر |
| ticket (caisse) | — | الوصل | التذكرة, التذاكر |
| commander (button) | إتمام الطلب | — | اطلب الآن (urgency) |
| ml · g · DA | مل · غ · دج | مل · غ · دج | |
| « Sans arabe » | — | بلا عربية | |

Writing rules (DESIGN §3):
- **Agreement:** no number or adjective is glued to a noun by interpolation. The admin writes counts as « label: n » (D-054). The storefront uses i18next plural forms; the delays go through `deliveryDays()`.
- **Mixed text:** Latin names inside Arabic sit in `<bdi>`, and figures with units or codes in `<Num>`.
- **French typography:** the French files keep plain spaces; no-break spaces are added when they load (`frenchDict`).
- **Native check:** a native Arabic reader checks every new Arabic string (TASKS).
