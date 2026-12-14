/**
 * Arabic words retired by the glossary (`docs/GLOSSARY.md`, i18n audit P2, D-098), with the word to use.
 * The dictionary tests refuse them, so a later edit cannot bring a second word for the same thing back.
 */
export const RETIRED_STOREFRONT: Readonly<Record<string, string>> = {
  نوتة: "نفحة",
  مختلط: "للجنسين",
  للمنزل: "إلى المنزل",
  الفلاتر: "عوامل التصفية",
  "الاستلام من المتجر": "الاستلام من المحل",
  "بخاخ معطر": "رذاذ معطّر",
  "اطلب الآن": "إتمام الطلب (no urgency)",
};

export const RETIRED_ADMIN: Readonly<Record<string, string>> = {
  ...RETIRED_STOREFRONT,
  المرشّح: "عوامل التصفية",
  المرشح: "عوامل التصفية",
  فلتر: "عامل تصفية",
  التذكرة: "الوصل",
  التذاكر: "الوصولات",
  الطلبات: "الطلبيات",
  لطلبات: "لطلبيات",
  "النفحات العليا": "نفحات المقدمة",
  "النفحات الأساسية": "نفحات القاعدة",
  "(ات)": "« label: n » (D-054)",
};

/** `key: retired word → word to use` for every Arabic string that still holds a retired word. */
export function retiredWordsIn(dict: Record<string, unknown>, retired: Readonly<Record<string, string>>, prefix = ""): string[] {
  return Object.entries(dict).flatMap(([k, v]) => {
    if (v && typeof v === "object") return retiredWordsIn(v as Record<string, unknown>, retired, `${prefix}${k}.`);
    if (typeof v !== "string") return [];
    return Object.entries(retired)
      .filter(([word]) => v.includes(word))
      .map(([word, use]) => `${prefix}${k}: ${word} → ${use}`);
  });
}
