import { createContext, useContext } from "react";

/**
 * Security headers for HTML documents served by the web app (SECURITY.md §2, D-048).
 * Scripts: own origin plus a per-request nonce for React Router's inline hydration scripts,
 * no 'unsafe-inline', no third parties (no pixels, D-012). Styles allow inline because React
 * style props and the blur placeholders are style attributes. Images: own origin, Cloudinary,
 * data: (tiny inline SVGs). The only frame is the Google Maps embed on Contact.
 */
export function contentSecurityPolicy(nonce: string, opts: { https: boolean }) {
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' https://res.cloudinary.com data:",
    "font-src 'self'",
    "connect-src 'self'",
    "frame-src https://www.google.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "manifest-src 'self'",
    ...(opts.https ? ["upgrade-insecure-requests"] : []),
  ];
  return directives.join("; ");
}

export function securityHeaders(nonce: string, opts: { https: boolean }): Record<string, string> {
  return {
    "Content-Security-Policy": contentSecurityPolicy(nonce, opts),
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy":
      "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
    "Cross-Origin-Opener-Policy": "same-origin",
    "X-Frame-Options": "DENY",
    ...(opts.https ? { "Strict-Transport-Security": "max-age=31536000; includeSubDomains" } : {}),
  };
}

/** 128 random bits, base64. */
export function createNonce() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

/**
 * The request's nonce, for <Scripts> and <ScrollRestoration> in the root layout.
 * On the server it comes from entry.server; in the browser the attribute is hidden after load,
 * so the client reads it back from an existing script (its `nonce` property survives).
 */
export const NonceContext = createContext<string | undefined>(undefined);
export function useNonce() {
  const fromServer = useContext(NonceContext);
  if (fromServer !== undefined || typeof document === "undefined") return fromServer;
  return document.querySelector<HTMLScriptElement>("script[nonce]")?.nonce || undefined;
}
