import { Picture } from "~/components/ui/picture";

/**
 * A house's logo in a 2:1 box, whole, its white ground melted into the page. The name is always written next to it,
 * so the logo itself is decorative. No logo: the initial on a powder tile. Set the width with `className`.
 */
export function BrandLogo({ brand, sizes, className }: { brand: { name: string; logoUrl: string | null }; sizes: string; className: string }) {
  return (
    <Picture
      preset="brand-logo"
      src={brand.logoUrl}
      alt=""
      sizes={sizes}
      className={`shrink-0 ${className}`}
      fallback={<span className="bg-poudre font-display opsz-24 grid size-full place-items-center text-xl">{brand.name.charAt(0)}</span>}
    />
  );
}
