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
  chat: "M4.5 19.5l1.2-3.6A7.5 7.5 0 1 1 8.4 18.6zM9 9.5c.3 2.4 2.6 4.6 5 5l1-1.2",
  arrow: "M5 12h14M13 6l6 6-6 6",
  pin: "M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11zM12 12.3a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6z",
  minus: "M6 12h12",
  plus: "M12 6v12M6 12h12",
  filter: "M4 7h10M18 7h2M4 17h4M12 17h8M14 5v4M8 15v4",
  check: "M5 12.5 10 17 19 7",
  pause: "M9 6v12M15 6v12",
  play: "M8 5.5v13l10.5-6.5z",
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
