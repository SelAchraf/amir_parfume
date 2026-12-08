import { useState } from "react";
import { bucketLabel } from "./periods";
import { useAdminI18n } from "./i18n";
import { Num, cx, NUM_COL } from "./ui";

/**
 * Takings per day (or month), site and boutique stacked (D-044).
 * Two fixed series colours (dataviz validator: separation and 3:1 contrast pass on white):
 * site = rose accent, boutique = copper (D-052). Hover/focus a column for the figures; the table under
 * « Voir les chiffres » carries the same data for screen readers and keyboard users.
 */
export const SERIES = {
  web: { label: "chart.web", className: "bg-accent" },
  boutique: { label: "chart.boutique", className: "bg-cuivre" },
} as const;

type Point = { key: string; webDa: number; boutiqueDa: number; count: number };

/** 1, 2, 2.5, 5 × 10ⁿ at or above `n`, so the gridlines land on round amounts. */
export function niceCeil(n: number) {
  if (n <= 0) return 1000;
  const p = 10 ** Math.floor(Math.log10(n));
  return ([1, 2, 2.5, 5, 10].find((m) => m * p >= n) ?? 10) * p;
}

/** 150 000 → "150 k", 1 250 000 → "1,25 M" (axis only; figures elsewhere are exact). Units come from the dictionary. */
export function compactDA(n: number, units: { thousand: string; million: string } = { thousand: "k", million: "M" }) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toLocaleString("fr-FR", { maximumFractionDigits: 2 })}\u00a0${units.million}`;
  if (n >= 1000) return `${(n / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })}\u00a0${units.thousand}`;
  return String(n);
}

export function SalesChart({ points, showWeb }: { points: Point[]; showWeb: boolean }) {
  const { t, locale, fmt } = useAdminI18n();
  const units = { thousand: t("chart.thousand"), million: t("chart.million") };
  const label = (key: string) => bucketLabel(key, locale);
  const [hover, setHover] = useState<number | null>(null);
  const totals = points.map((p) => p.boutiqueDa + (showWeb ? p.webDa : 0));
  const top = niceCeil(Math.max(0, ...totals));
  const every = Math.max(1, Math.ceil(points.length / 7));
  const pct = (n: number) => `${(n / top) * 100}%`;
  const active = hover === null ? null : points[hover];

  return (
    <div>
      {showWeb && (
        <ul className="mb-4 flex gap-5 text-[13px]" aria-label={t("chart.legend")}>
          {(["web", "boutique"] as const).map((k) => (
            <li key={k} className="flex items-center gap-2">
              <span aria-hidden className={cx("size-2.5 rounded-[2px]", SERIES[k].className)} />
              {t(SERIES[k].label)}
            </li>
          ))}
        </ul>
      )}
      <div className="relative grid grid-cols-[auto_1fr] gap-x-3" aria-hidden>
        {/* y axis: 0, half, top */}
        <div className="text-encre-2 num relative h-48 w-10 text-end text-[11px]">
          {[1, 0.5, 0].map((f) => (
            <span key={f} className="absolute inset-e-0 -translate-y-1/2" style={{ top: `${(1 - f) * 100}%` }}>
              <span dir="ltr">{compactDA(top * f, units)}</span>
            </span>
          ))}
        </div>
        <div className="relative h-48" onMouseLeave={() => setHover(null)}>
          {[0, 0.5, 1].map((f) => (
            <div key={f} className={cx("absolute inset-x-0 border-t", f === 1 ? "border-trait-fort" : "border-trait")} style={{ top: `${f * 100}%` }} />
          ))}
          <div className={cx("absolute inset-0 flex items-end", points.length > 40 ? "gap-px" : "gap-[3px]")}>
            {points.map((p, i) => {
              const web = showWeb ? p.webDa : 0;
              return (
                <div
                  key={p.key}
                  className={cx("relative flex h-full flex-1 flex-col justify-end", hover === i && "bg-papier")}
                  onMouseEnter={() => setHover(i)}
                >
                  {/* boutique on top of site; 2px white gap between the two, rounded data end */}
                  {p.boutiqueDa > 0 && (
                    <div className={cx("w-full rounded-t-[3px]", SERIES.boutique.className, web > 0 && "mb-0.5")} style={{ height: pct(p.boutiqueDa) }} />
                  )}
                  {web > 0 && <div className={cx("w-full", SERIES.web.className, p.boutiqueDa === 0 && "rounded-t-[3px]")} style={{ height: pct(web) }} />}
                </div>
              );
            })}
          </div>
          {active && hover !== null && (
            <div
              className="bg-nacre text-encre border-trait-fort pointer-events-none absolute top-2 z-10 w-max rounded-xs border px-3 py-2 text-xs shadow-[0_6px_16px_color-mix(in_oklab,var(--color-prune)_14%,transparent)]"
              style={hover < points.length / 2 ? { insetInlineStart: `${((hover + 1) / points.length) * 100}%` } : { insetInlineEnd: `${((points.length - hover) / points.length) * 100}%` }}
            >
              <p className="mb-1 font-semibold">{label(active.key)}</p>
              {showWeb && <p>{t("chart.web")} : <Num>{fmt.money(active.webDa)}</Num></p>}
              <p>{t("chart.boutique")} : <Num>{fmt.money(active.boutiqueDa)}</Num></p>
              <p className="text-encre-2 num mt-0.5">{t("chart.sales", { count: active.count })}</p>
            </div>
          )}
        </div>
        <div />
        <div className="text-encre-2 relative mt-1.5 h-4 text-[11px]">
          {points.map((p, i) =>
            i % every === 0 || i === points.length - 1 ? (
              <span
                key={p.key}
                className={cx("num absolute -translate-x-1/2 whitespace-nowrap rtl:translate-x-1/2", i !== 0 && i !== points.length - 1 && (i % (every * 2) !== 0 || points.length - 1 - i < every) && "max-sm:hidden")}
                style={{ insetInlineStart: `${((i + 0.5) / points.length) * 100}%`, display: i !== points.length - 1 && points.length - 1 - i < every / 2 ? "none" : undefined }}
              >
                {label(p.key)}
              </span>
            ) : null,
          )}
        </div>
      </div>
      <details className="mt-4 text-sm">
        <summary className="text-encre-2 hover:text-encre cursor-pointer py-2.5 text-[13px] font-semibold">{t("chart.showFigures")}</summary>
        <div className="mt-2 max-h-72 overflow-auto">
          <table className="w-full text-[13px]">
            <thead className="text-encre-2 text-xs">
              <tr className="border-trait border-b">
                <th scope="col" className="py-2.75 text-start font-semibold">{t("chart.period")}</th>
                {showWeb && <th scope="col" className="py-2.75 text-end font-semibold">{t("chart.web")}</th>}
                <th scope="col" className={cx(NUM_COL, "py-2.75 font-semibold")}>{t("chart.boutique")}</th>
                <th scope="col" className={cx(NUM_COL, "py-2.75 font-semibold")}>{t("chart.salesCol")}</th>
              </tr>
            </thead>
            <tbody className="divide-trait divide-y">
              {points.map((p) => (
                <tr key={p.key}>
                  <th scope="row" className="py-2.75 text-start font-normal">{label(p.key)}</th>
                  {showWeb && <td className="py-2.75 text-end"><Num>{fmt.money(p.webDa)}</Num></td>}
                  <td className={cx(NUM_COL, "py-2.75")}><Num>{fmt.money(p.boutiqueDa)}</Num></td>
                  <td className={cx(NUM_COL, "num py-2.75")}>{p.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
