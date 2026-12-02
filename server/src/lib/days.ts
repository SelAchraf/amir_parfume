/** Calendar days in Algiers, which is UTC+1 all year (no daylight saving). */
const OFFSET_MS = 3_600_000;
export const DAY_MS = 86_400_000;

/** "YYYY-MM-DD" of an instant, in Algiers. */
export const algiersDay = (d: Date | number = Date.now()) => new Date(new Date(d).getTime() + OFFSET_MS).toISOString().slice(0, 10);

/** Midnight in Algiers at the start of `day`. */
export const startOfDay = (day: string) => new Date(`${day}T00:00:00+01:00`);

/** `day` shifted by `n` days. */
export const addDays = (day: string, n: number) => algiersDay(startOfDay(day).getTime() + n * DAY_MS);

/** [start, end) instants covering the days `from` … `to`, both included. */
export const dayRange = (from: string, to: string) => ({ start: startOfDay(from), end: new Date(startOfDay(to).getTime() + DAY_MS) });
