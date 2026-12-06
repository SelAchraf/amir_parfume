import { redirect } from "react-router";

/** The product import moved from Stock to Produits (D-064): old bookmarks get a plain HTTP redirect. */
export function loader() {
  return redirect("/admin/produits/importer", 301);
}
