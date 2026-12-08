import { Link } from "react-router";
import { useLocale } from "~/lib/use-locale";

/** Home / … / this page. A level without `to` is plain text. The links are 44 px tall; the negative margin keeps the row visually small. */
export function Breadcrumbs({ links = [], current }: { links?: { to?: string; label: string }[]; current: string }) {
  const { t, path } = useLocale();
  return (
    <nav aria-label={t("listing.breadcrumbs")} className="text-brume -mt-3 mb-2 text-[0.8125rem]">
      <ol className="flex flex-wrap items-center gap-x-2">
        {[{ to: "/", label: t("nav.home") }, ...links].map((l: { to?: string; label: string }) => (
          <li key={l.label} className="flex items-center gap-2">
            {l.to ? <Link to={path(l.to)} className="text-brume hover:text-prune inline-flex min-h-11 min-w-11 items-center no-underline">{l.label}</Link> : l.label}
            <span aria-hidden>/</span>
          </li>
        ))}
        <li aria-current="page" className="text-prune">{current}</li>
      </ol>
    </nav>
  );
}
