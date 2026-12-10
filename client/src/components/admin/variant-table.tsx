import type { ReactNode } from "react";
import { Trans } from "react-i18next";
import type { VariantInput } from "~/types/admin";
import { discountPercent } from "~/lib/format";
import { Badge, Button, Num, cx } from "./ui";
import { useAdminI18n } from "./i18n";
import { ROW, TABLE, TD_NUM, TH, TH_NUM } from "./catalog-table";
import { stockState } from "./variant-draft";

/** One size of the product as the overview shows it; the page works out the labels (D-082 décant source included). */
export type VariantRow = {
  v: VariantInput;
  index: number;
  /** « Eau de parfum » or null (bakhoor…). */
  concentration: string | null;
  /** Plain text for the row actions' names: « Eau de parfum · 100 ml ». */
  label: string;
  /** D-082: the bottle a décant is poured from, and its open ml when that bottle is saved. */
  decant: { bottle: string; openMl: number | null } | null;
  /** D-085: how many décants are poured from this bottle (0 for a décant). */
  feeds: number;
  /** Errors of the last save that still apply to this line. */
  errors: string[];
};

/** Small row buttons reach 44 px on touch screens through an invisible hit area (as on the stock page). */
const TOUCH = "relative pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-1.5 pointer-coarse:after:content-['']";

/**
 * « Contenances et prix »: one row per size, to scan and compare (a table from 640 px, a list of
 * rows under it). Rows are read, not clicked: « Modifier » opens the size sheet, as in the
 * catalogue tables. « Supprimer » only when the product keeps another size.
 *
 * D-085: whole bottles first, then décants, each by size. With décants, each kind is a titled
 * group (`<tbody>` with a row header in the table, a headed list under 640 px). A product with
 * whole sizes only (bakhoor, most perfumes) shows one plain list, as before.
 */
export function VariantTable({ rows, order, readOnly, onEdit, onRemove }: { rows: VariantRow[]; order: { bottles: number[]; decants: number[] }; readOnly: boolean; onEdit: (index: number) => void; onRemove: (index: number) => void }) {
  const { t } = useAdminI18n();
  const pick = (ids: number[]) => ids.flatMap((i) => rows[i] ?? []);
  const groups = order.decants.length > 0
    ? [{ key: "bottles", title: t("productEdit.groupBottles"), rows: pick(order.bottles) }, { key: "decants", title: t("productEdit.groupDecants"), rows: pick(order.decants) }].filter((g) => g.rows.length > 0)
    : [{ key: "all", title: null, rows: pick(order.bottles) }];
  const removable = !readOnly && rows.length > 1;
  const actions = (r: VariantRow, touch: "table" | "list") => {
    const cls = touch === "list" ? "h-11 px-4" : TOUCH;
    return (
      <>
        <Button size="sm" variant={touch === "list" ? "secondary" : "ghost"} className={cls} data-edit-size={r.index} onClick={() => onEdit(r.index)} aria-label={`${t(readOnly ? "common.view" : "common.edit")} ${r.label}`}>
          {t(readOnly ? "common.view" : "common.edit")}
        </Button>
        {removable && (
          <Button size="sm" variant="ghost" className={cx(cls, "hover:text-alerte")} onClick={() => onRemove(r.index)} aria-label={`${t("common.delete")} ${r.label}`}>
            {t("common.delete")}
          </Button>
        )}
      </>
    );
  };

  return (
    <>
      {/* From 640 px: a real table, flush with the panel's edges (no card in a card). */}
      <div className="-mx-5 -my-5 hidden overflow-x-auto sm:block">
        <table className={cx(TABLE, "min-w-140")}>
          <caption className="sr-only">{t("productEdit.variants")}</caption>
          <thead className="border-trait text-encre-2 border-b text-xs">
            <tr>
              <th scope="col" className={cx(TH, "ps-5")}>{t("productEdit.sizeCol")}</th>
              <th scope="col" className={TH_NUM}>{t("productEdit.priceCol")}</th>
              <th scope="col" className={TH_NUM}>{t("productEdit.stock")}</th>
              <th scope="col" className={TH}>{t("common.state")}</th>
              <th scope="col" className={cx(TH, "pe-5")}><span className="sr-only">{t("common.actions")}</span></th>
            </tr>
          </thead>
          {groups.map((g) => (
          <tbody key={g.key} className="divide-trait border-trait divide-y [&+&]:border-t">
            {g.title && (
              <tr className="bg-papier">
                <th scope="colgroup" colSpan={5} className="py-2 ps-5 pe-5 text-start text-sm font-semibold">
                  {g.title}
                </th>
              </tr>
            )}
            {g.rows.map((r) => (
              <tr key={r.v.id ?? `new-${r.index}`} className={cx(ROW, r.errors.length > 0 && "bg-alerte-fond/60 hover:bg-alerte-fond", !r.v.isActive && "text-encre-2")}>
                <th scope="row" className="py-3 ps-5 pe-3 text-start align-top font-normal">
                  <SizeName r={r} />
                </th>
                <td className={cx(TD_NUM, "px-3 py-3 align-top")}><Price v={r.v} /></td>
                <td className={cx(TD_NUM, "px-3 py-3 align-top")}><Stock r={r} /></td>
                <td className="px-3 py-3 align-top"><State r={r} /></td>
                <td className="py-2 ps-3 pe-5 text-end align-top whitespace-nowrap">{actions(r, "table")}</td>
              </tr>
            ))}
          </tbody>
          ))}
        </table>
      </div>

      {/* Under 640 px: one row per size, stacked, no sideways scroll. */}
      <div className="divide-trait -mx-5 -my-5 divide-y sm:hidden">
      {groups.map((g) => (
      <section key={g.key} aria-label={g.title ?? t("productEdit.variants")}>
      {g.title && (
        <h3 className="bg-papier px-5 py-2 text-sm font-semibold">
          {g.title}
        </h3>
      )}
      <ul className="divide-trait border-trait divide-y [h3+&]:border-t">
        {g.rows.map((r) => (
          <li key={r.v.id ?? `new-${r.index}`} className={cx("grid gap-3 px-5 py-4", r.errors.length > 0 && "bg-alerte-fond/60", !r.v.isActive && "text-encre-2")}>
            <div className="flex items-start justify-between gap-3">
              <SizeName r={r} />
              <State r={r} />
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <Cell label={t("productEdit.priceCol")}><Price v={r.v} /></Cell>
              <Cell label={t("productEdit.stock")}><Stock r={r} /></Cell>
            </dl>
            <div className="flex flex-wrap gap-2">{actions(r, "list")}</div>
          </li>
        ))}
      </ul>
      </section>
      ))}
      </div>
    </>
  );
}

function Cell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid content-start gap-0.5">
      <dt className="text-encre-2 text-xs">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function SizeName({ r }: { r: VariantRow }) {
  const { t, fmt } = useAdminI18n();
  return (
    <div className="grid min-w-0 gap-0.5">
      <span className="font-semibold sm:whitespace-nowrap">
        {r.concentration && <>{r.concentration}<span className="text-encre-2 px-1.5" aria-hidden>·</span></>}
        <Num>{fmt.size(r.v.size, r.v.sizeUnit)}</Num>
      </span>
      {/* Each part stays whole and wraps as a unit, so a long SKU never pushes the row wider than a phone. */}
      <span className="text-encre-2 flex flex-wrap gap-x-1.5 text-xs">
        {r.v.sku ? <Num className="whitespace-nowrap">{r.v.sku}</Num> : <span>{t("productEdit.notSavedYet")}</span>}
        <span aria-hidden>·</span>
        <span className="whitespace-nowrap">{t("productEdit.barcodeCount", { count: r.v.barcodes.length })}</span>
      </span>
      {r.decant && <span className="text-encre-2 text-xs">{t("productEdit.pouredFrom", { bottle: r.decant.bottle })}</span>}
      {r.feeds > 0 && <span className="text-encre-2 text-xs">{t("productEdit.feeds", { count: r.feeds })}</span>}
      {r.errors.map((e) => <span key={e} className="text-alerte text-xs font-medium">{e}</span>)}
    </div>
  );
}

function Price({ v }: { v: VariantInput }) {
  const { t, fmt } = useAdminI18n();
  if (!(v.priceDa > 0)) return <span className="text-alerte font-sans text-xs font-semibold">{t("productEdit.noPrice")}</span>;
  const pct = discountPercent(v.priceDa, v.compareAtDa);
  return (
    <span className="inline-grid justify-items-end gap-1 max-sm:justify-items-start">
      <Num className="font-semibold">{fmt.money(v.priceDa)}</Num>
      {pct && v.compareAtDa != null && (
        <span className="flex items-center gap-1.5">
          <s className="text-encre-2 text-xs"><Num>{fmt.money(v.compareAtDa)}</Num></s>
          <Badge><Num>{`−${pct} %`}</Num></Badge>
        </span>
      )}
    </span>
  );
}

function Stock({ r }: { r: VariantRow }) {
  const { t, fmt } = useAdminI18n();
  if (r.decant) {
    return r.decant.openMl === null ? (
      <span className="text-encre-2">{t("common.nothing")}</span>
    ) : (
      <span className="text-encre-2 font-sans text-xs">
        <Trans t={t} i18nKey="productEdit.openMl" values={{ ml: fmt.size(r.decant.openMl, "ML") }} components={[<Num key="n" className="text-encre text-sm font-semibold">{""}</Num>]} />
      </span>
    );
  }
  const state = stockState(r.v, false);
  return (
    <span className="inline-grid justify-items-end gap-1 max-sm:justify-items-start">
      <span className="num font-semibold">{r.v.stock}</span>
      {state === "out" && <Badge tone="danger">{t("productEdit.stockOut")}</Badge>}
      {state === "low" && <Badge tone="warning">{t("productEdit.stockLow")}</Badge>}
    </span>
  );
}

function State({ r }: { r: VariantRow }) {
  const { t } = useAdminI18n();
  return (
    <span className="flex flex-wrap gap-1">
      {r.v.isActive ? <Badge tone="success">{t("productEdit.onSale")}</Badge> : <Badge>{t("productEdit.offSale")}</Badge>}
      {r.errors.length > 0 && <Badge tone="danger">{t("productEdit.toFix")}</Badge>}
    </span>
  );
}
