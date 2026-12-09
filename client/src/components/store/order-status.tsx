import type { Tracked } from "~/types/store";
import { useLocale } from "~/lib/use-locale";
import { Icon } from "./icons";

const FLOW = ["NOUVELLE", "CONFIRMEE", "PREPAREE", "EXPEDIEE", "LIVREE"] as const;

export const isEnded = (o: Pick<Tracked, "status">) => o.status === "ANNULEE" || o.status === "RETOURNEE";

/** Algiers time, the shop's clock, in the reader's language with Latin digits. */
export function useOrderDates() {
  const { locale } = useLocale();
  const tag = locale === "ar" ? "ar-DZ-u-nu-latn" : "fr-FR";
  return {
    day: new Intl.DateTimeFormat(tag, { dateStyle: "long", timeZone: "Africa/Algiers" }),
    stamp: new Intl.DateTimeFormat(tag, { dateStyle: "medium", timeStyle: "short", hourCycle: "h23", timeZone: "Africa/Algiers" }),
  };
}

/** Steps from « Reçue » to « Livrée », with the time each was reached (not for a cancelled or returned order). */
export function StatusTimeline({ order }: { order: Tracked }) {
  const { t } = useLocale();
  const { stamp } = useOrderDates();
  const reached = new Map(order.statusEvents.map((e) => [e.toStatus, e.createdAt]));
  const currentIndex = FLOW.indexOf(order.status as (typeof FLOW)[number]);
  return (
    <section aria-labelledby="h-status">
      <h2 id="h-status" className="font-display opsz-24 text-2xl">{t("track.status")}</h2>
      <ol className="mt-6 grid">
        {FLOW.map((s, i) => {
          const done = i <= currentIndex;
          const current = i === currentIndex;
          const at = reached.get(s);
          return (
            <li key={s} aria-current={current ? "step" : undefined} className="grid grid-cols-[2rem_1fr] gap-3">
              <span className="flex flex-col items-center">
                <span className={`grid size-7 place-items-center rounded-full border ${done ? "bg-accent border-accent text-on-accent" : "border-ligne-forte text-brume"}`}>
                  {done ? <Icon name="check" className="size-4" /> : <span className="num text-small">{i + 1}</span>}
                </span>
                {i < FLOW.length - 1 && <span className={`min-h-6 w-px flex-1 ${i < currentIndex ? "bg-accent" : "bg-ligne"}`} />}
              </span>
              <span className="pt-0.5 pb-5">
                <span className={current ? "font-semibold" : done ? "" : "text-brume"}>{t(`status.${s}`)}</span>
                {at && <span className="text-brume num block text-small">{stamp.format(new Date(at))}</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
