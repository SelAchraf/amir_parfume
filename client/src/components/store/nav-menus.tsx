import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { NavLink, useLocation } from "react-router";
import { useLocale } from "~/lib/use-locale";
import { Icon } from "./icons";

export type NavItem = { to: string; label: string };
export type NavGroup = { id: string; label: string; items: NavItem[] };
/** One entry of the bar, in order: a group that opens a list, or a plain link. */
export type NavEntry = NavGroup | NavItem;
export const isGroup = (e: NavEntry): e is NavGroup => "items" in e;

const CLOSE_DELAY = 140; // ms: the pointer may cut a corner on its way to the list

/**
 * Desktop navigation, in the given order: groups that open a list of links (hover with a mouse, click, Enter or arrow
 * down) and plain links. Plain disclosures, not role="menu": these are links. The lists stay in the HTML, hidden, for crawlers.
 */
export function NavMenus({ entries }: { entries: NavEntry[] }) {
  const { path } = useLocale();
  const { pathname } = useLocation();
  // `pinned`: opened by a click or the keyboard, so moving the mouse away does not close it.
  const [open, setOpen] = useState<{ id: string; pinned: boolean } | null>(null);
  const root = useRef<HTMLUListElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- a new page closes the list
  useEffect(() => setOpen(null), [pathname]);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(null);
    };
    // On the document: a list opened by hover has no focus inside it, and Escape must still close it (WCAG 1.4.13).
    const escape = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (root.current?.querySelector(`#nav-${open.id}`)?.contains(document.activeElement)) root.current.querySelector<HTMLElement>(`[aria-controls="nav-${open.id}"]`)?.focus();
      setOpen(null);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  const onKeyDown = (e: KeyboardEvent<HTMLLIElement>, id: string) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    const li = e.currentTarget;
    const inList = e.target instanceof HTMLAnchorElement;
    if (!inList && e.key !== "ArrowDown") return;
    e.preventDefault();
    setOpen({ id, pinned: true });
    // After the list is shown: hidden links cannot take focus.
    requestAnimationFrame(() => {
      const items = [...li.querySelectorAll<HTMLElement>("ul a")];
      const i = items.indexOf(document.activeElement as HTMLElement);
      const next = e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : e.key === "ArrowDown" ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
      items[next]?.focus();
    });
  };

  const top = "inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap transition-colors";
  const tone = (on: boolean) => `hover:text-accent ${on ? "text-prune" : "text-brume"}`;
  return (
    <ul ref={root} className="flex gap-7 text-base">
      {entries.map((g) => {
        if (!isGroup(g))
          return (
            <li key={g.to} className="flex h-16 items-center">
              <NavLink to={path(g.to)} prefetch="intent" className={({ isActive }) => `${top} ${tone(isActive)}`}>
                {g.label}
              </NavLink>
            </li>
          );
        const shown = open?.id === g.id;
        const here = g.items.some((x) => path(x.to) === pathname);
        return (
          <li
            key={g.id}
            className="relative flex h-16 items-center"
            onPointerEnter={(e) => {
              if (e.pointerType !== "mouse") return;
              clearTimeout(timer.current);
              if (!shown) setOpen({ id: g.id, pinned: false });
            }}
            onPointerLeave={(e) => {
              if (e.pointerType !== "mouse") return;
              clearTimeout(timer.current);
              timer.current = setTimeout(() => setOpen((o) => (o?.id === g.id && !o.pinned ? null : o)), CLOSE_DELAY);
            }}
            onBlur={(e) => {
              if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen((o) => (o?.id === g.id ? null : o));
            }}
            onKeyDown={(e) => onKeyDown(e, g.id)}
          >
            <button
              type="button"
              aria-expanded={shown}
              aria-controls={`nav-${g.id}`}
              // A click on a list the hover just opened keeps it open instead of closing it.
              onClick={() => setOpen(shown && open.pinned ? null : { id: g.id, pinned: true })}
              className={`${top} ${tone(here || shown)}`}
            >
              {g.label}
              <Icon name="chevron" className={`size-3.5 transition-[rotate] duration-160 ${shown ? "rotate-180" : ""}`} />
            </button>
            <ul id={`nav-${g.id}`} hidden={!shown} className="bg-nacre border-ligne absolute -inset-s-4 top-full z-10 min-w-56 border py-2 shadow-[0_18px_36px_-18px_color-mix(in_oklab,var(--color-prune)_35%,transparent)] motion-safe:animate-[rise_160ms_var(--ease-expo)]">
              {g.items.map((x) => (
                <li key={x.to}>
                  <NavLink to={path(x.to)} end prefetch="intent" onClick={() => setOpen(null)} className={({ isActive }) => `hover:bg-poudre flex min-h-11 items-center px-4 whitespace-nowrap no-underline transition-colors focus-visible:-outline-offset-2 ${isActive ? "text-accent font-semibold" : "text-prune"}`}>
                    {x.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}

/** One collapsible group of the phone menu. */
export function MobileNavGroup({ group, defaultOpen = false }: { group: NavGroup; defaultOpen?: boolean }) {
  const { path } = useLocale();
  const [open, setOpen] = useState(defaultOpen);
  return (
    <li className="border-ligne border-b">
      <button type="button" aria-expanded={open} aria-controls={`menu-${group.id}`} onClick={() => setOpen(!open)} className="opsz-24 font-display flex w-full items-center justify-between py-3.5 text-start text-xl focus-visible:-outline-offset-2">
        {group.label}
        <Icon name="chevron" className={`text-brume size-5 transition-[rotate] duration-160 ${open ? "rotate-180" : ""}`} />
      </button>
      <ul id={`menu-${group.id}`} hidden={!open} className="pb-3">
        {group.items.map((x) => (
          <li key={x.to}>
            <NavLink to={path(x.to)} end className={({ isActive }) => `flex min-h-11 items-center ps-4 no-underline ${isActive ? "text-accent font-semibold" : "text-brume"}`}>
              {x.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </li>
  );
}
