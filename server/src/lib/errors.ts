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
