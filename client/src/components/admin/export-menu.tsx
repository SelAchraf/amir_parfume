import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { AdminIcon } from "./icons";
import { useAdminI18n } from "./i18n";
import { buttonClass, cx } from "./ui";

export type ExportOption = { href: string; label: string; hint: string; isDefault?: boolean };

/**
 * « Exporter » menu button (WAI-ARIA menu button pattern): Enter, Space or ↓ opens on the first
 * item, ↑ on the last; ↑ ↓ Home End move; Escape closes and gives focus back; Tab or a click outside
 * closes. Items are plain download links, so the browser handles the file.
 */
export function ExportMenu({ options, count, notice, label }: { options: ExportOption[]; count: string; notice?: string; label: string }) {
  const { t } = useAdminI18n();
  const [open, setOpen] = useState(false);
  const [focusIndex, setFocusIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    itemRefs.current[focusIndex]?.focus();
  }, [open, focusIndex]);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  const show = (index: number) => {
    setFocusIndex(index);
    setOpen(true);
  };
  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) buttonRef.current?.focus();
  };
  const last = options.length - 1;

  const onButtonKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      show(0);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      show(last);
    }
  };
  const onMenuKey = (e: KeyboardEvent) => {
    const moves: Record<string, number> = {
      ArrowDown: focusIndex === last ? 0 : focusIndex + 1,
      ArrowUp: focusIndex === 0 ? last : focusIndex - 1,
      Home: 0,
      End: last,
    };
    if (e.key in moves) {
      e.preventDefault();
      setFocusIndex(moves[e.key] ?? 0);
    } else if (e.key === "Escape") {
      e.preventDefault();
      close(true);
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        id={`${id}-button`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `${id}-menu` : undefined}
        onClick={() => (open ? close(false) : show(0))}
        onKeyDown={onButtonKey}
        className={buttonClass("secondary")}
      >
        <AdminIcon name="download" className="size-4" />
        {label}
        <AdminIcon name="chevron-down" className={cx("size-4 transition-transform duration-150 ease-expo", open && "rotate-180")} />
      </button>
      {open && (
        <div className="bg-nacre border-trait-fort absolute top-full z-30 mt-1.5 w-[min(20rem,calc(100vw-2rem))] rounded-xs border shadow-[0_8px_24px_color-mix(in_oklab,var(--color-prune)_14%,transparent)] max-sm:start-0 sm:end-0">
          <p id={`${id}-count`} className="text-encre-2 border-trait border-b px-3.5 py-2.5 text-xs">
            {count}
          </p>
          {notice && (
            <p role="note" className="bg-alerte-fond text-alerte border-trait flex gap-2 border-b px-3.5 py-2.5 text-xs leading-relaxed font-semibold">
              <AdminIcon name="alert" className="mt-px size-4 shrink-0" />
              {notice}
            </p>
          )}
          <div role="menu" id={`${id}-menu`} aria-labelledby={`${id}-button`} aria-describedby={`${id}-count`} onKeyDown={onMenuKey} className="p-1">
            {options.map((o, i) => (
              <a
                key={o.href}
                ref={(el) => {
                  itemRefs.current[i] = el;
                }}
                role="menuitem"
                tabIndex={-1}
                href={o.href}
                download
                onClick={() => close(true)}
                onMouseEnter={() => setFocusIndex(i)}
                className="hover:bg-poudre/60 focus:bg-poudre/60 flex flex-col gap-0.5 rounded-xs px-2.5 py-2 no-underline focus-visible:outline-offset-[-2px]"
              >
                <span className="text-encre flex items-baseline justify-between gap-3 text-sm font-semibold">
                  {/* A Latin-only label (« Excel (.xlsx) ») is isolated so its parentheses hold in Arabic; a mixed one follows the page. */}
                  {/^[ -\u024f]*$/.test(o.label) ? <bdi>{o.label}</bdi> : <span>{o.label}</span>}
                  {o.isDefault && <span className="text-accent text-xs font-semibold">{t("orders.exportMenu.default")}</span>}
                </span>
                <span className="text-encre-2 text-xs">{o.hint}</span>
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
