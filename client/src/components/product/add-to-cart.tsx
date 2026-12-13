import { useState } from "react";
import { Link } from "react-router";
import type { Product } from "~/types/store";
import { useLocale } from "~/lib/use-locale";
import { useAddToCart } from "~/features/cart/fly";
import { MAX_QTY } from "~/features/cart/cart";
import { Icon } from "~/components/store/icons";

/** Pre-selected size: the one the link asked for (`?v=`, a décant card, D-086), else the full bottle if in stock, else the largest size in stock, else the full bottle. */
export function defaultVariant(product: Product, asked?: string | null) {
  const wanted = product.variants.find((v) => v.id === asked);
  if (wanted) return wanted;
  const bySize = [...product.variants].sort((a, b) => b.size - a.size);
  return bySize.find((v) => v.available > 0) ?? bySize[0];
}

/** Size chips → live price & stock → quantity → add to cart. Product page. */
export function AddToCart({ product, initial, onSelect }: { product: Product; initial?: string; onSelect?: (variantId: string) => void }) {
  const { t, path, price, size } = useLocale();
  const addToCart = useAddToCart();
  const firstAvailable = defaultVariant(product, initial);
  const [variantId, setVariantId] = useState(firstAvailable?.id ?? "");
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const v = product.variants.find((x) => x.id === variantId) ?? firstAvailable;
  if (!v) return null;

  const decants = product.variants.filter((x) => x.decant);
  const groups = decants.length && decants.length < product.variants.length
    ? [{ key: "bottle", label: t("product.sizeBottle"), items: product.variants.filter((x) => !x.decant) }, { key: "decant", label: t("product.sizeDecant"), items: decants }]
    : [{ key: "all", label: null, items: product.variants }];
  const label = `${v.concentration ? `${t(`concentration.${v.concentration}`)} ` : ""}${size(v.size, v.sizeUnit)}`;
  const soldOut = v.available <= 0;
  // A sold-out size points at one that can be bought, else at the same rayon's perfumes in stock (UX audit 2026-12).
  const other = soldOut ? product.variants.find((x) => x.available > 0) : undefined;
  const low = !soldOut && v.available <= 3;

  const choose = (id: string) => {
    setVariantId(id);
    setQty(1);
    onSelect?.(id);
  };
  const add = (e: React.MouseEvent<HTMLButtonElement>) => {
    const started = addToCart(e.currentTarget, v.id, qty, {
      slug: product.slug, nameFr: product.nameFr, nameAr: product.nameAr, brand: product.brand.name, label, image: product.images[0]?.url ?? null, priceDa: v.priceDa,
    });
    if (!started) return; // a double tap while the bottle flies
    setAdded(true);
    setTimeout(() => setAdded(false), 1800);
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {product.variants.length > 1 && (
        <fieldset className="min-w-0">
          {/* D-085: with décants, whole bottles and décants are two labelled rows (order within each unchanged);
              their labels then take the legend's place on screen (t-micro stays off the storefront, D-076). */}
          <legend className={groups.length > 1 ? "sr-only" : "text-brume mb-2 text-small"}>{t("product.size")}</legend>
          <div className="grid gap-3">
            {groups.map((g) => (
              <div key={g.key} className="grid gap-2" role={g.label ? "group" : undefined} aria-label={g.label ?? undefined}>
                {/* The group's name is its aria-label; the décant line also says what a décant is (UX audit 2026-12). */}
                {g.label && (
                  <span className="text-brume text-small">
                    <span aria-hidden>{g.label}</span>
                    {g.key === "decant" && <> · {t("product.decantHint")}</>}
                  </span>
                )}
                <div className="flex flex-wrap gap-2">
                  {g.items.map((x) => (
                    <button
                      key={x.id}
                      type="button"
                      aria-pressed={x.id === v.id}
                      onClick={() => choose(x.id)}
                      className={`border-ligne-forte text-brume hover:border-prune hover:text-prune aria-pressed:border-accent aria-pressed:bg-nacre aria-pressed:text-accent aria-pressed:shadow-[inset_0_0_0_1px_var(--color-accent)] aria-pressed:font-semibold min-w-16 rounded-xs border px-3 py-1.5 text-small transition-colors min-h-11 ${x.available <= 0 ? "line-through decoration-1" : ""}`}
                    >
                      <span className="num">{size(x.size, x.sizeUnit)}</span>
                      {x.concentration && product.variants.some((y) => y.concentration !== x.concentration) && <span className="ms-1 text-small">{t(`concentration.${x.concentration}`)}</span>}
                      {/* Every price at a glance: no tapping each size to compare (UX audit 2026-12). */}
                      <span className="num block font-normal">{price(x.priceDa)}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </fieldset>
      )}

      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-3" aria-live="polite">
          <span className="num text-2xl font-semibold">{price(v.priceDa)}</span>
          {v.compareAtDa && v.compareAtDa > v.priceDa && <span className="num text-brume line-through">{price(v.compareAtDa)}</span>}
          {v.discountPercent && <span className="bg-accent text-on-accent num rounded-xs px-1.5 py-1 text-micro font-bold">−{v.discountPercent} %</span>}
        </div>
        <span className={`text-small ${soldOut ? "text-danger" : low ? "text-accent" : "text-brume"}`}>
          {soldOut ? t("product.soldOut") : low ? t("product.lowStock", { count: v.available }) : t("product.inStock")}
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="border-ligne-forte inline-flex items-center rounded-xs border" role="group" aria-label={t("product.qty")}>
          <button type="button" className="hover:bg-poudre grid size-12 place-items-center disabled:opacity-40" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1 || soldOut} aria-label={t("product.decrease")}>
            <Icon name="minus" className="size-4" />
          </button>
          <span className="num w-8 text-center">{qty}</span>
          <button type="button" className="hover:bg-poudre grid size-12 place-items-center disabled:opacity-40" onClick={() => setQty((q) => Math.min(Math.min(MAX_QTY, v.available), q + 1))} disabled={qty >= Math.min(MAX_QTY, v.available) || soldOut} aria-label={t("product.increase")}>
            <Icon name="plus" className="size-4" />
          </button>
        </div>
        <button
          type="button"
          onClick={add}
          disabled={soldOut}
          className="btn-primary h-12 flex-1 px-5"
        >
          {added ? <><Icon name="check" className="size-4.5" /> {t("product.added")}</> : t("product.addToCart")}
        </button>
      </div>
      {soldOut && (other ? (
        <button type="button" onClick={() => choose(other.id)} className="text-link justify-self-start text-sm underline min-h-11">
          {t("product.alsoIn", { size: `${size(other.size, other.sizeUnit)}${other.decant ? ` (${t("cart.decant")})` : ""}` })}
        </button>
      ) : (
        <Link to={`${path(`/rayon/${product.category.slug}`)}?inStock=1`} className="text-link justify-self-start text-sm underline min-h-11 inline-flex items-center">
          {t("product.inStockNearby")}
        </Link>
      ))}
      <p className="text-brume flex items-center gap-2 text-small"><Icon name="cash" className="text-accent size-4.5 shrink-0" /> {t("product.reassure")}</p>
    </div>
  );
}
