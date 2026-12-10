import type { ReactNode } from "react";
import { Link } from "react-router";
import { useShell } from "~/app/locale-boundary";
import { Picture } from "~/components/ui/picture";
import { useLocale } from "~/lib/use-locale";

/** Nothing here yet: says so, gives the main way on (`action`, else « Voir les parfums »), then the first departments with their photos. */
export function EmptyState({ title, text, action }: { title?: string; text: string; action?: ReactNode }) {
  const { t, pick, path } = useLocale();
  const { nav } = useShell();
  const categories = nav.categories.filter((c) => c.count > 0 && c.imageUrl).slice(0, 4);
  return (
    <div className="border-ligne mt-8 border-t pt-8">
      {title && <p className="font-display opsz-24 mb-2 text-2xl">{title}</p>}
      <p className="text-brume max-w-[52ch]">{text}</p>
      {action ?? <Link to={path("/parfums")} className="btn-primary mt-6 h-12 px-6">{t("cart.emptyCta")}</Link>}
      {categories.length > 0 && (
        <section aria-labelledby="h-empty-cat" className="mt-14">
          <h2 id="h-empty-cat" className="font-display opsz-24 text-2xl">{t("home.categoriesTitle")}</h2>
          <ul className="mt-5 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {categories.map((c) => (
              <li key={c.slug}>
                <Link to={path(`/rayon/${c.slug}`)} className="group bg-nacre block no-underline">
                  <span className="bg-poudre relative block aspect-3/2 overflow-hidden">
                    <Picture preset="category-tile" src={c.imageUrl} alt="" fill imgClassName="ease-expo transition-[scale] duration-640 group-hover:scale-[1.03]" />
                  </span>
                  <span className="font-display opsz-24 group-hover:text-accent block px-3 py-3 text-lg leading-tight transition-colors">{pick(c.nameFr, c.nameAr)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
