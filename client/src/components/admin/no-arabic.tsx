import { useAdminI18n } from "./i18n";
import { Badge } from "./ui";

/**
 * Customer-facing text the Arabic site would show in French (i18n audit P3): the Arabic field is empty,
 * or it repeats a French text word for word. A field without Latin letters (« 4711 ») is fine as it is.
 */
export const noArabic = (fr: string | null | undefined, ar: string | null | undefined) =>
  Boolean(fr?.trim()) && (!ar?.trim() || (ar.trim() === fr?.trim() && /\p{Script=Latin}/u.test(fr)));

/** « Sans arabe » beside a row, with what is missing in its tooltip and accessible name. */
export function NoArabicBadge({ detail }: { detail?: string }) {
  const { t } = useAdminI18n();
  const hint = detail ?? t("common.noArabicHint");
  return (
    <span title={hint} aria-label={`${t("common.noArabic")}: ${hint}`} className="inline-flex align-middle">
      <Badge tone="warning">{t("common.noArabic")}</Badge>
    </span>
  );
}
