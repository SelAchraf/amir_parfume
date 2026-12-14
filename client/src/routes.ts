import { type RouteConfig, index, layout, prefix, route } from "@react-router/dev/routes";

/**
 * French is unprefixed, Arabic lives under /ar (D-020). Both trees share the same page modules;
 * route ids are suffixed for the Arabic copies.
 * /admin is client-rendered and lazy-loaded, never part of storefront bundles (D-019), in French or Arabic (D-054).
 */
const pages = (suffix = "") => [
  index("pages/home.tsx", { id: `home${suffix}` }),
  route("parfums", "pages/listing.tsx", { id: `listing-all${suffix}` }),
  route("parfums/:gender", "pages/listing.tsx", { id: `listing-gender${suffix}` }),
  // A scent family, indexable from 3 products (SEO audit P1, D-100): the listing with `famille` forced.
  route("parfums/famille/:family", "pages/listing.tsx", { id: `listing-family${suffix}` }),
  // The listing with `decant=1` forced, indexable with its own title (D-086).
  route("decants", "pages/listing.tsx", { id: `listing-decants${suffix}` }),
  route("rayon/:slug", "pages/listing.tsx", { id: `listing-category${suffix}` }),
  route("marques", "pages/brands.tsx", { id: `brands${suffix}` }),
  route("marques/:slug", "pages/listing.tsx", { id: `listing-brand${suffix}` }),
  route("recherche", "pages/listing.tsx", { id: `listing-search${suffix}` }),
  route("parfum/:slug", "pages/product.tsx", { id: `product${suffix}` }),
  route("panier", "pages/cart.tsx", { id: `cart${suffix}` }),
  route("commande", "pages/checkout.tsx", { id: `checkout${suffix}` }),
  route("commande/confirmee/:number", "pages/confirmation.tsx", { id: `confirmation${suffix}` }),
  route("suivi", "pages/track.tsx", { id: `track${suffix}` }),
  route("favoris", "pages/wishlist.tsx", { id: `wishlist${suffix}` }),
  route("page/:slug", "pages/cms.tsx", { id: `cms${suffix}` }),
  route("*", "pages/not-found.tsx", { id: `not-found${suffix}` }),
];

export default [
  // SEO resource routes, rendered on the server (SEO.md §5).
  route("sitemap.xml", "pages/sitemap.ts"),
  route("robots.txt", "pages/robots.ts"),
  route("admin/connexion", "pages/admin/login.tsx"),
  // Print documents render without the admin chrome (A4 / A5 sheet).
  route("admin/commandes/:id/imprimer", "pages/admin/order-print.tsx"),
  route("admin/caisse/ticket/:id", "pages/admin/pos-ticket.tsx"),
  route("admin", "pages/admin/layout.tsx", { id: "admin" }, [
    layout("pages/admin/page-boundary.tsx", [
      index("pages/admin/dashboard.tsx"),
      route("caisse", "pages/admin/pos.tsx"),
      route("commandes", "pages/admin/orders.tsx"),
      route("commandes/:id", "pages/admin/order.tsx"),
      route("numeros-bloques", "pages/admin/blacklist.tsx"),
      route("stock", "pages/admin/stock.tsx"),
      // The import moved to Produits (D-064); old bookmarks land there.
      route("stock/import", "pages/admin/stock-import-redirect.ts"),
      route("livraison", "pages/admin/delivery.tsx"),
      route("reglages", "pages/admin/settings.tsx"),
      // Pages: one tab per page; the selected page's editor renders under the tab bar.
      route("pages", "pages/admin/pages.tsx", [
        route("nouvelle", "pages/admin/page-edit.tsx", { id: "admin-page-new" }),
        route(":id", "pages/admin/page-edit.tsx", { id: "admin-page-edit" }),
      ]),
      route("produits", "pages/admin/products.tsx"),
      route("produits/nouveau", "pages/admin/product-edit.tsx", { id: "admin-product-new" }),
      route("produits/importer", "pages/admin/product-import.tsx"),
      route("produits/:id", "pages/admin/product-edit.tsx", { id: "admin-product-edit" }),
      route("categories", "pages/admin/categories.tsx"),
      route("marques", "pages/admin/brands.tsx"),
      route("attributs", "pages/admin/attributes.tsx"),
      route("notes", "pages/admin/notes.tsx"),
      route("utilisateurs", "pages/admin/users.tsx"),
      route("activite", "pages/admin/activity.tsx"),
      route("compte", "pages/admin/account.tsx"),
    ]),
  ]),
  layout("app/locale-fr.tsx", { id: "locale-fr" }, [layout("app/page-boundary.tsx", { id: "pages-fr" }, pages())]),
  ...prefix("ar", [layout("app/locale-ar.tsx", { id: "locale-ar" }, [layout("app/page-boundary.tsx", { id: "pages-ar" }, pages("-ar"))])]),
] satisfies RouteConfig;
