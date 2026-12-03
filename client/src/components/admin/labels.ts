import type { DeliveryMode, OrderStatus } from "~/types/admin";

/**
 * What is left here is not translated on purpose (D-054):
 * - the status tones (colours, no words) and status groups used in links;
 * - the French wording of printed documents (A4 order, delivery note), which stay French in both
 *   admin languages. Every on-screen label lives in the admin dictionary (`components/admin/i18n`).
 */

/** Red is kept for what costs money or needs action (a returned parcel); a cancelled order is closed, not an error (D-052). */
export const STATUS_TONE: Record<OrderStatus, "neutral" | "success" | "warning" | "danger" | "info"> = {
  NOUVELLE: "warning", CONFIRMEE: "info", PREPAREE: "info", EXPEDIEE: "neutral", LIVREE: "success", RETOURNEE: "danger", ANNULEE: "neutral",
};

/** Confirmed but not delivered yet: the dashboard's « Confirmé, pas encore livré » (same set as the server's pipeline). */
export const IN_FLIGHT: OrderStatus[] = ["CONFIRMEE", "PREPAREE", "EXPEDIEE"];

/** Printed documents only. */
export const DELIVERY_MODES: Record<DeliveryMode, string> = { HOME: "Domicile", DESK: "Stop-desk", PICKUP: "Boutique" };

const dtf = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short", hourCycle: "h23", timeZone: "Africa/Algiers" });
/** Printed documents only. */
export const formatDateTime = (iso: string | null) => (iso ? dtf.format(new Date(iso)) : "—");
