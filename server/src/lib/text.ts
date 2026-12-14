import { latinDigits } from "../../../shared/rules.js";

/**
 * Accent-, case- and Arabic-diacritic-insensitive form for search ("Éte" ~ "ete", "عُود" ~ "عود").
 * NFKD turns Arabic presentation forms into plain letters; tatweel goes with the diacritics. Persian
 * keyboards' ک / ی and the Maghreb letters ڨ (g) / ڤ (v) count as ك / ي / ق / ف, and Arabic-Indic
 * digits as Latin ones (« رڨان » ~ « رقان », « ٩ PM » ~ « 9 PM »; i18n audit P5).
 */
export function fold(s: string): string {
  return latinDigits(s)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[ً-ْـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/[ىی]/g, "ي")
    .replace(/ک/g, "ك")
    .replace(/ڨ/g, "ق")
    .replace(/ڤ/g, "ف")
    .replace(/ة/g, "ه")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/**
 * Edits between two words (insert, delete, replace, swap of two neighbours), giving up past `max`.
 * Used to forgive one or two typing slips in a search (« kamrah » → « khamrah », UX audit 2026-12).
 */
export function editDistance(a: string, b: string, max: number): number {
  const at = (r: number[], k: number) => r[k] ?? Infinity;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let d = Math.min(at(prev, j) + 1, at(row, j - 1) + 1, at(prev, j - 1) + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, at(prev2, j - 2) + 1);
      row.push(d);
      best = Math.min(best, d);
    }
    if (best > max) return max + 1;
    prev2 = prev;
    prev = row;
  }
  return at(prev, b.length);
}

/** Edits forgiven for a word of this length: none under 4 letters, one up to 6, two from 7. */
export const allowedEdits = (length: number) => (length < 4 ? 0 : length < 7 ? 1 : 2);

/**
 * The closest spelling of each folded query word found in `vocabulary` (word → how often it appears),
 * or null when one word has no close enough match or nothing would change. A word that already appears
 * inside the vocabulary (as a whole word or a part of one) is kept as typed.
 */
export function correctWords(words: string[], vocabulary: Map<string, number>): string[] | null {
  let changed = false;
  const out: string[] = [];
  for (const w of words) {
    if ([...vocabulary.keys()].some((v) => v.includes(w))) {
      out.push(w);
      continue;
    }
    const max = allowedEdits(w.length);
    if (!max) return null;
    let pick: { word: string; d: number; n: number } | null = null;
    for (const [v, n] of vocabulary) {
      if (v.length < 4) continue;
      const d = editDistance(w, v, max);
      if (d <= max && (!pick || d < pick.d || (d === pick.d && n > pick.n))) pick = { word: v, d, n };
    }
    if (!pick) return null;
    out.push(pick.word);
    changed = true;
  }
  return changed ? out : null;
}
