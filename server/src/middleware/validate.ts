import type { RequestHandler } from "express";
import type { z } from "zod";
import { badRequest } from "../lib/errors.js";

type Schemas = { params?: z.ZodType; query?: z.ZodType; body?: z.ZodType };

/** Validates and replaces params / query / body. Unknown keys are stripped by the schemas. */
export function validate(schemas: Schemas): RequestHandler {
  return (req, _res, next) => {
    for (const part of ["params", "query", "body"] as const) {
      const schema = schemas[part];
      if (!schema) continue;
      const result = schema.safeParse(req[part]);
      if (!result.success) {
        return next(
          badRequest(
            "Données invalides",
            result.error.issues.map((i) => ({
              path: [part, ...i.path].join("."),
              message: i.message,
            })),
          ),
        );
      }
      // Express 5 exposes req.query as a getter; redefine instead of assigning.
      Object.defineProperty(req, part, { value: result.data, writable: true, configurable: true });
    }
    next();
  };
}
