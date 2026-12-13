import type { VariantInput } from "~/types/admin";
import { sameValues } from "./use-dirty";

/**
 * The sizes (« contenances ») of a product in the editor: pure helpers behind the overview table and
 * the size sheet. A size is edited as a draft in the sheet and only reaches the product form when it
 * is applied; the product is still saved once, with the SaveBar. The server re-checks everything.
 */

export const emptyVariant = (): VariantInput => ({
  concentration: "EDP", size: 100, sizeUnit: "ML", priceDa: 0, compareAtDa: null, stock: 0, lowStockThreshold: 2, isActive: true, barcodes: [],
  decantSourceId: null, decantSourceIndex: null,
});

/** A new size starts like today's: the first size's concentration, 10 ml. */
export const newDraft = (variants: VariantInput[]): VariantInput => ({
  ...emptyVariant(),
  concentration: variants[0] ? variants[0].concentration : "EDP",
  size: 10,
});

/** D-082: index of the line a décant is poured from, or null when the line is a full bottle. */
export const sourceIndexOf = (vs: VariantInput[], v: VariantInput): number | null => {
  if (v.decantSourceIndex != null) return v.decantSourceIndex;
  if (!v.decantSourceId) return null;
  const j = vs.findIndex((x) => x.id === v.decantSourceId);
  return j < 0 ? null : j;
};

/** Removing line `gone`: décants poured from it become full bottles again, later indexes shift down. */
export const withoutLine = (vs: VariantInput[], gone: number): VariantInput[] =>
  vs.filter((_, j) => j !== gone).map((v) => {
    if (v.decantSourceIndex != null) {
      if (v.decantSourceIndex === gone) return { ...v, decantSourceIndex: null };
      return v.decantSourceIndex > gone ? { ...v, decantSourceIndex: v.decantSourceIndex - 1 } : v;
    }
    return v.decantSourceId && v.decantSourceId === vs[gone]?.id ? { ...v, decantSourceId: null } : v;
  });

/** How many other lines are poured from line `i` (a bottle with décants cannot become a décant itself). */
export const decantsOf = (vs: VariantInput[], i: number): number =>
  vs.filter((v, j) => j !== i && sourceIndexOf(vs, v) === i).length;

/** Concentration + size + unit: two lines of one product may not share it. */
const keyOf = (v: Pick<VariantInput, "concentration" | "size" | "sizeUnit">) => `${v.concentration ?? ""}|${v.size}|${v.sizeUnit}`;

/** Index of another line with the same concentration, size and unit as `draft`, or null. `index` is the draft's own line (null: a new one). */
export function duplicateOf(variants: VariantInput[], draft: VariantInput, index: number | null): number | null {
  const key = keyOf(draft);
  const j = variants.findIndex((v, k) => k !== index && keyOf(v) === key);
  return j < 0 ? null : j;
}

export type DraftProblems = { size?: true; price?: true; number?: true; duplicate?: number };

/** What stops a draft from being applied: a size or price of 0, or a size the product already has. */
export function draftProblems(variants: VariantInput[], draft: VariantInput, index: number | null): DraftProblems {
  const p: DraftProblems = {};
  if (!(draft.size > 0)) p.size = true;
  if (!(draft.priceDa > 0)) p.price = true;
  // A number field still holding text that is not a number (NaN, see NumberInput): its own message says why.
  if ([draft.priceDa, draft.compareAtDa, draft.stock, draft.lowStockThreshold].some((n) => typeof n === "number" && Number.isNaN(n))) p.number = true;
  const dup = duplicateOf(variants, draft, index);
  if (dup !== null) p.duplicate = dup;
  return p;
}
export const hasProblems = (p: DraftProblems) => Boolean(p.size || p.price || p.number || p.duplicate !== undefined);

/** Whether the draft differs from the line it was opened on (same deep compare as the Save buttons). */
export const draftChanged = (original: VariantInput, draft: VariantInput) => !sameValues(original, draft);

/** The variants once the draft is applied: appended when new, in place otherwise. */
export const applyDraft = (variants: VariantInput[], draft: VariantInput, index: number | null): VariantInput[] =>
  index === null ? [...variants, draft] : variants.map((v, j) => (j === index ? draft : v));

/** Stock state of a full bottle: « out » at 0, « low » at or under its alert threshold. A décant has no stock of its own (null). */
export function stockState(v: Pick<VariantInput, "stock" | "lowStockThreshold">, isDecant: boolean): "out" | "low" | "ok" | null {
  if (isDecant) return null;
  if (v.stock <= 0) return "out";
  return v.stock <= v.lowStockThreshold ? "low" : "ok";
}

/** `variants.3.priceDa` (optionally under `body.`) → line 3, field `priceDa`; any other path → null. */
export function variantPath(path: string | null | undefined): { index: number; field: string | null } | null {
  const m = /^(?:body\.)?variants\.(\d+)(?:\.([A-Za-z]+))?/.exec(path ?? "");
  return m ? { index: Number(m[1]), field: m[2] ?? null } : null;
}

/**
 * D-085: the overview's two groups. Whole bottles first, then décants, each by size (then
 * concentration, then entry order). Only the display is sorted: indexes stay those of the form,
 * so errors, the sheet and the saved order are unchanged.
 */
export function sizeGroups(vs: VariantInput[]): { bottles: number[]; decants: number[] } {
  const bySize = (a: number, b: number) => {
    const x = vs[a], y = vs[b];
    if (!x || !y) return a - b;
    return x.size - y.size || (x.concentration ?? "").localeCompare(y.concentration ?? "") || a - b;
  };
  const all = vs.map((_, i) => i);
  return {
    bottles: all.filter((i) => sourceIndexOf(vs, vs[i] as VariantInput) === null).sort(bySize),
    decants: all.filter((i) => sourceIndexOf(vs, vs[i] as VariantInput) !== null).sort(bySize),
  };
}

/** The bottle a new décant starts from: the same concentration and larger first, then the largest. The server checks the rules. */
export function preferredSource(vs: VariantInput[], draft: Pick<VariantInput, "concentration" | "size">, candidates: number[]): number | null {
  const ranked = [...candidates].sort((a, b) => (vs[b]?.size ?? 0) - (vs[a]?.size ?? 0));
  return ranked.find((j) => vs[j]?.concentration === draft.concentration && (vs[j]?.size ?? 0) > draft.size) ?? ranked[0] ?? null;
}
