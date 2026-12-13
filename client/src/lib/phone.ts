/**
 * Display helpers only, loaded on every page (footer, contact). The rules that read what a person typed
 * (normalize, validate) come from `@shared/rules.js`, imported by the pages that need them: importing them
 * here would put the whole rules chunk in every page's budget (forms pass 2026-12, D-092).
 */

/** wa.me link from an E.164 number. */
export const whatsappLink = (e164: string, text?: string) =>
  `https://wa.me/${e164.replace(/\D/g, "")}${text ? `?text=${encodeURIComponent(text)}` : ""}`;

/** +213661234567 → "0661 23 45 67" (any other value is returned unchanged). Same output as the shared one (tested). */
export function formatAlgerianMobile(e164: string): string {
  if (!/^\+213\d{9}$/.test(e164)) return e164;
  const n = `0${e164.slice(4)}`;
  return `${n.slice(0, 4)} ${n.slice(4, 6)} ${n.slice(6, 8)} ${n.slice(8, 10)}`;
}
