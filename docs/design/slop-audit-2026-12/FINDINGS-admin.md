# Slop audit, second pass: admin, POS, print, seeds (2026-12-08)

All 39 fixed the same day (D-078).

**How it was checked.** Impeccable source scan (57 files, 0 findings) and live scan, logged in (14 admin pages, `/marques`, confirmation). Every page in A, B and C captured at 1440 and 360, the 12 dense ones also at 1280, FR + AR. POS keyboard tested with all API writes blocked. Order print, delivery note and ticket printed to PDF.

**Already good:** no sideways page overflow, no unlabelled field, no console error, numbers end-aligned, no hard-coded hex outside the print views, deletes ask first, empty states say what to do.

**Left out (decided):** cream ground, accent period selector, sidebar rail, status tints, 11 px badges, 56 px scan field, order tabs, import help column.

| # | Area | Page | Issue | Tell / rule | Severity | Proposed fix |
|---|---|---|---|---|---|---|
| 1 | B | Order, call form | « Faux numéro » cancels the order in one tap, beside « Annulée » which asks for a reason. Cancelled is final on the server. | Destructive action without a confirm | High | Ask first with the existing confirm dialog |
| 2 | C | POS | A scan while the discount, client name or phone field has focus goes into that field. In the discount it shows an error and blocks « Encaisser ». | Scanner flow | High | Send a fast burst ending in Enter to the scan field; Enter and Escape in these fields return to it |
| 3 | C | POS | A damaged saved cart opens « Une erreur est survenue » at every reload, with no way out for the seller. | No recovery | High | Check the saved cart on load; drop bad lines |
| 4 | B | Delivery fees | 69 rows, about 3 400 px, and Save only at the very top; column titles scroll away. | Primary action out of reach | High | Sticky save bar as on the product form, shown once something changes |
| 5 | B | Delivery fees | Min > max delay is found during the save loop: earlier wilayas are already saved, and the error is a toast far from the row. | Unclear validation | Medium | Check all rows before the first write; message in the row |
| 6 | B | Order | Two filled buttons for one act: « Confirmée » (call) and « Confirmer » (status). Also « Confirmée » with « Marquer préparée ». | One primary per view | Medium | While the call tab shows, status buttons are secondary |
| 7 | B | Order | The delivery fee sits in a pink block with large accent figures, louder than the amount to collect. | Wrong emphasis | Medium | Plain row like the others |
| 8 | B | Order, shop settings | Internal codes shown to staff: « (D-007) », « D-010 », « (D-011) », FR + AR. | Leftover text | Medium | Remove from the strings |
| 9 | B | Dashboard | « Bonjour Nadia Ferhani » is the page title; on a phone it takes two lines. | Greeting hero | Medium | Title « Tableau de bord » |
| 10 | B | Dashboard | « +3 628 % » against a 2 700 DA period. | Vanity number | Medium | Above 200 %, show only the earlier amount |
| 11 | B | Dashboard | « Stock bas » is counted at the top and listed again at the bottom; page is 2 532 px tall (4 169 on a phone). Bars under best sellers repeat the units column. | Repetition, decorative chart | Medium | Remove the bars; remove the bottom list for admins (the top card opens it) |
| 12 | B | Dashboard | Wilaya with one parcel returned reads « 100 % » in red. | Misleading figure | Low | Red only from 5 parcels handed over |
| 13 | B | Orders | Only the 19 px order number opens an order. | Small target | Medium | Make the whole row clickable, number stays the link |
| 14 | B | Orders, 360 | Filters take about 270 px before the list; status is off-screen; the phone number cannot be tapped. | Phone use | Medium | Filters behind one « Filtres » button; status under the number; `tel:` link |
| 15 | B | Products, 360 | Six stacked fields before the first product. | Phone use | Low | Same « Filtres » button |
| 16 | B | New product | Brand « Lattafa » and category « Orientaux » are preselected, so a forgotten choice saves wrong data. | Unsafe default | Medium | Start on « Choisir… », required |
| 17 | B | New product | The Google title preview shows « – Lattafa \| Amir Parfume » before a name exists. | Broken preview | Low | Empty until there is a name |
| 18 | B | CMS pages | « Nouvelle page » and « Enregistrer » both primary; Save is at the top of a long form; the editor is a box in a box. | One primary, nested cards (detector) | Medium | « Nouvelle page » secondary; sticky save bar; drop the outer panel border |
| 19 | B | Activity | Twenty lines of « a changé le statut d'une commande » say nothing until opened; « Ouvrir » is 19 px high, « Détail » 16 px. | Vague rows, small targets | Medium | Show « Nouvelle → Confirmée » in the line; 40 px targets |
| 20 | B | Users | A red outlined « Désactiver » on every row; other tables use quiet row actions. | Button weight | Low | Ghost button, as in the catalogue tables |
| 21 | B | All lists | « 41 commande(s) », « 5 article(s) »: 30 or so strings. | Lazy plurals | Low | Real singular and plural, FR and AR forms |
| 22 | B | Orders, activity | The two date filters have no visible label. | Placeholder-only label | Low | « Du » / « Au » prefix, as on the dashboard |
| 23 | B | Delivery, products | Row checkboxes are 16 px with no larger hit area. | Small target | Low | 40 px label around each |
| 24 | B | Orders, 1280 AR | Search hint and source filter are cut. | Truncation | Low | Dates on a second row below 1440 |
| 25 | C | POS | « Vider le panier » empties the cart at once, no undo. | Destructive, no way back | Medium | « Annuler » in the toast restores it |
| 26 | C | POS | Arrow keys do not move through search results. | Keyboard flow | Medium | Up / Down, Enter adds, Escape closes |
| 27 | C | POS | Steppers, discount and unit switch are 40 px. §9 allows 40; your brief asks for 44. | Target size | Medium | 44 px, and update §9 |
| 28 | C | POS, below 1024 | Total and « Encaisser » are under the cart, off-screen from three items. | Total always visible | Medium | Bottom bar with total and « Encaisser » |
| 29 | C | POS, 360 | Product names cut to « Lattafa Kha… »; keyboard hints shown on a phone. | Truncation | Low | Name on two lines; hide hints on touch screens |
| 30 | C | POS | Selected discount unit is black; other selected controls use the accent. Reprint links in « Ventes du jour » are 12 px. | Inconsistent control, small target | Low | Accent selection; 44 px links |
| 31 | D | POS ticket | `@page size: 80mm auto` is not valid CSS, so the browser ignores it: the PDF came out on Letter paper, not 80 mm. | Print layout | Medium | Measure the ticket and set its width and height in mm |
| 32 | D | Order print | « CLIENT » and « LIVRAISON » are 9 pt capitals in the thin display face. | Legibility on paper | Low | Use the sans |
| 33 | A | Confirmation | Any number typed in the URL shows « Merci, commande reçue ». | False statement | Medium | Without the order in this tab, title « Suivre votre commande », no thanks |
| 34 | A | Confirmation | Round check badge above the title. | Decorative icon | Low | Remove |
| 35 | A | Brands | An arrow on all 12 rows. (The blank 4711 slot was a picture not yet loaded in the capture.) | Icon on every row | Low | Remove arrows |
| 36 | E | Category « Niche » | « Créations confidentielles, tirages limités »; AR says « rare ». Nothing in the catalogue supports it. | Invented claim | Medium | « Maisons de parfum indépendantes, comme Creed. » / « دور عطور مستقلة، مثل كريد. » |
| 37 | E | FAQ | Offers 5 ml and 10 ml décants; the seeded catalogue only has 10 ml, on 3 products. | Promise not kept | Medium | « un décant de 10 ml, pour les parfums qui en ont un », FR + AR |
| 38 | E | Category « Designer » | « Les grandes maisons de parfum internationales. » | Vague copy | Low | « Dior, Yves Saint Laurent, Jean Paul Gaultier… », FR + AR |
| 39 | E | Olfactory family, demo Yara | « Aromatique » is « عطري » (just "perfumed"); Yara says « Orchidée » in FR and « flowers » in AR. | FR/AR mismatch | Low | « أروماتي »; « أوركيد » |

**Needs server work, so listed only**

- Undo for a cancelled order: a cancelled order has no next status.
- Items 36 to 39: the seed creates missing categories, attributes and pages but never overwrites existing ones (`update: {}`). Fixing the JSON covers a new database; an existing one needs the same edits in the admin. Demo products are updated.
