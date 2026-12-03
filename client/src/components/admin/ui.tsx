import { createContext, useCallback, useContext, useId, useMemo, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { useAdminI18n } from "./i18n";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

// ─────────── Buttons ───────────
type Variant = "primary" | "secondary" | "ghost" | "danger";
// One hierarchy (D-052): primary is the only filled button (rose); the rest are outlined or bare.
const BTN: Record<Variant, string> = {
  primary:
    "bg-accent text-on-accent hover:bg-accent-vif disabled:bg-poudre disabled:text-encre-2 aria-disabled:bg-poudre aria-disabled:text-encre-2 aria-disabled:hover:bg-poudre",
  secondary:
    "bg-nacre text-encre border border-trait-fort hover:border-encre hover:bg-poudre/40 disabled:text-encre-2 aria-disabled:text-encre-2 aria-disabled:border-trait aria-disabled:hover:bg-nacre aria-disabled:hover:border-trait",
  ghost: "text-encre-2 hover:text-encre hover:bg-poudre disabled:text-encre-2",
  danger: "bg-nacre text-alerte border border-alerte hover:bg-alerte-fond",
};
const BTN_BASE =
  "inline-flex items-center justify-center gap-2 rounded-xs font-semibold whitespace-nowrap no-underline transition-[background-color,border-color,color,transform] duration-150 ease-expo active:translate-y-px disabled:cursor-not-allowed disabled:active:translate-y-0 aria-disabled:cursor-not-allowed aria-disabled:active:translate-y-0";
/** Button look for links (`<Link className={buttonClass("primary")}>`), so a link that acts as a button matches one. */
export const buttonClass = (variant: Variant = "secondary", size: "sm" | "md" | "lg" = "md") =>
  cx(BTN_BASE, size === "sm" ? "h-8 px-3 text-[13px]" : size === "lg" ? "h-12 px-5 text-base" : "h-10 px-4 text-sm", BTN[variant]);

/**
 * `pristine`: the form has no change to save. The button looks disabled but stays in the tab
 * order (`aria-disabled`, not `disabled`), and a click or Enter in a field does nothing.
 */
export function Button({
  variant = "secondary",
  busy,
  pristine,
  size = "md",
  className,
  children,
  onClick,
  ...rest
}: ComponentProps<"button"> & { variant?: Variant; busy?: boolean; pristine?: boolean; size?: "sm" | "md" }) {
  const { t } = useAdminI18n();
  return (
    <button
      type="button"
      {...rest}
      disabled={rest.disabled || busy}
      aria-busy={busy || undefined}
      aria-disabled={pristine || undefined}
      title={pristine ? (rest.title ?? t("common.noChanges")) : rest.title}
      onClick={(e) => {
        // Cancelling the click also cancels the implicit submit from Enter in a field.
        if (pristine) return e.preventDefault();
        onClick?.(e);
      }}
      className={cx(buttonClass(variant, size), className)}
    >
      {busy && <Spinner />}
      {children}
    </button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <span aria-hidden className={cx("inline-block size-3.5 animate-spin rounded-full border-2 border-current border-r-transparent", className)} />;
}

// ─────────── Form fields ───────────
type FieldProps = { label: string; hint?: ReactNode; error?: string; children: (id: string, describedBy: string | undefined) => ReactNode; className?: string; required?: boolean };

export function Field({ label, hint, error, children, className, required }: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errId = error ? `${id}-err` : undefined;
  return (
    <div className={cx("grid content-start gap-1.5", className)}>
      <label htmlFor={id} className="text-encre text-[13px] font-semibold">
        {label}
        {required && <span className="text-alerte" aria-hidden> *</span>}
      </label>
      {children(id, [hintId, errId].filter(Boolean).join(" ") || undefined)}
      {hint && !error && <p id={hintId} className="text-encre-2 text-xs">{hint}</p>}
      {error && <p id={errId} className="text-alerte text-xs font-medium">{error}</p>}
    </div>
  );
}

/** Full width unless the caller sets a width (Tailwind cannot tell which of two w-* classes wins). */
const width = (className?: string) => (/(^|\s)(w-|max-w-|flex-1)/.test(className ?? "") ? "" : "w-full");
const INPUT =
  "rounded-xs border border-trait-fort bg-nacre px-3 text-sm text-encre placeholder:text-encre-2 hover:border-encre-2 focus:border-accent focus:outline-none focus-visible:outline-none focus:shadow-[0_0_0_1px_var(--color-accent)] aria-[invalid=true]:border-alerte disabled:bg-poudre disabled:text-encre-2 disabled:border-trait";

export function Input({ className, ...rest }: ComponentProps<"input">) {
  // Default height unless the caller sets one (two h-* classes would race in the stylesheet).
  return <input {...rest} className={cx(INPUT, width(className), /(^|\s)h-/.test(className ?? "") ? "" : "h-10", className)} />;
}
export function Textarea({ className, ...rest }: ComponentProps<"textarea">) {
  return <textarea {...rest} className={cx(INPUT, width(className), "min-h-24 py-2 leading-relaxed", className)} />;
}
/** Width and placement classes go on the Select's wrapper; the rest (height, text size) on the control. */
const OUTER = /^([a-z0-9]+:)*(w-|max-w-|min-w-|flex-|basis-|col-|row-|self-|justify-self-|m[sexy]?-|order-)/;
/**
 * Native select with its own chevron: `appearance-none`, the chevron placed at the inline end
 * (`justify-self-end me-3`), so it keeps its padding from the border and mirrors in RTL.
 */
export function Select({ className, children, size = "md", ...rest }: Omit<ComponentProps<"select">, "size"> & { size?: "sm" | "md" }) {
  const tokens = (className ?? "").split(/\s+/).filter(Boolean);
  const outer = tokens.filter((t) => OUTER.test(t)).join(" ");
  const inner = tokens.filter((t) => !OUTER.test(t)).join(" ");
  return (
    <span className={cx("relative inline-grid", width(outer), outer)}>
      <select
        {...rest}
        className={cx(INPUT, "w-full cursor-pointer appearance-none [grid-area:1/1]", size === "sm" ? "h-8 pe-8 ps-2.5 text-[13px]" : "h-10 pe-9", inner)}
      >
        {children}
      </select>
      <svg
        aria-hidden
        viewBox="0 0 16 16"
        className={cx("text-encre-2 pointer-events-none self-center justify-self-end [grid-area:1/1]", size === "sm" ? "me-2.5 size-3.5" : "me-3 size-4")}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="m4 6 4 4 4-4" />
      </svg>
    </span>
  );
}

export function Check({ label, className, ...rest }: ComponentProps<"input"> & { label: ReactNode }) {
  return (
    <label className={cx("inline-flex cursor-pointer items-center gap-2 text-sm select-none", className)}>
      <input type="checkbox" {...rest} className="accent-accent size-4" />
      {label}
    </label>
  );
}

/** On/off switch (`role="switch"`): accent track when on, the thumb travels to the inline end (mirrored in RTL). */
export function Switch({ checked, onChange, label, hint }: { checked: boolean; onChange: (next: boolean) => void; label: string; hint?: ReactNode }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <p id={`${id}-l`} className="text-sm font-semibold">{label}</p>
        {hint && <p id={`${id}-h`} className="text-encre-2 mt-0.5 text-xs">{hint}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-l`}
        aria-describedby={hint ? `${id}-h` : undefined}
        onClick={() => onChange(!checked)}
        className={cx(
          "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-150 ease-expo",
          checked ? "bg-accent border-accent hover:bg-accent-vif" : "bg-poudre border-trait-fort hover:border-encre-2",
        )}
      >
        <span
          aria-hidden
          className={cx(
            "bg-nacre size-[18px] rounded-full shadow-[0_1px_2px_color-mix(in_oklab,var(--color-prune)_30%,transparent)] transition-transform duration-150 ease-expo",
            checked ? "translate-x-[22px] rtl:-translate-x-[22px]" : "translate-x-[2px] rtl:-translate-x-[2px]",
          )}
        />
      </button>
    </div>
  );
}

/** Counter for SEO fields: turns red past the recommended length. */
export function Counter({ value, max }: { value: string | null | undefined; max: number }) {
  const n = value?.length ?? 0;
  return <span className={cx("num text-xs", n > max ? "text-alerte font-semibold" : "text-encre-2")}>{n} / {max}</span>;
}

/**
 * A figure with its unit (« 6 900 DA », « 100 ml », a date) as one left-to-right run, so it reads
 * the same inside Arabic text (DESIGN.md §3). Tabular digits.
 */
export function Num({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span dir="ltr" className={cx("num", className)}>
      {children}
    </span>
  );
}

// ─────────── Layout bits ───────────
export function PageHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display opsz-40 text-[2rem] leading-tight">{title}</h1>
        {description && <p className="text-encre-2 mt-1.5 text-sm">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, description, children, className, actions }: { title?: string; description?: ReactNode; children: ReactNode; className?: string; actions?: ReactNode }) {
  return (
    <section className={cx("border-trait bg-nacre rounded-xs border", className)}>
      {title && (
        <header className="border-trait flex items-start justify-between gap-4 border-b px-5 py-3.5">
          <div>
            <h2 className="text-[15px] font-bold">{title}</h2>
            {description && <p className="text-encre-2 mt-0.5 text-xs">{description}</p>}
          </div>
          {actions}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

// Status tones (D-052): each one its own hue, none of them the rose accent, so "error" never reads as "brand".
const BADGE = {
  neutral: "bg-papier text-encre-2 border-trait",
  success: "bg-succes-fond text-succes border-succes/25",
  warning: "bg-avis-fond text-avis border-avis/25",
  danger: "bg-alerte-fond text-alerte border-alerte/25",
  info: "bg-info-fond text-info border-info/25",
} as const;
export function Badge({ tone = "neutral", children }: { tone?: keyof typeof BADGE; children: ReactNode }) {
  return <span className={cx("inline-flex items-center rounded-xs border px-1.5 py-0.5 text-micro leading-tight font-semibold whitespace-nowrap", BADGE[tone])}>{children}</span>;
}

export function EmptyState({ title, body, action }: { title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="grid justify-items-start gap-1.5 px-5 py-12">
      <p className="text-[15px] font-semibold">{title}</p>
      {body && <p className="text-encre-2 max-w-[52ch] text-sm">{body}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="border-alerte/30 bg-alerte-fond text-alerte rounded-xs border px-4 py-3 text-sm">
      {children}
    </div>
  );
}

// ─────────── Side sheet (native <dialog>, focus trapped by the browser) ───────────
export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const { t } = useAdminI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const setRef = useCallback(
    (el: HTMLDialogElement | null) => {
      ref.current = el;
      if (el && open && !el.open) el.showModal();
      if (el && !open && el.open) el.close();
    },
    [open],
  );
  if (!open) return null;
  return (
    <dialog
      ref={setRef}
      onClose={onClose}
      aria-label={title}
      className="admin bg-nacre text-encre fixed inset-y-0 inset-e-0 inset-s-auto m-0 h-dvh max-h-none w-[min(560px,100vw)] max-w-none p-0 shadow-[0_0_40px_color-mix(in_oklab,var(--color-prune)_16%,transparent)] backdrop:bg-prune/40"
    >
      <div className="flex h-full flex-col">
        <header className="border-trait flex items-center justify-between border-b px-6 py-4">
          <h2 className="text-lg font-bold">{title}</h2>
          <Button variant="ghost" size="sm" onClick={onClose}>
            {t("common.close")}
          </Button>
        </header>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <footer className="border-trait flex justify-end gap-2 border-t px-6 py-4">{footer}</footer>}
      </div>
    </dialog>
  );
}

// ─────────── Toasts ───────────
type Toast = { id: number; tone: "success" | "error"; text: string };
const ToastCtx = createContext<(tone: Toast["tone"], text: string) => void>(() => undefined);
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((tone: Toast["tone"], text: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, tone, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === "error" ? 7000 : 3500);
  }, []);
  const value = useMemo(() => push, [push]);
  return (
    <ToastCtx.Provider value={value}>
      {children}
      <div aria-live="polite" className="fixed inset-e-4 bottom-4 z-50 grid gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.tone === "error" ? "alert" : "status"}
            className={cx(
              "max-w-sm rounded-xs border px-4 py-3 text-sm font-semibold shadow-[0_8px_24px_color-mix(in_oklab,var(--color-prune)_14%,transparent)]",
              t.tone === "error" ? "bg-alerte-fond text-alerte border-alerte/40" : "bg-succes-fond text-succes border-succes/30",
            )}
          >
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export { cx };
