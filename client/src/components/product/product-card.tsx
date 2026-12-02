import { Link } from "react-router";
import type { Card } from "~/types/store";
import { useLocale } from "~/lib/use-locale";
import { useWishlist } from "~/features/wishlist/wishlist";
import { Icon } from "~/components/store/icons";
import { StageImage } from "./stage-image";

export function ProductCard({ card, priority, large }: { card: Card; priority?: boolean; large?: boolean }) {
  const { t, pick, path, price, size } = useLocale();
  const wish = useWishlist();
  const name = pick(card.nameFr, card.nameAr);
  const saved = wish.has(card.id);
  const alt = `${card.brand.name} ${name}`;
  const [first, second] = card.images;
  return (
    <article className={`group relative flex flex-col gap-3 ${large ? "lg:flex-1" : ""}`}>
      <Link to={path(`/parfum/${card.slug}`)} prefetch="intent" className={`stage relative block overflow-hidden no-underline ${large ? "lg:min-h-105 lg:flex-1" : ""}`} aria-label={alt}>
        <span className={large ? "block aspect-5/4 lg:absolute lg:inset-0 lg:aspect-auto" : "block aspect-4/5"}>
          <StageImage
            img={first}
            alt={alt}
            sizes={large ? "(min-width: 1024px) 50vw, 100vw" : "(min-width: 1024px) 25vw, 50vw"}
            priority={priority}
            className="absolute inset-0 size-full object-contain p-[8%] transition-[transform,opacity] duration-640 ease-expo group-hover:-translate-y-1.5 group-hover:scale-[1.02]"
          />
          {second && (
            <StageImage img={second} alt="" sizes="25vw" className="absolute inset-0 size-full object-contain p-[8%] opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
          )}
        </span>
        <span className="absolute inset-s-3 bottom-3 flex gap-1.5">
          {card.discountPercent ? <span className="bg-accent text-on-accent num rounded-xs px-1.5 py-1 text-micro font-bold">−{card.discountPercent} %</span> : null}
          {!card.inStock && <span className="bg-poudre text-prune rounded-xs px-1.5 py-1 text-micro font-semibold">{t("card.soldOut")}</span>}
        </span>
      </Link>
      <button
        type="button"
        onClick={() => wish.toggle(card)}
        aria-pressed={saved}
        aria-label={t(saved ? "card.removeWish" : "card.addWish", { name })}
        className="hover:bg-poudre absolute inset-e-2 top-2 grid size-10 place-items-center rounded-xs transition-colors"
      >
        <Icon name="heart" className={`size-5 ${saved ? "fill-accent text-accent" : "text-prune"}`} />
      </button>
      <div className="grid gap-1">
        <span className="micro text-brume">{card.brand.name}</span>
        <h3 className={`opsz-24 leading-tight ${large ? "text-2xl" : "text-lg sm:text-xl"}`}>
          <Link to={path(`/parfum/${card.slug}`)} prefetch="intent" dir="auto" className="no-underline hover:underline">
            {name}
          </Link>
        </h3>
        <span className="text-brume text-sm">
          {card.concentration ? t(`concentration.${card.concentration}`) : pick(card.category.nameFr, card.category.nameAr)} · <span className="num">{size(card.size, card.sizeUnit)}</span>
        </span>
        <span className="mt-0.5 flex flex-wrap items-baseline gap-x-2.5">
          {card.multipleSizes && <span className="text-brume text-xs">{t("card.from")}</span>}
          <span className="num font-semibold">{price(card.priceDa)}</span>
          {card.compareAtDa && card.compareAtDa > card.priceDa ? <span className="num text-brume text-sm line-through">{price(card.compareAtDa)}</span> : null}
        </span>
      </div>
    </article>
  );
}
