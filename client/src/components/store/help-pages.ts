/**
 * The « Aide » pages, in the order of the footer and of the help navigation. `label` is a dictionary key;
 * `footer`, when set, is the footer's own (longer) label: the help navigation's desktop column is too narrow for it.
 */
export const HELP_PAGES = [
  { slug: "livraison-retours", label: "footer.delivery" },
  { slug: "faq", label: "footer.faq" },
  { slug: "contact", label: "footer.contact" },
  { slug: "a-propos", label: "footer.aboutPage" },
  { slug: "cgv", label: "footer.terms", footer: "footer.termsFull" },
  { slug: "confidentialite", label: "footer.privacy" },
  { slug: "accessibilite", label: "footer.accessibility" },
] as const;
