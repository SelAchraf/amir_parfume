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
export const STATUS_TONE: Record<OrderStatus, "neutral" | "success" | "warning" | "danger" | "dark"> = {
  NOUVELLE: "warning", CONFIRMEE: "dark", PREPAREE: "neutral", EXPEDIEE: "neutral", LIVREE: "success", RETOURNEE: "danger", ANNULEE: "danger",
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
