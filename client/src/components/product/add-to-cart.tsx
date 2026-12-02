import { useState } from "react";
import type { Product } from "~/types/store";
import { useLocale } from "~/lib/use-locale";
import { whatsappLink } from "~/lib/phone";
import { useAddToCart } from "~/features/cart/fly";
import { useShell } from "~/app/locale-boundary";
import { absUrl } from "~/lib/seo";
import { Icon } from "~/components/store/icons";

/** Pre-selected size: the full bottle if in stock, else the largest size in stock, else the full bottle. */
export function defaultVariant(product: Product) {
  const bySize = [...product.variants].sort((a, b) => b.size - a.size);
  return bySize.find((v) => v.available > 0) ?? bySize[0];
}

/** Size chips → live price & stock → quantity → add to cart / WhatsApp. Used by the hero and the product page. */
export function AddToCart({ product, compact, onSelect }: { product: Product; compact?: boolean; onSelect?: (variantId: string) => void }) {
  const { t, pick, path, price, size } = useLocale();
  const addToCart = useAddToCart();
  const { settings } = useShell();
  const firstAvailable = defaultVariant(product);
  const [variantId, setVariantId] = useState(firstAvailable?.id ?? "");
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const v = product.variants.find((x) => x.id === variantId) ?? firstAvailable;
  if (!v) return null;

  const name = pick(product.nameFr, product.nameAr);
  const label = `${v.concentration ? `${t(`concentration.${v.concentration}`)} ` : ""}${size(v.size, v.sizeUnit)}`;
  const soldOut = v.available <= 0;
  const low = !soldOut && v.available <= 3;

  const choose = (id: string) => {
    setVariantId(id);
    setQty(1);
    onSelect?.(id);
  };
  const add = (e: React.MouseEvent<HTMLButtonElement>) => {
    void addToCart(e.currentTarget, v.id, qty, {
      slug: product.slug, nameFr: product.nameFr, nameAr: product.nameAr, brand: product.brand.name, label, image: product.images[0]?.url ?? null, priceDa: v.priceDa,
    });
    setAdded(true);
    setTimeout(() => setAdded(false), 1800);
  };
  const wa = settings.store
    ? whatsappLink(settings.store.whatsapp, t("product.whatsappMessage", { name: `${product.brand.name} ${name}`, size: label, price: price(v.priceDa), url: absUrl(path(`/parfum/${product.slug}`)) }))
    : null;

  return (
    <div className="grid gap-4">
      {product.variants.length > 1 && (
        <fieldset>
          <legend className="text-fumee mb-2 text-[0.8125rem]">{t("product.size")}</legend>
          <div className="flex flex-wrap gap-2">
            {product.variants.map((x) => (
              <button
                key={x.id}
                type="button"
                aria-pressed={x.id === v.id}
                onClick={() => choose(x.id)}
                className={`border-ligne aria-pressed:border-ivoire aria-pressed:text-ivoire text-fumee hover:border-fumee-fonce hover:text-ivoire min-w-16 rounded-xs border px-3 text-[0.8125rem] transition-colors ${compact ? "h-10" : "h-11"} ${x.available <= 0 ? "line-through decoration-1" : ""}`}
              >
                <span className="num">{size(x.size, x.sizeUnit)}</span>
                {!compact && x.concentration && product.variants.some((y) => y.concentration !== x.concentration) && <span className="ms-1 text-xs">{t(`concentration.${x.concentration}`)}</span>}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-3" aria-live="polite">
          <span className={`num font-semibold ${compact ? "text-lg" : "text-2xl"}`}>{price(v.priceDa)}</span>
          {v.compareAtDa && v.compareAtDa > v.priceDa && <span className="num text-fumee line-through">{price(v.compareAtDa)}</span>}
          {v.discountPercent && <span className="bg-accent text-noir num rounded-xs px-1.5 py-1 text-micro font-bold">−{v.discountPercent} %</span>}
        </div>
        <span className={`text-[0.8125rem] ${soldOut ? "text-danger" : low ? "text-accent" : "text-fumee"}`}>
          {soldOut ? t("product.soldOut") : low ? t("product.lowStock", { count: v.available }) : t("product.inStock")}
        </span>
      </div>

      <div className="flex gap-2">
        {!compact && (
          <div className="border-ligne inline-flex items-center rounded-xs border" role="group" aria-label={t("product.qty")}>
            <button type="button" className="hover:bg-charbon grid size-12 place-items-center disabled:opacity-40" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1 || soldOut} aria-label={t("product.decrease")}>
              <Icon name="minus" className="size-4" />
            </button>
            <span className="num w-8 text-center">{qty}</span>
            <button type="button" className="hover:bg-charbon grid size-12 place-items-center disabled:opacity-40" onClick={() => setQty((q) => Math.min(Math.min(10, v.available), q + 1))} disabled={qty >= Math.min(10, v.available) || soldOut} aria-label={t("product.increase")}>
              <Icon name="plus" className="size-4" />
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={add}
          disabled={soldOut}
          className="bg-accent text-noir hover:bg-accent-vif disabled:bg-graphite disabled:text-fumee inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xs px-5 text-sm font-semibold tracking-[0.02em] transition-colors disabled:cursor-not-allowed"
        >
          {added ? <><Icon name="check" className="size-4.5" /> {t("product.added")}</> : t("product.addToCart")}
        </button>
        {wa && (
          <a href={wa} target="_blank" rel="noopener" aria-label={t("product.orderWhatsapp")} title={t("product.orderWhatsapp")} className="border-ligne hover:border-fumee grid h-12 w-12 shrink-0 place-items-center rounded-xs border">
            <Icon name="chat" />
          </a>
        )}
      </div>
      {!compact && wa && (
        <a href={wa} target="_blank" rel="noopener" className="text-fumee hover:text-ivoire inline-flex items-center gap-2 text-sm">
          <Icon name="chat" className="size-4" /> {t("product.orderWhatsapp")}
        </a>
      )}
    </div>
  );
}
