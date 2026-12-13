import { Prisma } from "../generated/prisma/client.js";
import { AppError } from "./errors.js";
import { uniqueTarget } from "./idempotency.js";

/**
 * Turns any thrown value into the AppError the client receives (error-handling audit E5, E8). Only
 * stable codes and French text leave the server; driver messages, SQL and values stay in the log.
 */
export function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  const parser = fromBodyParser(err);
  if (parser) return parser;
  if (isUnavailable(err)) return unavailable();
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    const pg = pgCode(err);
    if (pg === "23514") return new AppError(409, "CONSTRAINT", "Opération refusée : elle rendrait les données incohérentes. Rechargez et réessayez.");
    if (pg === "23503" || err.code === "P2003") return new AppError(409, "IN_USE", "Élément encore utilisé ailleurs");
    if (err.code === "P2002" || pg === "23505") return uniqueConflict(err);
    if (err.code === "P2025") return new AppError(404, "NOT_FOUND", "Ressource introuvable");
  }
  return new AppError(500, "INTERNAL", "Une erreur est survenue");
}

export const unavailable = () => new AppError(503, "UNAVAILABLE", "Service momentanément indisponible, réessayez dans un instant");

/** express.json() errors carry `type` and a 4xx `status`. */
function fromBodyParser(err: unknown): AppError | null {
  const e = err as { type?: unknown; status?: unknown } | null;
  if (!e || typeof e.status !== "number" || e.status < 400 || e.status >= 500) return null;
  switch (e.type) {
    case "entity.parse.failed":
      return new AppError(400, "BAD_JSON", "Corps de requête illisible");
    case "entity.too.large":
      return new AppError(413, "TOO_LARGE", "Requête trop volumineuse");
    case "encoding.unsupported":
    case "charset.unsupported":
      return new AppError(415, "UNSUPPORTED_TYPE", "Format de requête non pris en charge");
    default:
      return new AppError(400, "BAD_REQUEST", "Requête invalide");
  }
}

type Cause = { kind?: string; code?: string; originalCode?: string };
const causeOf = (err: Prisma.PrismaClientKnownRequestError): Cause =>
  ((err.meta as { driverAdapterError?: { cause?: Cause } } | undefined)?.driverAdapterError?.cause ?? {});
const pgCode = (err: Prisma.PrismaClientKnownRequestError) => causeOf(err).originalCode ?? causeOf(err).code;

const DOWN_KINDS = new Set(["DatabaseNotReachable", "DatabaseDoesNotExist", "ConnectionClosed", "SocketTimeout", "TooManyConnections", "TransactionAlreadyClosed"]);
const DOWN_PRISMA = new Set(["P1001", "P1002", "P1008", "P1017", "P2024", "P2028"]);
const DOWN_MESSAGE = /connection timeout|timeout exceeded when trying to connect|Connection terminated|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EHOSTUNREACH|Can't reach database server/i;

/** The database is down, restarting, saturated or too slow: the request may succeed if sent again. */
export function isUnavailable(err: unknown): boolean {
  if (err instanceof Prisma.PrismaClientInitializationError) return true;
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    const c = causeOf(err);
    const pg = pgCode(err) ?? "";
    // 57014 statement timeout, 57P01–03 shutdown / cannot connect now, 08xxx connection exceptions, 53300 too many connections.
    return DOWN_PRISMA.has(err.code) || DOWN_KINDS.has(c.kind ?? "") || pg === "57014" || pg.startsWith("57P") || pg.startsWith("08") || pg === "53300";
  }
  if (err instanceof Prisma.PrismaClientUnknownRequestError || err instanceof Prisma.PrismaClientRustPanicError) return false;
  return err instanceof Error && DOWN_MESSAGE.test(err.message);
}

/** Unique indexes the admin can hit, as a field the forms already translate. */
const UNIQUE_FIELDS: { match: RegExp; path: string; code: string; message: string }[] = [
  { match: /username/, path: "body.username", code: "USERNAME_TAKEN", message: "Cet identifiant est déjà pris" },
  { match: /email/, path: "body.email", code: "EMAIL_TAKEN", message: "Cet email est déjà utilisé par un autre compte" },
  { match: /slug/, path: "body.slug", code: "SLUG_TAKEN", message: "Cette adresse est déjà utilisée" },
  { match: /sku/, path: "body.sku", code: "SKU_DUPLICATE", message: "Ce SKU existe déjà" },
  { match: /barcodes|code_key/, path: "body.barcodes", code: "BARCODE_DUPLICATE", message: "Ce code-barres existe déjà" },
];

function uniqueConflict(err: Prisma.PrismaClientKnownRequestError): AppError {
  const target = uniqueTarget(err).join(" ");
  const hit = UNIQUE_FIELDS.find((f) => f.match.test(target));
  // Never the value itself (it may be a phone or an email): only which field clashed.
  if (hit) return new AppError(409, hit.code, hit.message, [{ path: hit.path, code: hit.code, message: hit.message }]);
  return new AppError(409, "CONFLICT", "Cet élément existe déjà. Rechargez et réessayez.");
}
