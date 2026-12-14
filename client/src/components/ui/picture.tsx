import { useEffect, useRef, useState, type ReactNode } from "react";
import { IMAGE_PRESETS, isCloudinary, presetImage, type ImagePreset } from "~/lib/image";

type Props = {
  preset: ImagePreset;
  src: string | null | undefined;
  /** Size of the original when it is stored (product photos): stops the srcset there. */
  source?: { width: number; height: number };
  alt: string;
  /** Only when shown at another size than the preset's default. */
  sizes?: string;
  /**
   * `true`: the one LCP picture of the page, eager and high priority. `"eager"`: also in the first screen
   * (the second card of a two-column phone row, SEO audit G19), eager without the priority. Everything else is lazy.
   */
  priority?: boolean | "eager";
  /** Fill the (sized, positioned) parent instead of reserving the preset's own shape. */
  fill?: boolean;
  /** Shown when there is no picture or it fails to load. Default: a plain tile. */
  fallback?: ReactNode;
  flySource?: boolean;
  /** Box */
  className?: string;
  /** The <img> itself: hover motion */
  imgClassName?: string;
};

/**
 * Every storefront catalogue picture (D-072). The box has its shape before the file arrives, so nothing shifts.
 * Bottles and logos are contained and multiplied, so their white ground melts into the light stage; an ancestor
 * with a transform, opacity or z-index between this and the stage would stop that blend.
 */
export function Picture(props: Props) {
  // Remount per file: the loaded / failed state belongs to one URL.
  return <PictureBox key={props.src ?? ""} {...props} />;
}

function PictureBox({ preset, src, source, alt, sizes, priority, fill, fallback, flySource, className = "", imgClassName = "" }: Props) {
  const { ratio, mode, inset, sizes: defaultSizes } = IMAGE_PRESETS[preset];
  const img = presetImage(src, preset, source);
  const ref = useRef<HTMLImageElement>(null);
  const [state, setState] = useState<"loading" | "loaded" | "failed">("loading");

  // Server-rendered pictures can finish, or fail, before React attaches onLoad / onError.
  useEffect(() => {
    const el = ref.current;
    if (el?.complete && el.currentSrc) setState(el.naturalWidth ? "loaded" : "failed");
  }, []);

  const contain = mode !== "fill";
  // Cloudinary bakes the margin into the file; a local file gets it here.
  const padding = src && !isCloudinary(src) && inset ? `${inset * 100}%` : undefined;
  return (
    <span className={`block overflow-hidden ${fill ? "absolute inset-0" : "relative"} ${className}`} style={fill ? undefined : { aspectRatio: ratio }}>
      {img && state !== "failed" ? (
        <img
          ref={ref}
          src={img.src}
          srcSet={img.srcSet}
          sizes={img.srcSet && (sizes ?? defaultSizes)}
          width={img.width}
          height={img.height}
          alt={alt}
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority === true ? "high" : undefined}
          decoding="async"
          onLoad={() => setState("loaded")}
          onError={() => setState("failed")}
          data-fly-source={flySource || undefined}
          className={`absolute inset-0 size-full ${contain ? "object-contain mix-blend-multiply" : "object-cover"} ${imgClassName}`}
          style={{
            padding,
            // Dropped once loaded: a transparent cut-out would show it through.
            ...(img.blur && state === "loading" ? { background: `url("${img.blur}") center / ${contain ? "contain" : "cover"} no-repeat` } : null),
          }}
        />
      ) : (
        <span role={alt ? "img" : undefined} aria-label={alt || undefined} aria-hidden={alt ? undefined : true} className="absolute inset-0 grid place-items-center">
          {fallback ?? <PictureFallback mode={mode} />}
        </span>
      )}
    </span>
  );
}

/** No picture: a faint flacon outline for products (it stands on the stage), a powder tile for scenes and notes. */
function PictureFallback({ mode }: { mode: "pad" | "logo" | "fill" }) {
  if (mode !== "pad") return <span className="bg-poudre size-full" />;
  return (
    <svg viewBox="0 0 48 60" fill="none" stroke="currentColor" strokeWidth="1" className="text-ligne-forte/60 h-1/2" aria-hidden>
      <path d="M19 6h10v9H19zM21 15v4M27 15v4M12 19h24a3 3 0 0 1 3 3v29a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3V22a3 3 0 0 1 3-3zM16 31h16v13H16z" strokeLinejoin="round" />
    </svg>
  );
}
