/**
 * What an Arabic shopper would read in French on /ar (i18n audit P3, D-098). The storefront falls back to
 * the French field when the Arabic one is empty: fine for a brand-style name (« Khamrah », « Aventus »),
 * not for a name with French words in it (« Coffret Khamrah », « Yara brume corps & cheveux »).
 */
const FRENCH_WORDS = /(^|[^\p{L}])(coffret|brume|huile|parfum(é|ée)|corps|cheveux|femme|homme|édition|recharge|vaporisateur|déodorant|savon)(?=$|[^\p{L}])/iu;

export type ArabicGap = "name" | "description";

type Fields = { nameFr: string; nameAr: string | null; descriptionFr: string | null; descriptionAr: string | null };

export function productArabicGaps(p: Fields): ArabicGap[] {
  const gaps: ArabicGap[] = [];
  if (!p.nameAr?.trim() && FRENCH_WORDS.test(p.nameFr)) gaps.push("name");
  if (p.descriptionFr?.trim() && !p.descriptionAr?.trim()) gaps.push("description");
  return gaps;
}
