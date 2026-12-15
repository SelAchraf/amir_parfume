import { Fragment, useState } from "react";
import { useRevalidator } from "react-router";
import type { Route } from "./+types/attributes";
import { catalog, toApiError } from "~/services/admin";
import { NoArabicBadge, noArabic } from "~/components/admin/no-arabic";
import type { Attribute, AttributeValue } from "~/types/admin";
import { Badge, Button, Check, EmptyState, ListPanel, ErrorNote, Field, Input, NumberInput, PageHeader, Select, Sheet, cx, useToast, useConfirm, SheetCancel, FieldErrors, useFieldErrors } from "~/components/admin/ui";
import { ROW, RowActions, TABLE, TD_NUM, TH, TH_NUM } from "~/components/admin/catalog-table";
import { adminTitle, useAdminI18n } from "~/components/admin/i18n";
import { useDirty } from "~/components/admin/use-dirty";
import { useCan } from "./layout";
import { errorMessage, summaryOf } from "~/components/admin/form-errors";

export const meta: Route.MetaFunction = () => adminTitle("attributes.title");

export async function clientLoader() {
  return { items: await catalog.attributes() };
}

type AttrDraft = Partial<Attribute>;
type ValueDraft = Partial<AttributeValue> & { attributeId: string };

export default function Attributes({ loaderData }: Route.ComponentProps) {
  const writable = useCan()("catalog:write");
  const toast = useToast();
  const confirm = useConfirm();
  const { t, pick } = useAdminI18n();
  const revalidator = useRevalidator();
  const [attr, setAttr] = useState<AttrDraft | null>(null);
  const [value, setValue] = useState<ValueDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fe = useFieldErrors();
  const [valueError, setValueError] = useState<string | null>(null);
  // What each sheet opened with: Save stays off until the draft differs from it.
  const [attrOpened, setAttrOpened] = useState<AttrDraft | null>(null);
  const [valueOpened, setValueOpened] = useState<ValueDraft | null>(null);
  const attrDirty = useDirty(attrOpened, attr).dirty;
  const valueDirty = useDirty(valueOpened, value).dirty;
  const openAttr = (d: AttrDraft) => { setError(null); fe.clear(); setAttrOpened(d); setAttr(d); };
  const openValue = (d: ValueDraft) => { setValueError(null); setValueOpened(d); setValue(d); };
  const closeValue = () => { setValue(null); setValueOpened(null); };
  const closeAttr = () => { setAttr(null); closeValue(); };
  const [busy, setBusy] = useState(false);
  /** Attributes whose full value list is open under their row. */
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const toggle = (id: string) => setExpanded((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const run = async <T,>(fn: () => Promise<T>, done: string, close: (result: T) => void, setErr: (m: string | null) => void = setError) => {
    setBusy(true);
    setErr(null);
    try {
      const result = await fn();
      toast("success", done);
      close(result);
      revalidator.revalidate();
    } catch (err) {
      const e = toApiError(err);
      fe.take(e);
      setErr(summaryOf(e));
    } finally {
      setBusy(false);
    }
  };
  const del = async (label: string, fn: () => Promise<unknown>, close: () => void) => {
    if (!(await confirm({ title: t("common.deleteConfirm", { name: label }), danger: true, confirmLabel: t("common.delete") }))) return;
    try {
      await fn();
      close();
      revalidator.revalidate();
    } catch (err) {
      toast("error", errorMessage(err));
    }
  };

  /** The open attribute's values as the server has them now (refreshed after each value save). */
  const liveValues = (attr?.id && loaderData.items.find((i) => i.id === attr.id)?.values) || [];
  const valueForm = value && (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valueDirty || busy) return;
        const { id, attributeId, _count: _c, ...body } = value;
        void run(() => catalog.saveValue(attributeId, body, id), t("attributes.valueSaved"), closeValue, setValueError);
      }}
    >
      {valueError && <ErrorNote>{valueError}</ErrorNote>}
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_5.5rem]">
        <Field name="labelFr" label={t("attributes.labelFr")} required>{(id) => <Input id={id} dir="ltr" lang="fr" autoFocus value={value.labelFr ?? ""} onChange={(e) => setValue({ ...value, labelFr: e.target.value })} />}</Field>
        <Field name="labelAr" label={t("attributes.labelAr")} required>{(id) => <Input id={id} dir="rtl" lang="ar" value={value.labelAr ?? ""} onChange={(e) => setValue({ ...value, labelAr: e.target.value })} />}</Field>
        <Field name="sort" label={t("common.order")}>{(id) => <NumberInput id={id} max={999} className="w-28" value={value.sort ?? 0} onValue={(n) => setValue({ ...value, sort: n ?? 0 })} />}</Field>
      </div>
      <div className="flex justify-end gap-2">
        <Button size="sm" disabled={busy} onClick={closeValue}>{t("common.cancel")}</Button>
        <Button size="sm" type="submit" variant="primary" busy={busy} pristine={!valueDirty}>{value.id ? t("common.save") : t("common.add")}</Button>
      </div>
    </form>
  );

  return (
    <FieldErrors value={fe.fields}>
    <div>
      <PageHeader
        title={t("attributes.title")}
        description={t("attributes.description")}
        actions={writable && <Button variant="primary" onClick={() => openAttr({ nameFr: "", nameAr: "", type: "MULTI", isFilterable: true, sort: loaderData.items.length + 1 })}>{t("attributes.new")}</Button>}
      />
      <ListPanel>
        {loaderData.items.length === 0 ? (
          <EmptyState title={t("attributes.empty")} body={t("attributes.emptyBody")} />
        ) : (
          <table className={cx(TABLE, "min-w-180")}>
            <thead className="border-trait text-encre-2 border-b text-xs">
              <tr>
                <th className={TH}>{t("attributes.attribute")}</th>
                <th className={TH}>{t("attributes.values")}</th>
                <th className={TH}>{t("attributes.type")}</th>
                <th className={TH_NUM}>{t("common.products")}</th>
                {writable && <th className={TH}><span className="sr-only">{t("common.actions")}</span></th>}
              </tr>
            </thead>
            <tbody className="divide-trait divide-y">
              {loaderData.items.map((a) => {
                const name = pick(a.nameFr, a.nameAr);
                const open = expanded.has(a.id);
                const hidden = Math.max(0, a.values.length - 2);
                const chip = (v: AttributeValue) => (
                  <span key={v.id} className="border-trait inline-flex h-7 items-center gap-1.5 rounded-xs border px-2.5 text-[13px]">
                    {pick(v.labelFr, v.labelAr)}
                    {noArabic(v.labelFr, v.labelAr) && <NoArabicBadge />}
                    {open && (v._count?.products ?? 0) > 0 && <Badge>{v._count?.products}</Badge>}
                  </span>
                );
                return (
                  <Fragment key={a.id}>
                    <tr className={ROW}>
                      <td className="px-3 py-2.5">
                        <span className="font-semibold">{name}</span>
                        {noArabic(a.nameFr, a.nameAr) && <span className="ms-2"><NoArabicBadge /></span>}
                        {a.isFilterable && <span className="text-encre-2 block text-xs">{t("attributes.filterableShort")}</span>}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="flex flex-wrap items-center gap-1.5">
                          {a.values.slice(0, 2).map(chip)}
                          <button
                            type="button"
                            aria-expanded={open}
                            aria-controls={`values-${a.id}`}
                            onClick={() => toggle(a.id)}
                            className={cx("text-encre-2 hover:text-encre hover:border-encre inline-flex h-7 items-center pointer-coarse:h-10 rounded-xs border border-dashed px-2.5 text-[13px]", open ? "border-encre text-encre" : "border-trait-fort")}
                          >
                            <span aria-hidden>…</span>
                            {hidden > 0 && <span className="num ms-1">+{hidden}</span>}
                            {/* Named from what it shows (« +6 »), then what it does (WCAG 2.5.3, a11y audit A3). */}
                            <span className="sr-only"> — {t("attributes.allValues", { count: a.values.length })}</span>
                          </button>
                        </span>
                      </td>
                      <td className="text-encre-2 px-3 py-2.5 whitespace-nowrap">{t(a.type === "SINGLE" ? "attributes.choiceSingle" : "attributes.choiceMulti")}</td>
                      <td className={cx(TD_NUM, "px-3 py-2.5")}>{a.productCount ?? 0}</td>
                      {writable && (
                        <td className="px-3 py-2.5 text-end">
                          <RowActions
                            label={name}
                            used={a.productCount ?? 0}
                            blockedMessage={t("attributes.inUse", { count: a.productCount ?? 0 })}
                            onEdit={() => openAttr(a)}
                            onDelete={() => del(name, () => catalog.deleteAttribute(a.id), closeAttr)}
                          />
                        </td>
                      )}
                    </tr>
                    {open && (
                      <tr id={`values-${a.id}`} className="bg-papier">
                        <td colSpan={writable ? 5 : 4} className="px-3 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {a.values.length === 0 ? <span className="text-encre-2">{t("attributes.noValues")}</span> : a.values.map(chip)}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </ListPanel>

      <Sheet
        open={attr !== null}
        onClose={closeAttr}
        dirty={attrDirty || valueDirty}
        busy={busy}
        title={attr?.id ? t("attributes.editTitle", { name: pick(attr.nameFr, attr.nameAr) }) : t("attributes.new")}
        footer={attr && (
          <>
            {attr.id && <Button variant="danger" className="me-auto" onClick={() => del(pick(attr.nameFr, attr.nameAr), () => catalog.deleteAttribute(attr.id as string), closeAttr)}>{t("common.delete")}</Button>}
            <SheetCancel />
            <Button
              variant="primary"
              busy={busy}
              pristine={!attrDirty}
              onClick={() =>
                run(
                  () => { const { id, values: _v, ...body } = attr; return catalog.saveAttribute(body, id); },
                  t("attributes.saved"),
                  // A new attribute stays open, now saved, so its values can be added right away.
                  (saved) => (attr.id ? closeAttr() : openAttr({ ...saved, values: [] })),
                )
              }
            >
              {t("common.save")}
            </Button>
          </>
        )}
      >
        {attr && (
          <div className="grid gap-4">
            {error && <ErrorNote>{error}</ErrorNote>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field name="nameFr" label={t("common.nameFr")} required>{(id) => <Input id={id} dir="ltr" lang="fr" value={attr.nameFr ?? ""} onChange={(e) => setAttr({ ...attr, nameFr: e.target.value })} />}</Field>
              <Field name="nameAr" label={t("common.nameAr")} required>{(id) => <Input id={id} dir="rtl" lang="ar" value={attr.nameAr ?? ""} onChange={(e) => setAttr({ ...attr, nameAr: e.target.value })} />}</Field>
              <Field label={t("attributes.type")} required>
                {(id) => <Select id={id} value={attr.type} onChange={(e) => setAttr({ ...attr, type: e.target.value as Attribute["type"] })}><option value="MULTI">{t("attributes.typeMulti")}</option><option value="SINGLE">{t("attributes.typeSingle")}</option></Select>}
              </Field>
              <Field name="sort" label={t("common.order")}>{(id) => <NumberInput id={id} max={999} className="w-28" value={attr.sort ?? 0} onValue={(n) => setAttr({ ...attr, sort: n ?? 0 })} />}</Field>
            </div>
            <Check label={t("attributes.asFilter")} checked={attr.isFilterable ?? true} onChange={(e) => setAttr({ ...attr, isFilterable: e.target.checked })} />
            <section aria-labelledby="attr-values" className="border-trait grid gap-3 border-t pt-4">
              <h3 id="attr-values" className="text-[15px] font-bold">{t("attributes.values")}</h3>
              {attr.id ? (
                <>
                  {liveValues.length === 0 && !value && <p className="text-encre-2 text-sm">{t("attributes.noValues")}</p>}
                  {liveValues.length > 0 && (
                    <ul className="border-trait divide-trait divide-y rounded-xs border">
                      {liveValues.map((v) => {
                        const label = pick(v.labelFr, v.labelAr);
                        return (
                          <li key={v.id} className="px-3 py-2">
                            {value?.id === v.id ? (
                              valueForm
                            ) : (
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="min-w-0 flex-1">
                                  <span className="font-semibold">{label}</span>
                                </span>
                                {writable && (
                                  <span className="inline-flex gap-1">
                                    <Button size="sm" variant="ghost" disabled={busy} onClick={() => openValue({ ...v, attributeId: attr.id as string })} aria-label={`${t("common.edit")} · ${label}`}>{t("common.edit")}</Button>
                                    <Button size="sm" variant="ghost" className="hover:text-alerte" disabled={busy} onClick={() => del(label, () => catalog.deleteValue(v.id), () => (value?.id === v.id ? closeValue() : undefined))} aria-label={`${t("common.delete")} · ${label}`}>{t("common.delete")}</Button>
                                  </span>
                                )}
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {writable && value && !value.id && <div className="border-trait rounded-xs border px-3 py-3">{valueForm}</div>}
                  {writable && !value && (
                    <Button size="sm" className="justify-self-start" onClick={() => openValue({ attributeId: attr.id as string, labelFr: "", labelAr: "", sort: liveValues.length + 1 })}>{t("attributes.addValue")}</Button>
                  )}
                </>
              ) : (
                <p className="text-encre-2 text-sm">{t("attributes.valuesAfterSave")}</p>
              )}
            </section>
          </div>
        )}
      </Sheet>

    </div>
    </FieldErrors>
  );
}
