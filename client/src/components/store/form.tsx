import type { ReactNode } from "react";
import { RequiredMark } from "~/components/ui/required-mark";

/** Text input look shared by the storefront forms (checkout, tracking). */
export const fieldClass = "field aria-invalid:border-danger h-12 w-full px-3 outline-none";

export type FieldControl = {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
  "aria-required"?: true;
};

/**
 * Label, control, then either the error or the hint under it (DESIGN.md, form rules). The error replaces the hint
 * rather than stacking, so the field does not grow twice; the control gets the ids it must point at.
 */
export function Field({ id, label, required, hint, error, className = "", children }: {
  id: string;
  label: ReactNode;
  required?: boolean;
  hint?: ReactNode;
  error?: string;
  className?: string;
  children: (control: FieldControl) => ReactNode;
}) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className={`grid content-start gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-small font-semibold">{label}{required && <RequiredMark />}</label>
      {children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined, "aria-required": required || undefined })}
      {error ? <p id={`${id}-error`} className="text-danger text-small">{error}</p>
        : hint ? <p id={`${id}-hint`} className="text-brume text-small">{hint}</p> : null}
    </div>
  );
}

/** A message about the whole form, read out when it appears. Put it next to the button that was pressed. */
export function FormAlert({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p role="alert" className={`border-danger text-danger border px-4 py-3 text-sm ${className}`}>{children}</p>;
}

/** `body.items.0.qty` → `qty`: the field a server error is about. */
export const fieldOf = (path: string) => path.split(".").filter((p) => !/^\d+$/.test(p)).at(-1) ?? "";
