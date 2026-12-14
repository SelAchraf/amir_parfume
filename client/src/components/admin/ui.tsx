import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ComponentProps, type KeyboardEvent, type ReactNode } from "react";
import { Form, useLocation, useNavigation, useSearchParams, type Blocker } from "react-router";
import { SEARCH_MAX, useIsLeaving, useLatestParams, useLiveSearch } from "~/lib/use-live-search";
import { RequiredMark } from "~/components/ui/required-mark";
import { parseWhole } from "@shared/rules.js";
import { useErrorText } from "./form-errors";
import { useAdminI18n } from "./i18n";
import { useModalLayer } from "./use-modal-layer";
import { AdminIcon } from "./icons";
import { pageItems } from "./list-page";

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
  "inline-flex items-center justify-center gap-2 rounded-xs font-semibold whitespace-nowrap no-underline transition-[background-color,border-color,color,transform] duration-160 ease-expo active:translate-y-px disabled:cursor-not-allowed disabled:active:translate-y-0 aria-disabled:cursor-not-allowed aria-disabled:active:translate-y-0";
/** Button look for links (`<Link className={buttonClass("primary")}>`), so a link that acts as a button matches one. */
export const buttonClass = (variant: Variant = "secondary", size: "sm" | "md" | "lg" = "md") =>
  cx(BTN_BASE, size === "sm" ? "h-8 px-3 text-[13px] pointer-coarse:h-10" : size === "lg" ? "h-12 px-5 text-base" : "h-10 px-4 text-sm", BTN[variant]);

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
  return <span aria-hidden className={cx("inline-block size-3.5 animate-spin rounded-full border-2 border-current border-e-transparent", className)} />;
}

// ─────────── Form fields ───────────
type FieldProps = {
  label: string;
  hint?: ReactNode;
  error?: string;
  /** The field's key in the server's refusals (`slug`, `nameFr`): its message shows here without an `error` prop. */
  name?: string;
  children: (id: string, describedBy: string | undefined) => ReactNode;
  className?: string;
  required?: boolean;
};

/** Server refusals by field key, for the Fields below that carry a `name` (see useFieldErrors). */
export const FieldErrors = createContext<Record<string, string>>({});

/** Keeps the last save's refusals by field: `take(apiError)` in the catch, `<FieldErrors value={fields}>` around the form. */
export function useFieldErrors() {
  const errors = useErrorText();
  const [fields, setFields] = useState<Record<string, string>>({});
  const take = useCallback((e: Parameters<typeof errors.fields>[0]) => setFields(errors.fields(e)), [errors]);
  const clear = useCallback(() => setFields({}), []);
  return { fields, take, clear, count: Object.keys(fields).length };
}

/** A Field with an error marks the control inside it invalid (aria-invalid → red border), with no prop to pass. */
const FieldState = createContext<{ invalid: boolean; required: boolean }>({ invalid: false, required: false });
const useFieldState = (rest: { "aria-invalid"?: unknown; "aria-required"?: unknown; required?: boolean }) => {
  const { invalid, required } = useContext(FieldState);
  return {
    "aria-invalid": (rest["aria-invalid"] as boolean | undefined) ?? (invalid || undefined),
    "aria-required": (rest["aria-required"] as boolean | undefined) ?? (required && !rest.required ? true : undefined),
  };
};

export function Field({ label, hint, error: own, name, children, className, required }: FieldProps) {
  const fromServer = useContext(FieldErrors);
  const error = own ?? (name ? fromServer[name] : undefined);
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errId = error ? `${id}-err` : undefined;
  const state = useMemo(() => ({ invalid: Boolean(error), required: Boolean(required) }), [error, required]);
  return (
    <div className={cx("grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-1.5", className)}>
      <label htmlFor={id} className="text-encre text-[13px] font-semibold">
        {label}
        {required && <RequiredMark />}
      </label>
      <FieldState.Provider value={state}>{children(id, [hintId, errId].filter(Boolean).join(" ") || undefined)}</FieldState.Provider>
      {hint && !error && <p id={hintId} className="text-encre-2 text-xs">{hint}</p>}
      {error && <p id={errId} role="alert" className="text-alerte text-xs font-medium">{error}</p>}
    </div>
  );
}

/** Full width unless the caller sets a width (Tailwind cannot tell which of two w-* classes wins). */
const width = (className?: string) => (/(^|\s)(w-|max-w-|flex-1)/.test(className ?? "") ? "" : "w-full");
const INPUT =
  "rounded-xs border border-trait-fort bg-nacre px-3 text-sm text-encre placeholder:text-encre-2 hover:border-encre-2 focus:border-accent focus:outline-none focus-visible:outline-none focus:shadow-[0_0_0_1px_var(--color-accent)] aria-[invalid=true]:border-alerte disabled:bg-poudre disabled:text-encre-2 disabled:border-trait";

export function Input({ className, ...rest }: ComponentProps<"input">) {
  const aria = useFieldState(rest);
  // Default height unless the caller sets one (two h-* classes would race in the stylesheet).
  return <input {...rest} {...aria} className={cx(INPUT, width(className), /(^|\s)h-/.test(className ?? "") ? "" : "h-10", className)} />;
}
export function Textarea({ className, ...rest }: ComponentProps<"textarea">) {
  const aria = useFieldState(rest);
  return <textarea {...rest} {...aria} className={cx(INPUT, width(className), "min-h-24 py-2 leading-relaxed", className)} />;
}

/** A number field's value: a whole number, `null` when left empty, `NaN` while the text is not a number. */
export type NumberValue = number | null;
/** True when a NumberInput holds text that is not a number: block the save, its own message says why. */
export const isBadNumber = (n: NumberValue | undefined) => typeof n === "number" && Number.isNaN(n);
const asText = (n: NumberValue) => (n === null || Number.isNaN(n) ? "" : String(n));

/**
 * Whole numbers typed as text (forms audit FM3, D-092): DA, ml, units, days. Reads « 1 500 », « 1500 DA »,
 * Arabic digits; refuses « 1.500 » or « 1,5 » with a message instead of guessing (a number input turned « 1.500 »
 * into 1.5, then 100). Empty stays empty (`null`), never a silent 0. The text typed is kept while it is wrong.
 */
export function NumberInput({ value, onValue, max, quiet, className, onBlur, ...rest }: Omit<ComponentProps<"input">, "value" | "onChange" | "type" | "max"> & {
  value: NumberValue;
  onValue: (n: NumberValue) => void;
  max?: number;
  /** No message under the field (table cells): the caller says what is wrong for the whole row. */
  quiet?: boolean;
}) {
  const errors = useErrorText();
  const [text, setText] = useState(asText(value));
  const [seen, setSeen] = useState(value);
  // The value changed from outside (reset, reload, another control): show it, unless the text already says it.
  if (!Object.is(value, seen)) {
    setSeen(value);
    if (!Number.isNaN(value)) {
      const r = parseWhole(text, max);
      if (!r.ok || r.value !== value) setText(asText(value));
    }
  }
  const [shown, setShown] = useState(false);
  const r = parseWhole(text, max);
  const issue = shown ? errors.number(r, max) : undefined;
  const ownId = useId();
  const aria = useFieldState(rest);
  return (
    <>
      <input
        {...rest}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={text}
        onChange={(e) => {
          const next = parseWhole(e.target.value, max);
          setText(e.target.value);
          // A fix clears the message at once; a new mistake waits for the blur (no red while typing « 1 5 »).
          if (next.ok) setShown(false);
          onValue(next.ok ? next.value : Number.NaN);
        }}
        onBlur={(e) => { setShown(true); onBlur?.(e); }}
        aria-invalid={issue ? true : aria["aria-invalid"]}
        aria-required={aria["aria-required"]}
        aria-describedby={cx(rest["aria-describedby"], issue && !quiet && `${ownId}-num`) || undefined}
        className={cx(INPUT, width(className), /(^|\s)h-/.test(className ?? "") ? "" : "h-10", "num", className)}
      />
      {issue && !quiet && <p id={`${ownId}-num`} className="text-alerte text-xs font-medium">{issue}</p>}
    </>
  );
}
/** Width and placement classes go on the Select's wrapper; the rest (height, text size) on the control. */
const OUTER = /^([a-z0-9]+:)*(w-|max-w-|min-w-|flex-|basis-|col-|row-|self-|justify-self-|m[sexy]?-|order-)/;
/**
 * Native select with its own chevron: `appearance-none`, the chevron placed at the inline end
 * (`justify-self-end me-3`), so it keeps its padding from the border and mirrors in RTL.
 */
export function Select({ className, children, size = "md", ...rest }: Omit<ComponentProps<"select">, "size"> & { size?: "sm" | "md" }) {
  const aria = useFieldState(rest);
  const tokens = (className ?? "").split(/\s+/).filter(Boolean);
  const outer = tokens.filter((t) => OUTER.test(t)).join(" ");
  const inner = tokens.filter((t) => !OUTER.test(t)).join(" ");
  return (
    <span className={cx("relative inline-grid", width(outer), outer)}>
      <select
        {...rest}
        {...aria}
        className={cx(INPUT, "w-full cursor-pointer appearance-none [grid-area:1/1]", size === "sm" ? "h-8 pe-8 ps-2.5 text-[13px] pointer-coarse:h-10" : "h-10 pe-9", inner)}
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
    <label className={cx("inline-flex cursor-pointer items-center gap-2 text-sm select-none pointer-coarse:min-h-10", className)}>
      <input type="checkbox" {...rest} className="accent-accent size-4" />
      {label}
    </label>
  );
}

/** A bare checkbox in a table row: 16 px box, 40 px hit area. */
export function RowCheck({ label, ...rest }: Omit<ComponentProps<"input">, "type" | "className"> & { label: string }) {
  return (
    <label className="inline-grid size-10 shrink-0 cursor-pointer place-items-center align-middle">
      <input type="checkbox" {...rest} aria-label={label} className="accent-accent size-4" />
    </label>
  );
}

/** A date input with its label as an inline prefix (« Du », « Au »), as tall as the other controls (40 px). */
export function DateField({ label, className, required, ...rest }: Omit<ComponentProps<"input">, "type"> & { label: string }) {
  return (
    <label className={cx("border-trait-fort bg-nacre hover:border-encre-2 focus-within:border-accent flex h-10 min-w-0 items-center gap-2 rounded-xs border ps-3 pe-2 text-sm focus-within:shadow-[0_0_0_1px_var(--color-accent)]", className)}>
      <span className="text-encre-2 shrink-0 text-[13px] font-semibold">{label}{required && <RequiredMark />}</span>
      <input type="date" required={required} {...rest} className="num w-full min-w-0 bg-transparent outline-none sm:w-30" />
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
          "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors pointer-coarse:after:absolute pointer-coarse:after:-inset-x-1 pointer-coarse:after:-inset-y-2.5 pointer-coarse:after:content-[''] duration-160 ease-expo disabled:cursor-not-allowed disabled:opacity-50",
          checked ? "bg-accent border-accent hover:bg-accent-vif" : "bg-poudre border-trait-fort hover:border-encre-2",
        )}
      >
        <span
          aria-hidden
          className={cx(
            "bg-nacre size-[18px] rounded-full shadow-[0_1px_2px_color-mix(in_oklab,var(--color-prune)_30%,transparent)] transition-transform duration-160 ease-expo",
            checked ? "translate-x-[22px] rtl:-translate-x-[22px]" : "translate-x-[2px] rtl:-translate-x-[2px]",
          )}
        />
      </button>
    </div>
  );
}

/** Recommended lengths of a page title and meta description (SEO audit G16, D-099). */
export const SEO_TITLE_MAX = 60;
export const SEO_DESC_MAX = 155;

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

/**
 * A numeric table column (counts, order, quantities, stock, DA amounts, percentages): put it on the
 * column's `<th>` and on every `<td>`. End-aligned (`text-end`, so it flips in RTL), tabular figures
 * that line up from row to row, never wrapped. Amounts with a unit keep `<Num>` inside the cell,
 * which makes them one LTR run (AGENTS.md rule 5).
 */
export const NUM_COL = "text-end tabular-nums whitespace-nowrap";

// ─────────── Layout bits ───────────
export function PageHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-display opsz-40 text-[2rem] leading-tight">{title}</h1>
        {description && <p className="text-encre-2 mt-1.5 max-w-[75ch] text-sm">{description}</p>}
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
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold">{title}</h2>
            {description && <p className="text-encre-2 mt-0.5 max-w-[80ch] text-xs">{description}</p>}
          </div>
          {actions}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

/** Save bar of a long form: stays at the bottom of the window while the form is in view, beside the menu or its rail. */
export function SaveBar({ children }: { children: ReactNode }) {
  return (
    <div data-save-bar className="border-trait bg-nacre sticky bottom-0 z-20 -mx-4 mt-6 -mb-6 flex flex-wrap items-center justify-end gap-3 border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] short:static sm:-mx-8 sm:-mb-8 sm:px-8">
      {children}
    </div>
  );
}

// ─────────── Tab bar: the orders status bar and the product editor's sections share one look ───────────
/**
 * A row of tabs on a hairline: the active one is underlined in the accent. On a phone the row scrolls
 * sideways with snap points; in RTL it starts at the right (logical flex order).
 */
export const tabBarClass =
  // The hairline is an inset shadow, not a border: the tabs' underline paints over it without
  // hanging 1 px below the box, which made the bar scroll vertically and clipped the active line.
  "flex snap-x snap-proximity gap-1 overflow-x-auto overflow-y-hidden overscroll-x-contain shadow-[inset_0_-1px_0_var(--color-trait)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";
export const tabClass = (active: boolean) =>
  cx(
    "inline-flex h-11 shrink-0 snap-center items-center gap-1.5 border-b-2 px-3 text-sm whitespace-nowrap transition-colors duration-160 ease-expo focus-visible:outline-offset-[-4px]",
    active ? "border-accent text-encre font-semibold" : "text-encre-2 hover:text-encre hover:border-trait-fort border-transparent",
  );

/** Keeps the active tab in view inside a sideways-scrolling bar (on load and on every change). */
export function useActiveInView<T extends HTMLElement>(active: string) {
  const barRef = useRef<T>(null);
  useEffect(() => {
    const bar = barRef.current;
    const el = bar?.querySelector<HTMLElement>("[data-active=true]");
    if (!bar || !el || bar.scrollWidth <= bar.clientWidth) return;
    // Centre it (the snap points are centres too, so snapping does not pull it back out of view).
    const b = bar.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    bar.scrollBy({ left: r.left + r.width / 2 - (b.left + b.width / 2), behavior: "instant" });
  }, [active]);
  return barRef;
}

export type SectionTab<K extends string> = { id: K; label: string; errors?: number; done?: boolean; /** Quiet figure after the label. */ count?: number; /** Unsaved input in this tab: a dot, named for screen readers. */ dirty?: boolean };

/**
 * Tabs that switch between parts of one page (WAI-ARIA tablist): one tab stop, arrows move and
 * select (mirrored in RTL), Home and End go to the ends. Panels use `sectionPanelProps`.
 */
export function SectionTabs<K extends string>({ idBase, label, tabs, active, onSelect }: { idBase: string; label: string; tabs: SectionTab<K>[]; active: K; onSelect: (id: K) => void }) {
  const { t } = useAdminI18n();
  const barRef = useActiveInView<HTMLDivElement>(active);
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = tabs.findIndex((x) => x.id === active);
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    const next = rtl ? "ArrowLeft" : "ArrowRight";
    const prev = rtl ? "ArrowRight" : "ArrowLeft";
    const j = e.key === next ? (i + 1) % tabs.length : e.key === prev ? (i - 1 + tabs.length) % tabs.length : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : -1;
    const to = tabs[j];
    if (!to) return;
    e.preventDefault();
    onSelect(to.id);
    document.getElementById(`${idBase}-tab-${to.id}`)?.focus();
  };
  return (
    <div ref={barRef} role="tablist" aria-label={label} className={tabBarClass} onKeyDown={onKeyDown}>
      {tabs.map((x) => {
        const on = x.id === active;
        return (
          <button
            key={x.id}
            id={`${idBase}-tab-${x.id}`}
            type="button"
            role="tab"
            aria-selected={on}
            aria-controls={`${idBase}-panel-${x.id}`}
            tabIndex={on ? 0 : -1}
            data-active={on}
            onClick={() => onSelect(x.id)}
            className={tabClass(on)}
          >
            {x.label}
            {x.count !== undefined && <Num className="text-encre-2 text-xs font-semibold">{x.count}</Num>}
            {x.dirty && (
              <span className="bg-avis size-2 rounded-full" title={t("common.unsaved")}>
                <span className="sr-only">{t("common.unsaved")}</span>
              </span>
            )}
            {x.errors ? (
              <span className="bg-alerte text-nacre num inline-grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 text-[11px] leading-none font-bold">
                {x.errors}
                <span className="sr-only">{t("common.errorsIn", { count: x.errors })}</span>
              </span>
            ) : x.done ? (
              <svg viewBox="0 0 16 16" className="text-succes size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label={t("common.filled")}>
                <path d="m3.5 8.5 3 3 6-7" />
              </svg>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
export const sectionPanelProps = (idBase: string, id: string, active: string) => ({
  id: `${idBase}-panel-${id}`,
  role: "tabpanel" as const,
  "aria-labelledby": `${idBase}-tab-${id}`,
  hidden: id !== active,
});

// Status tones (D-052): each one its own hue, none of them the rose accent, so "error" never reads as "brand".
export const TONE_CLASS = {
  neutral: "bg-papier text-encre-2 border-trait",
  success: "bg-succes-fond text-succes border-succes/25",
  warning: "bg-avis-fond text-avis border-avis/25",
  danger: "bg-alerte-fond text-alerte border-alerte/25",
  info: "bg-info-fond text-info border-info/25",
} as const;
export function Badge({ tone = "neutral", children }: { tone?: keyof typeof TONE_CLASS; children: ReactNode }) {
  return <span className={cx("inline-flex items-center rounded-xs border px-1.5 py-0.5 text-micro leading-tight font-semibold whitespace-nowrap", TONE_CLASS[tone])}>{children}</span>;
}

/** The box around a list or a table. While the same list loads with other filters it dims and says it is busy. */
export function ListPanel({ loading = false, className, children }: { loading?: boolean; className?: string; children: ReactNode }) {
  return (
    <div aria-busy={loading || undefined} className={cx("border-trait bg-nacre scroll-cue-x relative overflow-x-auto rounded-xs border transition-opacity", loading && "opacity-60", className)}>
      {children}
    </div>
  );
}

/** What a list loaded inside a sheet shows instead of its rows: loading, an error with « Réessayer », or nothing found. */
export function LoadState({ loading, error, empty, onRetry }: { loading: boolean; error: string | null; empty?: string; onRetry: () => void }) {
  const { t } = useAdminI18n();
  if (loading) return <p role="status" className="text-encre-2 text-sm">{t("common.loading")}</p>;
  if (error) {
    return (
      <ErrorNote>
        <p>{error}</p>
        <Button className="mt-3 h-11" onClick={onRetry}>{t("common.retry")}</Button>
      </ErrorNote>
    );
  }
  return empty ? <p className="text-encre-2 text-sm">{empty}</p> : null;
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

// ─────────── Lists: URL params, search, pager ───────────
/** List filters live in the URL. Changing anything but `page` goes back to page 1. */
export function useListParams() {
  const [params, setParams] = useSearchParams();
  const latest = useLatestParams();
  const { pathname } = useLocation();
  const navigation = useNavigation();
  const setParam = useCallback(
    (k: string, v: string, replace = false) => {
      const next = new URLSearchParams(latest);
      if (v) next.set(k, v);
      else next.delete(k);
      if (k !== "page") next.delete("page");
      setParams(next, { preventScrollReset: true, replace });
    },
    [latest, setParams],
  );
  /** This same list is loading with other params: dim it. */
  const loading = navigation.state === "loading" && navigation.location.pathname === pathname;
  return { params, setParams, setParam, loading };
}

/** The `q` field of a list page: filters while typing, at once on Enter, without adding history entries. */
export function ListSearchInput({ placeholder, label = placeholder, search }: { placeholder: string; label?: string; search: ReturnType<typeof useListSearch> }) {
  const { input, onChange, q } = search;
  return <Input ref={input} name="q" type="search" defaultValue={q} onChange={onChange} maxLength={SEARCH_MAX} autoComplete="off" placeholder={placeholder} aria-label={label} />;
}
/** State for `ListSearchInput`; `onSubmit` goes on the form around it. */
export function useListSearch() {
  const { params, setParam } = useListParams();
  const leaving = useIsLeaving();
  const q = params.get("q") ?? "";
  const live = useLiveSearch({
    q,
    onSearch: (next, submitted) => {
      if (!leaving || submitted) setParam("q", next, true);
    },
  });
  return { ...live, q };
}

/** Search box for a list without other filters. */
export function ListSearch({ placeholder, className }: { placeholder: string; className?: string }) {
  const search = useListSearch();
  return (
    <Form role="search" className={cx("mb-3 max-w-sm", className)} onSubmit={search.onSubmit}>
      <ListSearchInput search={search} placeholder={placeholder} />
    </Form>
  );
}

/**
 * List filters. Phones: one « Filtres » button (with the number in use) opens them, so the list starts near the top.
 * From 640 px the wrapper is `display: contents`: the filters lay out in the form around them.
 */
export function Filters({ active, children }: { active: number; children: ReactNode }) {
  const { t } = useAdminI18n();
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button className="sm:hidden" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        {t("common.filters")}
        {active > 0 && <Num className="text-accent">{active}</Num>}
      </Button>
      <div id={id} className={cx("contents", !open && "max-sm:hidden")}>{children}</div>
    </>
  );
}

/** Tells screen readers how many rows the list now has, and for which search. */
export function ListStatus({ total }: { total: number }) {
  const { t } = useAdminI18n();
  const q = useListParams().params.get("q");
  return (
    <p role="status" aria-live="polite" className="sr-only">
      {q && `${q}${t("order.phone.colon")}`}
      {t("common.results", { count: total })}
    </p>
  );
}

/**
 * « Affichage de 21–40 sur 93 », then Précédent, the page numbers (… for skipped pages) and Suivant.
 * Phones get fewer numbers and icon-only Précédent / Suivant. Renders nothing for a single page.
 */
export function Pager({ page, pages, total, pageSize, onPage }: { page: number; pages: number; total: number; pageSize: number; onPage: (page: number) => void }) {
  const { t } = useAdminI18n();
  if (pages <= 1) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  // One LTR isolate, so « 1–20 » does not turn into « 20–1 » in Arabic.
  const range = `\u2066${from === to ? from : `${from}–${to}`}\u2069`;
  const step = "disabled:border-trait disabled:bg-papier";
  const numbers = (siblings: number, className: string) => (
    <ul className={cx("items-center gap-1", className)}>
      {pageItems(page, pages, siblings).map((p, i) => (
        <li key={p === "gap" ? `gap${i}` : p}>
          {p === "gap" ? (
            <span aria-hidden="true" className="text-encre-2 grid h-10 w-6 place-items-center">…</span>
          ) : (
            <Button
              variant={p === page ? "primary" : "secondary"}
              className="num min-w-10 px-2"
              aria-current={p === page ? "page" : undefined}
              aria-label={t("common.pageN", { page: p })}
              onClick={() => p !== page && onPage(p)}
            >
              {p}
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
  return (
    <nav aria-label={t("common.pagination")} className="mt-4 flex flex-col gap-3 text-sm sm:flex-row sm:items-center sm:justify-between">
      <p className="num text-encre-2">{t("common.showing", { range, total })}</p>
      <div className="flex items-center gap-1">
        <Button className={cx("px-2.5 sm:px-3.5", step)} disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label={t("common.previous")}>
          <AdminIcon name="chevron-start" className="size-4 rtl:-scale-x-100" aria-hidden="true" />
          <span className="max-sm:sr-only">{t("common.previous")}</span>
        </Button>
        {numbers(1, "hidden sm:flex")}
        {numbers(0, "flex sm:hidden")}
        <Button className={cx("px-2.5 sm:px-3.5", step)} disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label={t("common.next")}>
          <span className="max-sm:sr-only">{t("common.next")}</span>
          <AdminIcon name="chevron-end" className="size-4 rtl:-scale-x-100" aria-hidden="true" />
        </Button>
      </div>
    </nav>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="border-alerte/30 bg-alerte-fond text-alerte rounded-xs border px-4 py-3 text-sm">
      {children}
    </div>
  );
}

// ─────────── Modal layers: side sheet and confirm dialog (native <dialog>, see use-modal-layer) ───────────
const SheetCtx = createContext<() => void>(() => undefined);
/** Inside a sheet: closes it the same way as « Fermer » (asks first when the form has changes). */
export const useSheetClose = () => useContext(SheetCtx);

type SheetProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  /** The form has unsaved input: closing asks « Abandonner les modifications ? » first. */
  dirty?: boolean;
  /** A save is running: the sheet stays open. */
  busy?: boolean;
};

export function Sheet(props: SheetProps) {
  return props.open ? <SheetPanel {...props} /> : null;
}

function SheetPanel({ onClose, title, children, footer, dirty, busy }: SheetProps) {
  const { t } = useAdminI18n();
  const confirm = useConfirm();
  const ref = useRef<HTMLDialogElement>(null);
  const asking = useRef(false);
  const requestClose = useCallback(async () => {
    if (busy || asking.current) return;
    if (dirty) {
      asking.current = true;
      const ok = await confirm(DISCARD(t));
      asking.current = false;
      if (!ok) return;
    }
    onClose();
  }, [busy, dirty, confirm, onClose, t]);
  useModalLayer(ref, () => void requestClose());
  const titleId = useId();
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className="admin bg-nacre text-encre fixed inset-y-0 inset-e-0 inset-s-auto m-0 h-dvh max-h-none w-[min(560px,100vw)] max-w-none p-0 max-sm:px-[max(env(safe-area-inset-left),env(safe-area-inset-right))] shadow-[0_0_40px_color-mix(in_oklab,var(--color-prune)_16%,transparent)] backdrop:bg-prune/40"
    >
      <SheetCtx.Provider value={() => void requestClose()}>
        <div className="flex h-full flex-col">
          <header className="border-trait flex items-center justify-between gap-4 border-b px-6 py-4">
            <h2 id={titleId} className="text-lg font-bold">{title}</h2>
            <Button variant="ghost" className="h-11" disabled={busy} onClick={() => void requestClose()}>
              {t("common.close")}
            </Button>
          </header>
          <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
          {footer && <footer className="border-trait flex flex-wrap justify-end gap-2 border-t px-6 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</footer>}
        </div>
      </SheetCtx.Provider>
    </dialog>
  );
}

/** A footer « Annuler » for a sheet: same path as « Fermer », so unsaved input is never dropped silently. */
export function SheetCancel({ children, variant }: { children?: ReactNode; variant?: Variant }) {
  const { t } = useAdminI18n();
  const close = useSheetClose();
  return (
    <Button variant={variant} onClick={close}>
      {children ?? t("common.cancel")}
    </Button>
  );
}

export type ConfirmOptions = {
  title: string;
  body?: ReactNode;
  /** Label of the confirming button (default « Confirmer »). */
  confirmLabel?: string;
  /** Label of the button that keeps things as they are (default « Annuler »). */
  cancelLabel?: string;
  /** Destructive action: the confirming button uses the danger style. */
  danger?: boolean;
};
type Ask = (o: ConfirmOptions) => Promise<boolean>;
const ConfirmCtx = createContext<Ask>(async (o) => window.confirm(o.title));
/** `await confirm({ title })`: true when confirmed; Escape, an outside click and « Annuler » give false. */
export const useConfirm = () => useContext(ConfirmCtx);

const DISCARD = (t: ReturnType<typeof useAdminI18n>["t"]): ConfirmOptions => ({
  title: t("common.discard.title"),
  body: t("common.discard.body"),
  confirmLabel: t("common.discard.confirm"),
  cancelLabel: t("common.discard.keep"),
  danger: true,
});
/** The question asked before unsaved input is dropped (sheets, leaving a page). */
export function useConfirmDiscard() {
  const { t } = useAdminI18n();
  const confirm = useConfirm();
  return useCallback((body?: string) => confirm({ ...DISCARD(t), ...(body ? { body } : {}) }), [confirm, t]);
}

/** Leaving a page with unsaved input (`useBlocker`) asks the same question, in the same dialog. */
export function useLeaveGuard(blocker: Blocker, body?: string) {
  const ask = useConfirmDiscard();
  const asking = useRef(false);
  useEffect(() => {
    if (blocker.state !== "blocked" || asking.current) return;
    asking.current = true;
    void ask(body).then((ok) => {
      asking.current = false;
      if (ok) blocker.proceed();
      else blocker.reset();
    });
  }, [blocker, ask, body]);
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [req, setReq] = useState<{ o: ConfirmOptions; resolve: (ok: boolean) => void; id: number } | null>(null);
  const ask = useCallback<Ask>((o) => new Promise((resolve) => setReq((prev) => {
    prev?.resolve(false);
    return { o, resolve, id: Date.now() };
  })), []);
  const finish = (ok: boolean) => {
    if (!req) return;
    req.resolve(ok);
    setReq(null);
  };
  return (
    <ConfirmCtx.Provider value={ask}>
      {children}
      {req && <ConfirmDialog key={req.id} {...req.o} onDone={finish} />}
    </ConfirmCtx.Provider>
  );
}

function ConfirmDialog({ title, body, confirmLabel, cancelLabel, danger, onDone }: ConfirmOptions & { onDone: (ok: boolean) => void }) {
  const { t } = useAdminI18n();
  const ref = useRef<HTMLDialogElement>(null);
  useModalLayer(ref, () => onDone(false));
  const id = useId();
  return (
    <dialog
      ref={ref}
      role="alertdialog"
      aria-labelledby={`${id}-t`}
      aria-describedby={body ? `${id}-b` : undefined}
      className="admin bg-nacre text-encre border-trait m-auto w-[min(440px,calc(100vw-2rem))] max-w-none rounded-xs border p-0 shadow-[0_16px_48px_color-mix(in_oklab,var(--color-prune)_22%,transparent)] backdrop:bg-prune/40"
    >
      <div className="grid gap-2 px-6 pt-5 pb-4">
        <h2 id={`${id}-t`} className="text-[17px] leading-snug font-bold text-pretty">{title}</h2>
        {body && <p id={`${id}-b`} className="text-encre-2 text-sm text-pretty">{body}</p>}
      </div>
      {/* « Annuler » first, so the browser focuses the safe choice when the dialog opens. */}
      <div className="border-trait flex flex-wrap justify-end gap-2 border-t px-6 py-4">
        <Button onClick={() => onDone(false)}>{cancelLabel ?? t("common.cancel")}</Button>
        <Button variant={danger ? "danger" : "primary"} onClick={() => onDone(true)}>{confirmLabel ?? t("common.confirm")}</Button>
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
      <div aria-live="polite" className="fixed inset-e-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 grid gap-2">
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
