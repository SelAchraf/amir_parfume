import { Link } from "react-router";
import type { Card } from "~/types/store";
import { useLocale } from "~/lib/use-locale";
import { useWishlist } from "~/features/wishlist/wishlist";
import { Icon } from "~/components/store/icons";
import { Picture } from "~/components/ui/picture";

/** The name is the one link; its hit area covers the whole card (one tab stop), the heart sits above it. */
export function ProductCard({ card, priority, large }: { card: Card; priority?: boolean | "eager"; large?: boolean }) {
  const { t, pick, langOf, path, price, size } = useLocale();
  const wish = useWishlist();
  const name = pick(card.nameFr, card.nameAr);
  const saved = wish.has(card.id);
  const [first, second] = card.images;
  const alt = pick(first?.altFr ?? "", first?.altAr) || `${card.brand.name} ${name}`;
  return (
    <article className={`group relative flex flex-col gap-3 ${large ? "lg:flex-1" : ""}`}>
      <div className={`stage relative overflow-hidden ${large ? "lg:min-h-105 lg:flex-1" : ""}`}>
        <span className={large ? "block aspect-5/4 lg:absolute lg:inset-0 lg:aspect-auto" : "block aspect-4/5"}>
          <Picture
            preset={large ? "product-stage" : "product-card"}
            src={first?.url}
            source={first}
            alt={first ? alt : ""}
            sizes={large ? "(min-width: 1320px) 630px, (min-width: 1024px) 47vw, 59vw" : undefined}
            priority={priority}
            fill
            imgClassName={`transition-[translate,scale,opacity] duration-320 group-hover:-translate-y-1.5 group-hover:scale-[1.02] ${second ? "pointer-fine:group-hover:opacity-0" : ""}`}
          />
          {/* Second view on hover; touch phones never download it. */}
          {second && (
            <Picture preset={large ? "product-stage" : "product-card"} src={second.url} source={second} alt="" fill className="pointer-coarse:hidden" imgClassName="opacity-0 transition-opacity duration-320 group-hover:opacity-100" />
          )}
        </span>
        <span className="absolute inset-s-3 bottom-3 flex gap-1.5">
          {card.discountPercent ? <span className="bg-accent text-on-accent num rounded-xs px-1.5 py-1 text-micro font-bold">−{card.discountPercent} %</span> : null}
          {!card.inStock && <span className="bg-poudre text-prune rounded-xs px-1.5 py-1 text-micro font-semibold">{t("card.soldOut")}</span>}
        </span>
      </div>
      <button
        type="button"
        onClick={() => wish.toggle(card)}
        aria-pressed={saved}
        aria-label={t(saved ? "card.removeWish" : "card.addWish", { name })}
        className="hover:bg-poudre absolute inset-e-1 top-1 z-10 grid size-11 place-items-center rounded-xs transition-colors"
      >
        <Icon name="heart" className={`size-5 ${saved ? "fill-accent text-accent" : "text-prune"}`} />
      </button>
      <div className="grid gap-1">
        <h3 className={`opsz-24 leading-tight ${large ? "text-2xl" : "text-lg sm:text-xl"}`}>
          <Link to={path(`/parfum/${card.slug}`) + (card.decant ? `?v=${card.defaultVariantId}` : "")} prefetch="intent" dir="auto" lang={langOf(card.nameAr)} className="focus-visible:after:outline-accent group-hover:text-accent transition-colors duration-160 outline-none group-hover:underline after:absolute after:inset-0 focus-visible:after:outline-2 focus-visible:after:outline-offset-4">
            {name}
          </Link>
        </h3>
        <span className="text-sm">{card.brand.name}</span>
        {/* The original a dupe shopper is looking for, in their own words (D-005, UX audit 2026-12). */}
        {card.inspiredByName && <span className="text-brume text-sm">{t("inspired.label")} <bdi>{card.inspiredByName}</bdi></span>}
        <span className="text-brume text-sm">
          {card.concentration ? t(`concentration.${card.concentration}`) : pick(card.category.nameFr, card.category.nameAr)} · <span className="num">{size(card.size, card.sizeUnit)}</span>
        </span>
        <span className="mt-0.5 flex flex-wrap items-baseline gap-x-2.5">
          <span className="num font-semibold">{price(card.priceDa)}</span>
          {card.compareAtDa && card.compareAtDa > card.priceDa ? <span className="num text-brume text-sm line-through">{price(card.compareAtDa)}</span> : null}
        </span>
      </div>
    </article>
  );
}
