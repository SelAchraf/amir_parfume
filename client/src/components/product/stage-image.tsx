import { blurPlaceholder, imageSrcSet, imageUrl } from "~/lib/image";
import type { Img } from "~/types/store";

/** Product picture on the spotlight stage (DESIGN.md §5). Explicit size → no layout shift. */
export function StageImage({ img, alt, sizes, priority, flySource, className = "" }: { img: Img | undefined; alt: string; sizes: string; priority?: boolean; flySource?: boolean; className?: string }) {
  if (!img) return <div className={`stage ${className}`} aria-hidden />;
  const blur = blurPlaceholder(img.url);
  return (
    <img
      src={imageUrl(img.url, 768)}
      srcSet={imageSrcSet(img.url)}
      sizes={sizes}
      width={img.width}
      height={img.height}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding="async"
      className={className}
      data-fly-source={flySource || undefined}
      style={blur ? { backgroundImage: `url(${blur})`, backgroundSize: "cover" } : undefined}
    />
  );
}
