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
