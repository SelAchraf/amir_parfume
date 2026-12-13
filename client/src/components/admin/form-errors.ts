import { useCallback } from "react";
import type { WholeResult } from "@shared/rules.js";
import { toApiError, type ApiError, type FieldIssue } from "~/services/admin";
import { adminT, useAdminI18n } from "./i18n";

/** `body.variants.1.size` → `variants.1.size`: the key a form looks its field up by. */
export const fieldKey = (path: string) => path.replace(/^(body|query|params)(\.|$)/, "");
/** `variants.1.size` → `size`: picks a field-specific wording (`errors.field.size.FORMAT`) when there is one. */
const nameOf = (key: string) => key.split(".").filter((p) => !/^\d+$/.test(p)).at(-1) ?? "";

type T = (key: string, opts?: Record<string, unknown>) => string;
const issueWith = (t: T, d: Pick<FieldIssue, "code" | "message" | "params"> & { path?: string }) => {
  if (!d.code) return d.message;
  const opts = { ...d.params, interpolation: { escapeValue: false } };
  const generic = t(`errors.${d.code}`, { ...opts, defaultValue: d.message });
  const name = d.path ? nameOf(fieldKey(d.path)) : "";
  return name ? t(`errors.field.${name}.${d.code}`, { ...opts, defaultValue: generic }) : generic;
};
const textWith = (t: T, e: ApiError) => {
  const text = e.details?.length ? e.details.map((d) => issueWith(t, d)).join(" · ") : issueWith(t, { code: e.code ?? "GENERIC", message: e.message, params: undefined });
  // A server failure carries its reference, so the owner can find the log line (D-094); refusals do not need one.
  return e.requestId && e.status >= 500 ? `${text} (${t("common.errorRef", { id: e.requestId.slice(0, 8) })})` : text;
};

/** Any failure as one line in the admin language, for toasts and code outside a component. */
export const errorMessage = (err: unknown) => textWith(adminT as T, toApiError(err));

/**
 * Server refusals in the admin language (D-092). The server sends a stable code per field; the text comes from
 * the `errors` dictionary, falling back to the server's French only for a code the dictionary does not know yet.
 */
export function useErrorText() {
  const { t } = useAdminI18n();

  const issue = useCallback((d: Pick<FieldIssue, "code" | "message" | "params"> & { path?: string }) => issueWith(t as unknown as T, d), [t]);

  /** One line for the whole failure: the field messages joined, or the request's own message. */
  const text = useCallback(
    (e: ApiError | null | undefined): string | undefined => (e ? textWith(t as unknown as T, e) : undefined),
    [t],
  );

  /** Field messages by key (`slug`, `variants.1.size`, `2.close`), for the `error` of each Field. */
  const fields = useCallback(
    (e: ApiError | null | undefined): Record<string, string> =>
      Object.fromEntries((e?.details ?? []).filter((d) => d.path).map((d) => [fieldKey(d.path), issue(d)])),
    [issue],
  );

  /** What a typed number field says when its text is not a number (the shared parse, see NumberInput). */
  const number = useCallback(
    (r: WholeResult, max?: number) => (r.ok ? undefined : r.code === "TOO_BIG" ? t("errors.TOO_BIG", { max }) : t("errors.NUMBER_FORMAT")),
    [t],
  );

  return { issue, text, fields, number };
}

/** An ApiError already in hand, as one line in the admin language. */
export const errorTextOf = (e: ApiError) => textWith(adminT as T, e);

/**
 * The note above a form whose fields show their own messages: « 2 erreurs » when every refusal has a field,
 * otherwise the refusals that have none (IN_USE, ORDER_STALE…) spelled out.
 */
export const summaryOf = (e: ApiError) => {
  const loose = (e.details ?? []).filter((d) => !d.path || fieldKey(d.path) === "");
  if (e.details?.length && !loose.length) return adminT("common.errorsIn", { count: e.details.length });
  return textWith(adminT as T, loose.length ? { ...e, details: loose } : e);
};
