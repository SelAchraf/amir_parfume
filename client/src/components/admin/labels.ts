import type { CallOutcome, DeliveryMode, OrderStatus, StockReason } from "~/types/admin";
import type { Concentration, Gender, ProductStatus, Role } from "~/types/admin";

export const CONCENTRATIONS: { value: Concentration; label: string }[] = [
  { value: "EXTRAIT", label: "Extrait de parfum" },
  { value: "PARFUM", label: "Parfum" },
  { value: "EDP", label: "Eau de parfum" },
  { value: "EDT", label: "Eau de toilette" },
  { value: "EDC", label: "Eau de Cologne" },
  { value: "HUILE", label: "Huile parfumée" },
  { value: "BRUME", label: "Brume" },
];
export const concentrationLabel = (c: Concentration | null) => (c ? CONCENTRATIONS.find((x) => x.value === c)?.label ?? c : "Sans concentration");

export const GENDERS: Record<Gender, string> = { HOMME: "Homme", FEMME: "Femme", MIXTE: "Mixte" };
export const STATUSES: Record<ProductStatus, string> = { ACTIVE: "En ligne", DRAFT: "Brouillon", ARCHIVED: "Archivé" };
export const ROLES: Record<Role, string> = { SUPER_ADMIN: "Super-admin", ADMIN: "Admin", VENDEUR: "Vendeur" };
export const LAYERS = { TOP: "Notes de tête", HEART: "Notes de cœur", BASE: "Notes de fond" } as const;

const dtf = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short", hourCycle: "h23", timeZone: "Africa/Algiers" });
export const formatDateTime = (iso: string | null) => (iso ? dtf.format(new Date(iso)) : "—");


export const ORDER_STATUSES: Record<OrderStatus, string> = {
  NOUVELLE: "Nouvelle", CONFIRMEE: "Confirmée", PREPAREE: "Préparée", EXPEDIEE: "Expédiée", LIVREE: "Livrée", RETOURNEE: "Retournée", ANNULEE: "Annulée",
};
/** Red is kept for what costs money or needs action (a returned parcel); a cancelled order is closed, not an error (D-052). */
export const STATUS_TONE: Record<OrderStatus, "neutral" | "success" | "warning" | "danger" | "info"> = {
  NOUVELLE: "warning", CONFIRMEE: "info", PREPAREE: "info", EXPEDIEE: "neutral", LIVREE: "success", RETOURNEE: "danger", ANNULEE: "neutral",
};
/** Verb shown on the button that moves an order to this status. */
export const STATUS_ACTIONS: Record<OrderStatus, string> = {
  NOUVELLE: "Remettre en attente", CONFIRMEE: "Confirmer", PREPAREE: "Marquer préparée", EXPEDIEE: "Marquer expédiée", LIVREE: "Marquer livrée",
  RETOURNEE: "Enregistrer un retour", ANNULEE: "Annuler la commande",
};
export const CALL_OUTCOMES: Record<CallOutcome, string> = {
  PAS_DE_REPONSE: "Pas de réponse", RAPPELER: "À rappeler", CONFIRMEE: "Confirmée", ANNULEE: "Annulée par le client", FAUX_NUMERO: "Faux numéro",
};
export const DELIVERY_MODES: Record<DeliveryMode, string> = { HOME: "Domicile", DESK: "Stop-desk", PICKUP: "Boutique" };
export const STOCK_REASONS: Record<StockReason, string> = {
  RECEPTION: "Réception", CASSE: "Casse / perte", INVENTAIRE: "Inventaire", RETOUR: "Retour client", VENTE_WEB: "Vente site",
  VENTE_BOUTIQUE: "Vente boutique", RESERVATION: "Réservation", LIBERATION: "Libération",
};

const dShort = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Africa/Algiers" });
export const formatShort = (iso: string | null) => (iso ? dShort.format(new Date(iso)) : "—");

/** "il y a 5 min", "il y a 3 h", "il y a 2 j" — how long an order has been waiting. */
export function ago(iso: string, now = Date.now()) {
  const min = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (min < 1) return "à l’instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.round(min / 60);
  return h < 24 ? `il y a ${h} h` : `il y a ${Math.round(h / 24)} j`;
}

/** Readable French for audit action codes ("a confirmé…" reads after the person's name). */
export const AUDIT_ACTIONS: Record<string, string> = {
  "auth.login": "s’est connecté",
  "auth.locked": "compte bloqué après 5 essais",
  "auth.password_changed": "a changé son mot de passe",
  "auth.totp_enabled": "a activé la validation en deux étapes",
  "auth.totp_disabled": "a désactivé la validation en deux étapes",
  "owner.recover": "récupération propriétaire (serveur)",
  "user.create": "a créé un compte",
  "user.update": "a modifié un compte",
  "user.profile": "a modifié ses informations",
  "user.reset_password": "a réinitialisé un mot de passe",
  "user.reset_2fa": "a désactivé la validation en deux étapes d’un compte",
  "product.create": "a créé un produit",
  "product.update": "a modifié un produit",
  "product.delete": "a supprimé un produit",
  "product.import": "a importé des produits (CSV)",
  "product.images.add": "a ajouté des photos",
  "product.images.delete": "a supprimé une photo",
  "category.create": "a créé une catégorie",
  "category.update": "a modifié une catégorie",
  "category.delete": "a supprimé une catégorie",
  "category.image": "a changé l’image d’une catégorie",
  "brand.create": "a créé une marque",
  "brand.update": "a modifié une marque",
  "brand.delete": "a supprimé une marque",
  "brand.logo": "a changé le logo d’une marque",
  "attribute.create": "a créé un attribut",
  "attribute.update": "a modifié un attribut",
  "attribute.delete": "a supprimé un attribut",
  "attribute_value.create": "a ajouté une valeur d’attribut",
  "attribute_value.update": "a modifié une valeur d’attribut",
  "attribute_value.delete": "a supprimé une valeur d’attribut",
  "note.create": "a créé une note olfactive",
  "note.update": "a modifié une note olfactive",
  "note.delete": "a supprimé une note olfactive",
  "order.status": "a changé le statut d’une commande",
  "order.update": "a modifié une commande",
  "order.items": "a modifié les articles d’une commande",
  "order.export": "a exporté les commandes (CSV)",
  "pos.sale": "a encaissé une vente en boutique",
  "blacklist.add": "a bloqué un numéro",
  "blacklist.remove": "a débloqué un numéro",
  "stock.adjust": "a ajusté un stock",
  "stock.threshold": "a changé un seuil de stock bas",
  "delivery.update": "a modifié les frais d’une wilaya",
  "delivery.bulk": "a modifié les frais de plusieurs wilayas",
  "settings.update": "a modifié les informations de la boutique",
  "page.create": "a créé une page",
  "page.update": "a modifié une page",
  "page.delete": "a supprimé une page",
};
export const auditActionLabel = (code: string) =>
  AUDIT_ACTIONS[code] ?? (code.startsWith("product.bulk.") ? "a modifié des produits en lot" : code);

/** Families for the activity filter (server matches "order." as a prefix). */
export const AUDIT_FAMILIES: { value: string; label: string }[] = [
  { value: "order.", label: "Commandes" },
  { value: "pos.", label: "Ventes en boutique" },
  { value: "stock.", label: "Stock" },
  { value: "product.", label: "Produits" },
  { value: "category.", label: "Catégories" },
  { value: "brand.", label: "Marques" },
  { value: "attribute*", label: "Attributs" },
  { value: "note.", label: "Notes olfactives" },
  { value: "delivery.", label: "Frais de livraison" },
  { value: "settings.", label: "Informations" },
  { value: "page.", label: "Pages" },
  { value: "blacklist.", label: "Numéros bloqués" },
  { value: "user.", label: "Comptes" },
  { value: "auth.", label: "Connexions" },
];
