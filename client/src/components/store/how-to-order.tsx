import { Fragment } from "react";
import { Link } from "react-router";
import { useLocale } from "~/lib/use-locale";
import { whatsappLink } from "~/lib/phone";
import { Icon } from "./icons";

type Step = { title: string; text: string };

/** Figures inside a sentence stay an LTR run in Arabic (« 69 ولاية »). */
function isolateNumbers(text: string) {
  return text.split(/(\d+)/).map((part, i) => (i % 2 ? <bdi key={i} dir="ltr" className="num">{part}</bdi> : <Fragment key={i}>{part}</Fragment>));
}

/**
 * « Comment commander »: the home page's closing section. Shoppers from Instagram or TikTok learn the cash-on-delivery
 * flow before they order, and expect the confirmation call (step 2, the one that loses orders, carries the emphasis).
 * The thread between the numerals draws with the scroll where the browser supports it (`thread-draw`); it is simply
 * there otherwise, and the page reads the same without JS.
 */
export function HowToOrder({ whatsapp }: { whatsapp?: string | null }) {
  const { t, path } = useLocale();
  const steps = t("howto.steps", { returnObjects: true }) as Step[];
  return (
    // Last on the page: the negative margin takes back the footer's own, so the band sits on the footer's hairline.
    <section aria-labelledby="h-order" className="bg-poudre -mb-24 py-16 lg:py-28">
      <div className="mx-auto grid max-w-330 gap-y-10 px-4 sm:px-8 lg:grid-cols-12 lg:grid-rows-[auto_1fr] lg:gap-x-12">
        <div className="lg:col-span-5">
          <h2 id="h-order" className="section-title rtl:leading-[1.5]">{t("howto.title")}</h2>
          <p className="text-brume mt-4 max-w-[36ch] text-lg">{t("howto.lede")}</p>
        </div>
        <ol className="border-ligne-forte/40 border-y lg:col-span-7 lg:col-start-6 lg:row-span-2">
          {steps.map((s, i) => {
            const call = i === 1;
            const last = i === steps.length - 1;
            return (
              <li key={s.title} className="grid grid-cols-[3.5rem_1fr] gap-x-4 sm:grid-cols-[5rem_1fr] sm:gap-x-6 lg:grid-cols-[6.5rem_1fr]">
                <div aria-hidden className="flex flex-col items-center pt-6 lg:pt-8">
                  <span className={`font-display opsz-60 text-[3.5rem] leading-none sm:text-7xl lg:text-[5.5rem] ${call ? "text-accent" : ""}`}>{i + 1}</span>
                  {!last && <span className="thread-draw bg-accent mt-3 w-px min-h-6 flex-1" />}
                </div>
                <div className={`pt-7 sm:pt-8 lg:pt-10 ${last ? "pb-8 lg:pb-10" : "pb-10 lg:pb-14"}`}>
                  <h3 className="font-display opsz-24 text-h3 leading-tight sm:text-[1.75rem] rtl:leading-[1.5]">{s.title}</h3>
                  <p className="text-brume mt-2 max-w-[52ch]">{isolateNumbers(s.text)}</p>
                  {call && (
                    <p className="text-prune mt-4 flex max-w-[52ch] items-start gap-3 font-semibold">
                      <Icon name="phone" className="text-accent mt-0.5 size-5 shrink-0" />
                      {t("howto.answer")}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap lg:col-span-5 lg:row-start-2 lg:w-fit lg:flex-col lg:items-stretch lg:self-start">
          <Link to={path("/parfums")} prefetch="intent" className="btn-primary h-12 px-6 text-base">
            {t("home.heroCta")} <Icon name="arrow" className="flip-rtl size-4.5" />
          </Link>
          {whatsapp && (
            <a href={whatsappLink(whatsapp)} target="_blank" rel="noopener" className="btn-ghost min-h-12 px-6 py-2.5 text-center text-base">
              <Icon name="whatsapp" className="size-5 shrink-0" /> {t("howto.ask")}
            </a>
          )}
        </div>
      </div>
    </section>
  );
}
