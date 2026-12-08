import { useRef, useState } from "react";
import { presetImage } from "~/lib/image";
import { useLocale } from "~/lib/use-locale";
import { Icon } from "~/components/store/icons";
import { Picture } from "~/components/ui/picture";
import type { Img, Product } from "~/types/store";

/** Phones: a third of the screen, so size and price fit under the photo; a tap opens it full screen. */
const STAGE = "max-md:h-[max(13rem,32svh)] md:aspect-4/5";

/** Hover zoom shows the photo at 180 %: only worth it when the original is that large. */
const canZoom = (img: Img) => Math.max(img.width, img.height * 0.8) >= 900;

/**
 * Product photos: one scroll-snap track (swipe on phones, mirrored by the browser in RTL), thumbnails that drive it,
 * a full-screen view. Without JS the track still scrolls.
 */
export function Gallery({ product: p, name }: { product: Product; name: string }) {
  const { t, pick, rtl } = useLocale();
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const track = useRef<HTMLUListElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const many = p.images.length > 1;
  const alt = (img: Img, i: number) => {
    const own = pick(img.altFr ?? "", img.altAr) || `${p.brand.name} ${name}`;
    return many ? `${own} – ${t("product.photo", { n: i + 1 })}` : own;
  };

  const go = (i: number, instant = false) => {
    const el = track.current;
    if (!el) return;
    const behavior = instant || window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    el.scrollTo({ left: (rtl ? -1 : 1) * i * el.clientWidth, behavior });
  };
  const onScroll = () => {
    const el = track.current;
    if (el?.clientWidth) setIndex(Math.min(p.images.length - 1, Math.round(Math.abs(el.scrollLeft) / el.clientWidth)));
  };
  const zoomIn = () => {
    setOpen(true);
    dialog.current?.showModal();
  };
  const step = (d: number) => go((index + d + p.images.length) % p.images.length, true);
  const current = p.images[index];

  if (!p.images.length) {
    return <div className={`stage relative ${STAGE}`}><Picture preset="product-stage" src={null} alt="" fill /></div>;
  }
  return (
    <div className={`grid gap-3 md:sticky md:top-24 md:self-start ${many ? "lg:grid-cols-[4.5rem_minmax(0,1fr)]" : ""}`}>
      <ul ref={track} onScroll={onScroll} aria-label={t("product.photos")} className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain lg:order-2">
        {p.images.map((img, i) => (
          <li key={img.url} className="w-full shrink-0 snap-center">
            <Slide img={img} alt={alt(img, i)} first={i === 0} active={i === index} onOpen={zoomIn} />
          </li>
        ))}
      </ul>
      {many && (
        <ul className="no-scrollbar flex gap-2 overflow-x-auto p-0.5 lg:flex-col lg:overflow-visible">
          {p.images.map((img, i) => (
            <li key={img.url} className="shrink-0">
              <button
                type="button"
                onClick={() => go(i)}
                aria-current={i === index || undefined}
                aria-label={t("product.photo", { n: i + 1 })}
                className="stage aria-[current]:ring-accent ring-ligne hover:ring-ligne-forte block w-18 overflow-hidden rounded-xs ring-1 transition-shadow aria-[current]:ring-2"
              >
                <Picture preset="product-thumb" src={img.url} source={img} alt="" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <dialog
        ref={dialog}
        aria-label={current ? alt(current, index) : name}
        onClose={() => setOpen(false)}
        onKeyDown={(e) => {
          if (!many || (e.key !== "ArrowRight" && e.key !== "ArrowLeft")) return;
          step((e.key === "ArrowRight") === rtl ? -1 : 1);
        }}
        className="stage backdrop:bg-prune/45 m-0 h-dvh max-h-none w-full max-w-none p-0"
      >
        {/* Mounted on demand: a closed dialog must not download the large file. */}
        {open && current && (
          <>
            <button type="button" tabIndex={-1} aria-hidden onClick={() => dialog.current?.close()} className="absolute inset-x-4 inset-y-18 cursor-zoom-out">
              <Picture preset="product-stage" src={current.url} source={current} alt={alt(current, index)} sizes="(min-width: 768px) 70vh, 100vw" fill />
            </button>
            <button type="button" onClick={() => dialog.current?.close()} aria-label={t("nav.close")} className="btn-ghost bg-nacre absolute inset-e-4 top-4 size-11">
              <Icon name="close" />
            </button>
            {many && (
              <div className="absolute inset-x-0 bottom-4 flex items-center justify-center gap-4">
                <button type="button" onClick={() => step(-1)} aria-label={t("product.photoPrev")} className="btn-ghost bg-nacre size-11"><Icon name="arrow" className="flip-rtl size-5 rotate-180" /></button>
                <span className="num text-sm" dir="ltr">{index + 1} / {p.images.length}</span>
                <button type="button" onClick={() => step(1)} aria-label={t("product.photoNext")} className="btn-ghost bg-nacre size-11"><Icon name="arrow" className="flip-rtl size-5" /></button>
              </div>
            )}
          </>
        )}
      </dialog>
    </div>
  );
}

function Slide({ img, alt, first, active, onOpen }: { img: Img; alt: string; first: boolean; active: boolean; onOpen: () => void }) {
  const { t } = useLocale();
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const large = canZoom(img) ? presetImage(img.url, "product-stage", img) : null;
  const zoomUrl = large?.srcSet?.split(", ").at(-1)?.split(" ")[0] ?? large?.src;
  // The photo stays until the large file is there: no empty stage on a slow line.
  const [zoomReady, setZoomReady] = useState(false);
  const warmUp = () => {
    if (!zoomUrl || zoomReady) return;
    const file = new Image();
    file.onload = () => setZoomReady(true);
    file.src = zoomUrl;
  };
  const zoomed = zoom && zoomReady;
  return (
    <button
      type="button"
      tabIndex={active ? undefined : -1}
      onClick={onOpen}
      onPointerEnter={(e) => e.pointerType === "mouse" && warmUp()}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse" || !zoomUrl) return;
        const r = e.currentTarget.getBoundingClientRect();
        setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
      }}
      onPointerLeave={() => setZoom(null)}
      aria-label={`${t("product.zoom")} : ${alt}`}
      className={`stage relative block w-full cursor-zoom-in overflow-hidden -outline-offset-2 ${STAGE}`}
    >
      <Picture
        preset="product-stage"
        src={img.url}
        source={img}
        alt={alt}
        sizes="(min-width: 1320px) 654px, (min-width: 768px) 50vw, 56vw"
        priority={first}
        flySource={active}
        fill
        imgClassName={zoomed ? "lg:opacity-0" : ""}
      />
      {zoomed && (
        <span aria-hidden className="absolute inset-0 hidden bg-no-repeat mix-blend-multiply lg:block" style={{ backgroundImage: `url("${zoomUrl}")`, backgroundSize: "180%", backgroundPosition: `${zoom.x}% ${zoom.y}%` }} />
      )}
    </button>
  );
}
