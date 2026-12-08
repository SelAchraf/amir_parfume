import { useLocale } from "~/lib/use-locale";
import type { QuoteLine } from "~/types/store";
import type { CartLine } from "./cart";

/** « Eau de parfum 100 ml » in the language being read. The text saved with the line (in the language it was added in) only fills in until the quote arrives. */
export function useLineLabel() {
  const { t, size } = useLocale();
  return (line: CartLine, q?: QuoteLine) =>
    q && !q.unavailable ? [q.concentration && t(`concentration.${q.concentration}`), size(q.size, q.sizeUnit)].filter(Boolean).join(" ") : line.display.label;
}
