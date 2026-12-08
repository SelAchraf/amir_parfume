import { useEffect, useState } from "react";
import type { Hours } from "~/types/store";
import { useLocale } from "~/lib/use-locale";

/** Opening hours, today's row highlighted (set after mount: the server cannot know the visitor's day). */
export function HoursTable({ hours, className = "" }: { hours: Hours; className?: string }) {
  const { t } = useLocale();
  const days = t("days", { returnObjects: true }) as string[];
  const [today, setToday] = useState<number | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setToday(new Date().getDay()), []);
  const order = [1, 2, 3, 4, 5, 6, 0];
  return (
    <table className={`w-full table-fixed border-collapse text-[0.9375rem] ${className}`} aria-label={t("hours.title")}>
      <tbody>
        {order.map((d) => {
          const h = hours.find((x) => x.day === d);
          const isToday = today === d;
          return (
            <tr key={d} className={`border-ligne border-b ${isToday ? "text-accent" : ""}`} aria-current={isToday ? "date" : undefined}>
              <td className="w-3/5 py-3 whitespace-nowrap">
                {days[d]}
                {isToday && <span className="text-brume text-sm"> · {t("home.today")}</span>}
              </td>
              <td className="py-3 text-end whitespace-nowrap">
                {!h || h.closed ? t("hours.closed") : <bdi dir="ltr" className="num">{h.allDay ? t("hours.allDay") : `${h.open} – ${h.close}`}</bdi>}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
