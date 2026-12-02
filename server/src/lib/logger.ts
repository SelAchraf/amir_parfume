import { pino } from "pino";
import { env } from "../config/env.js";

/** JSON logger. Customer PII is redacted at the source (SECURITY.md). */
export const logger = pino({
  level: env.LOG_LEVEL,
  redact: {
    paths: [
      "req.headers.cookie",
      "req.headers.authorization",
      "*.phone",
      "*.phoneNormalized",
      "*.address",
      "*.customerName",
      "*.password",
      "*.passwordHash",
    ],
    censor: "[redacted]",
  },
});
