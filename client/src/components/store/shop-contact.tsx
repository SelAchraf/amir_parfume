import { useShell } from "~/app/locale-boundary";
import { formatAlgerianMobile, whatsappLink } from "~/lib/phone";
import { useLocale } from "~/lib/use-locale";
import { Icon } from "./icons";

/** Call and WhatsApp links to the shop, from its settings; nothing when they are not filled in. */
export function ShopContact({ className = "" }: { className?: string }) {
  const { t } = useLocale();
  const s = useShell().settings.store;
  if (!s?.phone && !s?.whatsapp) return null;
  return (
    <div className={`flex flex-wrap gap-3 ${className}`}>
      {s.phone && (
        <a href={`tel:${s.phone}`} className="btn-ghost h-11 gap-2 px-4">
          <Icon name="phone" /> <span className="sr-only">{t("track.call")} </span><bdi dir="ltr" className="num">{formatAlgerianMobile(s.phone)}</bdi>
        </a>
      )}
      {s.whatsapp && (
        <a href={whatsappLink(s.whatsapp)} target="_blank" rel="noopener" className="btn-ghost h-11 gap-2 px-4">
          <Icon name="whatsapp" /> {t("track.whatsapp")}
        </a>
      )}
    </div>
  );
}
