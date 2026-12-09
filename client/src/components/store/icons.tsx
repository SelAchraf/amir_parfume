import type { SVGProps } from "react";

/** One authored icon set: 24px grid, 1.5 stroke, round caps (DESIGN.md). */
const P: Record<string, string> = {
  search: "M11 17.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM16 16l4.5 4.5",
  heart: "M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z",
  bag: "M5 8h14l-1 12H6zM9 8V6.5a3 3 0 0 1 6 0V8",
  menu: "M4 8h16M4 16h16",
  close: "M6 6l12 12M18 6 6 18",
  cash: "M3 6.5h18v11H3zM12 14.6a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2zM6 9.5v5M18 9.5v5",
  truck: "M2.5 6.5h11v9h-11zM13.5 9.5h4l3 3v3h-7zM6.5 18.8a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6zM17 18.8a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z",
  store: "M4 10v10h16V10M3 10l2-5h14l2 5zM10 20v-5h4v5",
  // Brand marks in the set's stroke (paths: Tabler Icons, MIT).
  facebook: "M7 10v4h3v7h4v-7h3l1-4h-4V8a1 1 0 0 1 1-1h3V3h-3a5 5 0 0 0-5 5v2z",
  instagram: "M8 4h8a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16.5 7.5v.01",
  tiktok: "M21 7.917v4.034A9.948 9.948 0 0 1 16 10v4.5a6.5 6.5 0 1 1-8-6.326V12.5a2.5 2.5 0 1 0 4 2V3h4.083A6.005 6.005 0 0 0 21 7.917z",
  whatsapp: "M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9zM9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1",
  arrow: "M5 12h14M13 6l6 6-6 6",
  pin: "M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11zM12 12.3a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6z",
  minus: "M6 12h12",
  plus: "M12 6v12M6 12h12",
  trash: "M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 12.5h9.4L17.5 7M10.2 10.5v5.5M13.8 10.5v5.5",
  filter: "M4 7h10M18 7h2M4 17h4M12 17h8M14 5v4M8 15v4",
  check: "M5 12.5 10 17 19 7",
  copy: "M9 9h10.5v10.5H9zM15 9V4.5H4.5V15H9",
  download: "M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14",
  pause: "M9 6v12M15 6v12",
  play: "M8 5.5v13l10.5-6.5z",
  chevron: "M6 9.5l6 6 6-6",
  // A script glyph beside a Latin A, as in the admin sidebar.
  translate: "M3.5 5.5h9M8 3.5v2M10.5 5.5c-.8 3.2-3 5.8-6 7.5M5.5 8.5c1.2 2 3 3.6 5.5 4.6M12.5 20.5l4-9.5 4 9.5M14 17h5",
  mail: "M3.5 6h17v12h-17zM3.5 6.5l8.5 6.5 8.5-6.5",
  phone: "M6.5 3.5h3l1.5 4-2 1.3a11 11 0 0 0 6.2 6.2l1.3-2 4 1.5v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2z",
};
export type IconName = keyof typeof P;

export function Icon({ name, className = "size-5", ...rest }: { name: IconName } & SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className} {...rest}>
      <path d={P[name]} />
    </svg>
  );
}
