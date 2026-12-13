/** Errors the API may show to clients. Anything else becomes a generic 500. */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const badRequest = (message = "Requête invalide", details?: unknown) =>
  new AppError(400, "BAD_REQUEST", message, details);
export const unauthorized = () => new AppError(401, "UNAUTHORIZED", "Authentification requise");
export const forbidden = () => new AppError(403, "FORBIDDEN", "Accès refusé");
export const notFound = (message = "Ressource introuvable") =>
  new AppError(404, "NOT_FOUND", message);
export const gone = () => new AppError(410, "GONE", "Cette ressource n'existe plus");
export const conflict = (message: string) => new AppError(409, "CONFLICT", message);
export const tooMany = () =>
  new AppError(429, "TOO_MANY_REQUESTS", "Trop de tentatives, réessayez plus tard");

/** A refusal tied to one field, in the same shape as a Zod refusal (path, stable code, French text; D-092). */
export const fieldError = (status: number, code: string, path: string, message: string, params?: Record<string, unknown>) =>
  new AppError(status, code, message, [{ path, code, message, ...(params && { params }) }]);

/** A refusal about the whole request, with a stable code and the figures its message needs (path "", D-092). */
export const coded = (status: number, code: string, message: string, params?: Record<string, unknown>) =>
  new AppError(status, code, message, params ? [{ path: "", code, message, params }] : undefined);
