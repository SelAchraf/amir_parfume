import { z } from "zod";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date attendue au format AAAA-MM-JJ");

/** A period of Algiers calendar days, both ends included (D-044). */
export const statsQuery = z
  .object({ from: day.optional(), to: day.optional() })
  .refine((q) => !q.from || !q.to || q.from <= q.to, { message: "La date de début doit précéder la date de fin", path: ["from"] })
  .refine((q) => !q.from || !q.to || (Date.parse(q.to) - Date.parse(q.from)) / 86_400_000 <= 366, { message: "Une période dure au plus 367 jours", path: ["to"] });
export type StatsQuery = z.infer<typeof statsQuery>;
