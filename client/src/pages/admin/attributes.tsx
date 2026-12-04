import { Fragment, useState } from "react";
import { useRevalidator } from "react-router";
import type { Route } from "./+types/attributes";
import { catalog, toApiError } from "~/services/admin";
import type { Attribute, AttributeValue } from "~/types/admin";
import { Badge, Button, Check, EmptyState, ErrorNote, Field, Input, PageHeader, Select, Sheet, cx, useToast, useConfirm, SheetCancel } from "~/components/admin/ui";
import { ABOVE, ROW, ROW_OPEN, RowActions, TABLE, TH } from "~/components/admin/catalog-table";
import { adminTitle, useAdminI18n } from "~/components/admin/i18n";
import { useDirty } from "~/components/admin/use-dirty";
import { useCan } from "./layout";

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
  // What each sheet opened with: Save stays off until the draft differs from it.
  const [attrOpened, setAttrOpened] = useState<AttrDraft | null>(null);
  const [valueOpened, setValueOpened] = useState<ValueDraft | null>(null);
  const attrDirty = useDirty(attrOpened, attr).dirty;
  const valueDirty = useDirty(valueOpened, value).dirty;
  const openAttr = (d: AttrDraft) => { setError(null); setAttrOpened(d); setAttr(d); };
  const openValue = (d: ValueDraft) => { setError(null); setValueOpened(d); setValue(d); };
  const [busy, setBusy] = useState(false);
  /** Attributes whose full value list is open under their row. */
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const toggle = (id: string) => setExpanded((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const run = async (fn: () => Promise<unknown>, done: string, close: () => void) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      toast("success", done);
      close();
      revalidator.revalidate();
    } catch (err) {
      const e = toApiError(err);
      setError(e.details?.map((d) => d.message).join(" · ") || e.message);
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
      toast("error", toApiError(err).message);
    }
  };

  return (
    <div>
      <PageHeader
        title={t("attributes.title")}
        description={t("attributes.description")}
        actions={writable && <Button variant="primary" onClick={() => openAttr({ nameFr: "", nameAr: "", type: "MULTI", isFilterable: true, sort: loaderData.items.length + 1 })}>{t("attributes.new")}</Button>}
      />
      <div className="border-trait bg-nacre relative overflow-x-auto rounded-xs border">
        {loaderData.items.length === 0 ? (
          <EmptyState title={t("attributes.empty")} body={t("attributes.emptyBody")} />
        ) : (
          <table className={cx(TABLE, "min-w-180")}>
            <thead className="border-trait text-encre-2 border-b text-xs">
              <tr>
                <th className={TH}>{t("attributes.attribute")}</th>
                <th className={TH}>{t("attributes.values")}</th>
                <th className={TH}>{t("attributes.type")}</th>
                <th className={cx(TH, "text-end")}>{t("common.products")}</th>
                {writable && <th className={TH}><span className="sr-only">{t("common.actions")}</span></th>}
              </tr>
            </thead>
            <tbody className="divide-trait divide-y">
              {loaderData.items.map((a) => {
                const name = pick(a.nameFr, a.nameAr);
                const open = expanded.has(a.id);
                const hidden = Math.max(0, a.values.length - 2);
                const chip = (v: AttributeValue) =>
                  writable ? (
                    <button key={v.id} type="button" onClick={() => openValue({ ...v, attributeId: a.id })} className="border-trait-fort bg-nacre hover:border-encre relative z-10 inline-flex h-7 items-center gap-1.5 rounded-xs border px-2.5 text-[13px]">
                      {pick(v.labelFr, v.labelAr)}
                      {open && (v._count?.products ?? 0) > 0 && <Badge>{v._count?.products}</Badge>}
                    </button>
                  ) : (
                    <span key={v.id} className="border-trait inline-flex h-7 items-center rounded-xs border px-2.5 text-[13px]">{pick(v.labelFr, v.labelAr)}</span>
                  );
                return (
                  <Fragment key={a.id}>
                    <tr className={writable ? ROW : undefined}>
                      <td className="px-3 py-2.5">
                        {writable ? <button type="button" className={ROW_OPEN} onClick={() => openAttr(a)}>{name}</button> : <span className="font-semibold">{name}</span>}
                        {a.isFilterable && <span className="text-encre-2 block text-xs">{t("attributes.filterableShort")}</span>}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="flex flex-wrap items-center gap-1.5">
                          {a.values.slice(0, 2).map(chip)}
                          <button
                            type="button"
                            aria-expanded={open}
                            aria-controls={`values-${a.id}`}
                            aria-label={t("attributes.allValues", { count: a.values.length })}
                            onClick={() => toggle(a.id)}
                            className={cx(ABOVE, "text-encre-2 hover:text-encre hover:border-encre inline-flex h-7 items-center rounded-xs border border-dashed px-2.5 text-[13px]", open ? "border-encre text-encre" : "border-trait-fort")}
                          >
                            <span aria-hidden>…</span>
                            {hidden > 0 && <span aria-hidden className="num ms-1">+{hidden}</span>}
                          </button>
                        </span>
                      </td>
                      <td className="text-encre-2 px-3 py-2.5 whitespace-nowrap">{t(a.type === "SINGLE" ? "attributes.choiceSingle" : "attributes.choiceMulti")}</td>
                      <td className="num px-3 py-2.5 text-end">{a.productCount ?? 0}</td>
                      {writable && (
                        <td className="px-3 py-2.5 text-end">
                          <RowActions
                            label={name}
                            used={a.productCount ?? 0}
                            blockedMessage={t("attributes.inUse", { count: a.productCount ?? 0 })}
                            onEdit={() => openAttr(a)}
                            onDelete={() => del(name, () => catalog.deleteAttribute(a.id), () => setAttr(null))}
                          />
                        </td>
                      )}
                    </tr>
                    {open && (
                      <tr id={`values-${a.id}`} className="bg-papier">
                        <td colSpan={writable ? 5 : 4} className="px-3 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {a.values.length === 0 ? <span className="text-encre-2 me-2">{t("attributes.noValues")}</span> : a.values.map(chip)}
                            {writable && (
                              <Button size="sm" onClick={() => openValue({ attributeId: a.id, labelFr: "", labelAr: "", sort: a.values.length + 1 })}>{t("attributes.addValue")}</Button>
                            )}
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
      </div>

      <Sheet
        open={attr !== null}
        onClose={() => setAttr(null)}
        dirty={attrDirty}
        busy={busy}
        title={attr?.id ? t("attributes.editTitle", { name: pick(attr.nameFr, attr.nameAr) }) : t("attributes.new")}
        footer={attr && (
          <>
            {attr.id && <Button variant="danger" className="me-auto" onClick={() => del(pick(attr.nameFr, attr.nameAr), () => catalog.deleteAttribute(attr.id as string), () => setAttr(null))}>{t("common.delete")}</Button>}
            <SheetCancel />
            <Button
              variant="primary"
              busy={busy}
              pristine={!attrDirty}
              onClick={() => run(() => { const { id, values: _v, ...body } = attr; return catalog.saveAttribute(body, id); }, t("attributes.saved"), () => setAttr(null))}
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
              <Field label={t("common.nameFr")} required>{(id) => <Input id={id} dir="ltr" lang="fr" value={attr.nameFr ?? ""} onChange={(e) => setAttr({ ...attr, nameFr: e.target.value })} />}</Field>
              <Field label={t("common.nameAr")} required>{(id) => <Input id={id} dir="rtl" lang="ar" value={attr.nameAr ?? ""} onChange={(e) => setAttr({ ...attr, nameAr: e.target.value })} />}</Field>
              <Field label={t("attributes.type")}>
                {(id) => <Select id={id} value={attr.type} onChange={(e) => setAttr({ ...attr, type: e.target.value as Attribute["type"] })}><option value="MULTI">{t("attributes.typeMulti")}</option><option value="SINGLE">{t("attributes.typeSingle")}</option></Select>}
              </Field>
              <Field label={t("common.order")}>{(id) => <Input id={id} type="number" min={0} className="num" value={attr.sort ?? 0} onChange={(e) => setAttr({ ...attr, sort: Number(e.target.value) })} />}</Field>
            </div>
            <Check label={t("attributes.asFilter")} checked={attr.isFilterable ?? true} onChange={(e) => setAttr({ ...attr, isFilterable: e.target.checked })} />
          </div>
        )}
      </Sheet>

      <Sheet
        open={value !== null}
        onClose={() => setValue(null)}
        dirty={valueDirty}
        busy={busy}
        title={value?.id ? t("attributes.editTitle", { name: pick(value.labelFr, value.labelAr) }) : t("attributes.newValue")}
        footer={value && (
          <>
            {value.id && <Button variant="danger" className="me-auto" onClick={() => del(pick(value.labelFr, value.labelAr), () => catalog.deleteValue(value.id as string), () => setValue(null))}>{t("common.delete")}</Button>}
            <SheetCancel />
            <Button
              variant="primary"
              busy={busy}
              pristine={!valueDirty}
              onClick={() => run(() => { const { id, attributeId, _count: _c, ...body } = value; return catalog.saveValue(attributeId, body, id); }, t("attributes.valueSaved"), () => setValue(null))}
            >
              {t("common.save")}
            </Button>
          </>
        )}
      >
        {value && (
          <div className="grid gap-4">
            {error && <ErrorNote>{error}</ErrorNote>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("attributes.labelFr")} required>{(id) => <Input id={id} dir="ltr" lang="fr" value={value.labelFr ?? ""} onChange={(e) => setValue({ ...value, labelFr: e.target.value })} />}</Field>
              <Field label={t("attributes.labelAr")} required>{(id) => <Input id={id} dir="rtl" lang="ar" value={value.labelAr ?? ""} onChange={(e) => setValue({ ...value, labelAr: e.target.value })} />}</Field>
              <Field label={t("common.order")}>{(id) => <Input id={id} type="number" min={0} className="num" value={value.sort ?? 0} onChange={(e) => setValue({ ...value, sort: Number(e.target.value) })} />}</Field>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}
