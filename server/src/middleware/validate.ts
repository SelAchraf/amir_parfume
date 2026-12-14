import type { RequestHandler } from "express";
import type { z } from "zod";
import { badRequest } from "../lib/errors.js";

type Schemas = { params?: z.ZodType; query?: z.ZodType; body?: z.ZodType };

/** One refused field, as the clients receive it: a stable code they translate (D-092) plus the French text. */
export type FieldIssue = { path: string; code: string; message: string; params?: Record<string, string | number> };

type Issue = z.core.$ZodIssue;

/**
 * The stable code of a Zod issue. A refinement names its own code in `params.code`; the built-in
 * checks map to generic codes (REQUIRED, TOO_SHORT, TOO_LONG, TOO_SMALL, TOO_BIG, EMAIL_INVALID,
 * URL_INVALID, FORMAT, INVALID). Clients may refine a generic code by field (`username.FORMAT`).
 */
export function issueCode(issue: Issue): string {
  switch (issue.code) {
    case "custom": {
      const code = (issue.params as { code?: unknown } | undefined)?.code;
      return typeof code === "string" ? code : "INVALID";
    }
    case "too_small":
      if (issue.origin === "string") return Number(issue.minimum) <= 1 ? "REQUIRED" : "TOO_SHORT";
      if (issue.origin === "array") return Number(issue.minimum) <= 1 ? "REQUIRED" : "TOO_FEW";
      return "TOO_SMALL";
    case "too_big":
      return issue.origin === "string" ? "TOO_LONG" : issue.origin === "array" ? "TOO_MANY" : "TOO_BIG";
    case "invalid_format":
      return issue.format === "email" ? "EMAIL_INVALID" : issue.format === "url" ? "URL_INVALID" : "FORMAT";
    case "invalid_union": {
      // `"" | email` and the like: report the branch that failed on the format, not « Invalid input ».
      const inner = issue.errors.flat().find((i) => i.code !== "invalid_value" && i.code !== "invalid_type");
      return inner ? issueCode(inner) : "INVALID";
    }
    case "invalid_type":
      return issue.input === undefined ? "REQUIRED" : "INVALID";
    default:
      return "INVALID";
  }
}

/** Figures the message needs: the bound of a size check, or what a refinement passed besides its code. */
const paramsOf = (issue: Issue): FieldIssue["params"] => {
  const exclusive: Record<string, number> = "inclusive" in issue && issue.inclusive === false ? { exclusive: 1 } : {};
  if (issue.code === "too_small") return { min: Number(issue.minimum), ...exclusive };
  if (issue.code === "too_big") return { max: Number(issue.maximum), ...exclusive };
  if (issue.code === "custom" && issue.params) {
    const rest = Object.entries(issue.params).filter(([k, v]) => k !== "code" && (typeof v === "string" || typeof v === "number"));
    return rest.length ? (Object.fromEntries(rest) as Record<string, string | number>) : undefined;
  }
  return undefined;
};

/** French text for Zod's own English messages (« Too small: expected… »); a message the schema wrote stays (audit E19). */
const FRENCH: Record<string, (p: FieldIssue["params"]) => string> = {
  REQUIRED: () => "Champ obligatoire",
  TOO_SHORT: (p) => `Au moins ${p?.min} caractères`,
  TOO_LONG: (p) => `Au plus ${p?.max} caractères`,
  // `exclusive`: the bound itself is refused (`positive()`, `lt()`), so « Plus de 0 », never « Au moins 0 » (server audit B8).
  TOO_SMALL: (p) => `${p?.exclusive ? "Plus de" : "Au moins"} ${p?.min}`,
  TOO_BIG: (p) => `${p?.exclusive ? "Moins de" : "Au plus"} ${p?.max}`,
  TOO_FEW: (p) => `Au moins ${p?.min} élément(s)`,
  TOO_MANY: (p) => `Au plus ${p?.max} élément(s)`,
  EMAIL_INVALID: () => "Adresse email invalide",
  URL_INVALID: () => "Adresse web invalide",
  FORMAT: () => "Format invalide",
  INVALID: () => "Valeur invalide",
};
const ZOD_DEFAULT = /^(Invalid|Too (small|big)|Expected|Unrecognized|Required)/;

export const toFieldIssues = (part: string, issues: readonly Issue[]): FieldIssue[] =>
  issues.map((i) => {
    const params = paramsOf(i);
    const code = issueCode(i);
    const french = FRENCH[code];
    const message = ZOD_DEFAULT.test(i.message) && french ? french(params) : i.message;
    return { path: [part, ...i.path].join("."), code, message, ...(params ? { params } : {}) };
  });

/** Validates and replaces params / query / body. Unknown keys are stripped by the schemas. */
export function validate(schemas: Schemas): RequestHandler {
  return (req, _res, next) => {
    for (const part of ["params", "query", "body"] as const) {
      const schema = schemas[part];
      if (!schema) continue;
      const result = schema.safeParse(req[part]);
      if (!result.success) return next(badRequest("Données invalides", toFieldIssues(part, result.error.issues)));
      // Express 5 exposes req.query as a getter; redefine instead of assigning.
      Object.defineProperty(req, part, { value: result.data, writable: true, configurable: true });
    }
    next();
  };
}
