/** Client-side mirror of server/src/lib/phone.ts (the server stays the authority). */
export function normalizeAlgerianMobile(input: string): string | null {
  const digits = input.replace(/[\s.\-()]/g, "");
  let national = digits;
  if (/^\+213\d{9}$/.test(digits)) national = `0${digits.slice(4)}`;
  else if (/^00213\d{9}$/.test(digits)) national = `0${digits.slice(5)}`;
  else if (/^213\d{9}$/.test(digits)) national = `0${digits.slice(3)}`;
  return /^0[567]\d{8}$/.test(national) ? `+213${national.slice(1)}` : null;
}

export const isAlgerianMobile = (input: string) => normalizeAlgerianMobile(input) !== null;

/** wa.me link from an E.164 number. */
export const whatsappLink = (e164: string, text?: string) =>
  `https://wa.me/${e164.replace(/\D/g, "")}${text ? `?text=${encodeURIComponent(text)}` : ""}`;

/** +213661234567 → "0661 23 45 67" (any other value is returned unchanged). */
export function formatAlgerianMobile(e164: string): string {
  if (!/^\+213\d{9}$/.test(e164)) return e164;
  const n = `0${e164.slice(4)}`;
  return `${n.slice(0, 4)} ${n.slice(4, 6)} ${n.slice(6, 8)} ${n.slice(8, 10)}`;
}
