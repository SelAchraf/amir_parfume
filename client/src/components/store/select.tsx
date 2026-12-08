import type { ComponentProps } from "react";
import { Icon } from "./icons";

/**
 * Native select with our own chevron at the inline end, clear of the border and mirrored in RTL (same pattern as
 * the admin one). `className` sizes the box: height, width, text size.
 */
export function Select({ className = "", children, ...rest }: ComponentProps<"select">) {
  return (
    <span className={`inline-grid has-disabled:opacity-50 ${className}`}>
      <select {...rest} className="field aria-invalid:border-danger size-full min-w-0 cursor-pointer appearance-none truncate ps-3 pe-9 outline-none [grid-area:1/1] disabled:cursor-not-allowed">
        {children}
      </select>
      <Icon name="chevron" className="text-brume pointer-events-none me-3 size-4 self-center justify-self-end [grid-area:1/1]" />
    </span>
  );
}
