import type { SVGProps } from "react";

/**
 * Admin icon set, authored in the storefront's format (24px grid, 1.5 stroke, round caps and joins)
 * but kept separate: admin code never reaches storefront bundles, and the reverse (D-019).
 * Directional glyphs (chevrons, logout) are mirrored by the caller with `rtl:-scale-x-100`.
 */
const HANDSET = "M5.5 4.5h2.6l1.3 3.4-1.7 1.1a9.5 9.5 0 0 0 4.8 4.8l1.1-1.7 3.4 1.3V16a1.8 1.8 0 0 1-2 1.8A14 14 0 0 1 3.7 6.5a1.8 1.8 0 0 1 1.8-2z";
const P = {
  dashboard: "M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z",
  orders: "M8.5 5H6v15.5h12V5h-2.5M9 3.5h6v3H9zM9 11h6M9 14.5h6M9 18h3.5",
  register: "M3.5 8V5.5H6M18 5.5h2.5V8M3.5 16v2.5H6M18 18.5h2.5V16M7.5 8.5v7M10 8.5v7M12 8.5v7M14.5 8.5v7M16.5 8.5v7",
  bottle: "M10 3.5h4v3h-4zM11 6.5v2M13 6.5v2M6.5 11A2.5 2.5 0 0 1 9 8.5h6a2.5 2.5 0 0 1 2.5 2.5v7.5a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2zM9.5 14.5h5",
  tree: "M4 4h6v4H4zM7 8v10h7M7 12h7M14 10h6v4h-6zM14 16h6v4h-6z",
  seal: "M12 14.5a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM9 13.8 8 20.5l4-2 4 2-1-6.7",
  sliders: "M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1M15 5v4M9 10v4M17 15v4",
  leaf: "M5 19C5 10 10 5 19 5c0 9-5 14-14 14zM5 19l7.5-7.5",
  boxes: "M4 12.5h7v7H4zM13 12.5h7v7h-7zM8.5 4.5h7v8h-7zM6.5 12.5v2M15.5 12.5v2M11 4.5v2",
  truck: "M2.5 6.5h11v9h-11zM13.5 9.5h4l3 3v3h-7zM6.5 18.8a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6zM17 18.8a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z",
  // A framed landscape with a « + » at the corner: add a picture. Not directional, never mirrored.
  "image-plus": "M20.5 12.5v6.5a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5V5A1.5 1.5 0 0 1 5 3.5h7.5M3.5 16.5l4.5-4.5 4 4 2.5-2.5 6 6M9 9.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM18 2.5v6M15 5.5h6",
  document: "M6 3.5h8l4 4v13H6zM14 3.5v4h4M9 12h6M9 15.5h6",
  download: "M12 4v11M7.5 10.5 12 15l4.5-4.5M4.5 15.5v4h15v-4",
  "check-circle": "M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM8.3 12.3l2.5 2.5 4.9-5.1",
  alert: "M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 7.8v5.2M12 15.7v.5",
  shop: "M4 10v10h16V10M3 10l2-5h14l2 5zM10 20v-5h4v5",
  "phone-off": `${HANDSET}M17 10.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM14.5 4.5l5 5`,
  users: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20a6 6 0 0 1 12 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.5a6 6 0 0 1 3 5.5",
  clock: "M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 7.5V12l3 2",
  "chevrons-start": "M11 7l-5 5 5 5M18 7l-5 5 5 5",
  "chevrons-end": "M6 7l5 5-5 5M13 7l5 5-5 5",
  "chevron-start": "M14.5 6l-6 6 6 6",
  "chevron-end": "M9.5 6l6 6-6 6",
  // Opens a menu below: vertical, so never mirrored.
  "chevron-down": "M6 9.5l6 6 6-6",
  phone: "M5 3.5h3.8l1.8 4.6-2.3 1.5a12.5 12.5 0 0 0 6.1 6.1l1.5-2.3 4.6 1.8V19a1.5 1.5 0 0 1-1.5 1.5A15.5 15.5 0 0 1 3.5 5 1.5 1.5 0 0 1 5 3.5z",
  check: "M5 12.5l4.5 4.5L19 7.5",
  close: "M6.5 6.5l11 11M17.5 6.5l-11 11",
  // Directional: mirrored by the caller, like the chevrons.
  return: "M9 5 4.5 9.5 9 14M4.5 9.5H15a4.5 4.5 0 0 1 0 9h-4",
  copy: "M8.5 8.5h11v11h-11zM15.5 8.5v-4h-11v11h4",
  pencil: "M4.5 19.5l1-4.5L16 4.5l3.5 3.5L9 18.5zM13.5 7l3.5 3.5",
  note: "M4 5h16v11.5h-8.5L7.5 20v-3.5H4zM8 9h8M8 12.5h5",
  logout: "M10 4H5.5v16H10M14 8l4 4-4 4M18 12H9.5",
  // A script glyph beside a Latin A: the usual « translate » sign, not tied to either language.
  translate: "M3.5 5.5h9M8 3.5v2M10.5 5.5c-.8 3.2-3 5.8-6 7.5M5.5 8.5c1.2 2 3 3.6 5.5 4.6M12.5 20.5l4-9.5 4 9.5M14 17h5",
} as const;
export type AdminIconName = keyof typeof P;

export function AdminIcon({ name, className = "size-5", ...rest }: { name: AdminIconName } & SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className} {...rest}>
      <path d={P[name]} />
    </svg>
  );
}
