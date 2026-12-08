import type { ReactNode } from "react";
import { useAdminI18n } from "./i18n";
import { Sheet } from "./ui";

/** Every keyboard shortcut of the admin; the till's only for those who use it. */
export function ShortcutsSheet({ pos, onClose }: { pos: boolean; onClose: () => void }) {
  const { t } = useAdminI18n();
  const enter = t("pos.done.enterKey");
  const groups: { title: string; hint?: string; rows: [keys: string[], label: string][] }[] = [
    {
      title: t("shortcuts.pages"),
      hint: pos ? t("shortcuts.notPos") : undefined,
      rows: [
        [["/"], t("shortcuts.search")],
        [["?"], t("shortcuts.open")],
        [["Ctrl + B"], t("shortcuts.sidebar")],
        [[t("shortcuts.escape")], t("shortcuts.close")],
      ],
    },
  ];
  if (pos) {
    groups.push({
      title: t("pos.title"),
      rows: [
        [["F2"], t("shortcuts.scan")],
        [["↑", "↓"], t("shortcuts.results")],
        [["F9", `Ctrl + ${enter}`], t("shortcuts.checkout")],
        [[enter], t("shortcuts.next")],
        [["P"], t("shortcuts.print")],
      ],
    });
  }
  return (
    <Sheet open onClose={onClose} title={t("shortcuts.title")}>
      <div className="grid gap-7">
        {groups.map((g) => (
          <section key={g.title}>
            <h3 className="text-[15px] font-bold">{g.title}</h3>
            {g.hint && <p className="text-encre-2 mt-0.5 text-xs">{g.hint}</p>}
            <dl className="divide-trait mt-2 divide-y text-sm">
              {g.rows.map(([keys, label]) => (
                <div key={label} className="flex min-h-11 items-center justify-between gap-4 py-2">
                  <dt>{label}</dt>
                  <dd className="flex shrink-0 gap-1.5">{keys.map((k): ReactNode => <kbd key={k} className="kbd" dir="ltr">{k}</kbd>)}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Sheet>
  );
}
