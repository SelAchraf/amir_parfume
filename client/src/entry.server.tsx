import { PassThrough } from "node:stream";

import type { EntryContext, RouterContextProvider } from "react-router";
import { createReadableStreamFromReadable } from "@react-router/node";
import { ServerRouter } from "react-router";
import { isbot } from "isbot";
import type { RenderToPipeableStreamOptions } from "react-dom/server";
import { renderToPipeableStream } from "react-dom/server";
import { NonceContext, createNonce, securityHeaders } from "~/lib/security-headers";
import { setServerHeaders } from "~/services/api";
import { currentRequestId, visitorHeaders } from "~/lib/visitor.server";
import { setRequestIdGetter } from "~/services/request-id";

// SSR api calls carry the visitor's IP so the api rate-limits shoppers, not this server (D-050), and the page's request id (D-094).
setServerHeaders(() => visitorHeaders());
setRequestIdGetter(currentRequestId);

/** CSP and friends go out only from production builds: Vite's dev server injects inline scripts and a websocket. */
const PROD = process.env.NODE_ENV === "production";
const HTTPS =
  (import.meta.env.VITE_PUBLIC_SITE_URL as string | undefined)?.startsWith("https://") ?? false;

/**
 * One JSON line per failed render or loader (error-handling audit E13), named by the request id the api log also
 * carries, instead of React Router's multi-line stack. Path only: a query string can hold a search.
 */
export function handleError(error: unknown, { request }: { request: Request }) {
  if (request.signal.aborted) return; // the visitor left: not an error
  const e = error instanceof Error ? error : new Error(String(error));
  console.error(JSON.stringify({
    level: "error", msg: "render failed", requestId: currentRequestId(), method: request.method, path: new URL(request.url).pathname,
    err: { type: e.name, message: e.message.slice(0, 300), stack: e.stack?.split("\n").slice(1, 6).map((l) => l.trim()) },
  }));
}

export const streamTimeout = 5_000;

export default function handleRequest(
  request: Request,
  responseStatusCode: number,
  responseHeaders: Headers,
  routerContext: EntryContext,
  _loadContext: RouterContextProvider,
) {
  const nonce = createNonce();
  if (PROD)
    for (const [k, v] of Object.entries(securityHeaders(nonce, { https: HTTPS })))
      responseHeaders.set(k, v);

  // https://httpwg.org/specs/rfc9110.html#HEAD
  if (request.method.toUpperCase() === "HEAD") {
    return new Response(null, {
      status: responseStatusCode,
      headers: responseHeaders,
    });
  }

  return new Promise((resolve, reject) => {
    let shellRendered = false;
    const userAgent = request.headers.get("user-agent");

    // Ensure requests from bots and SPA Mode renders wait for all content to load before responding
    // https://react.dev/reference/react-dom/server/renderToPipeableStream#waiting-for-all-content-to-load-for-crawlers-and-static-generation
    const readyOption: keyof RenderToPipeableStreamOptions =
      (userAgent && isbot(userAgent)) || routerContext.isSpaMode ? "onAllReady" : "onShellReady";

    // Abort the rendering stream after the `streamTimeout` so it has time to
    // flush down the rejected boundaries
    let timeoutId: ReturnType<typeof setTimeout> | undefined = setTimeout(
      () => abort(),
      streamTimeout + 1000,
    );

    const { pipe, abort } = renderToPipeableStream(
      <NonceContext.Provider value={nonce}>
        <ServerRouter context={routerContext} url={request.url} nonce={nonce} />
      </NonceContext.Provider>,
      {
        nonce,
        [readyOption]() {
          shellRendered = true;
          const body = new PassThrough({
            final(callback) {
              // Clear the timeout to prevent retaining the closure and memory leak
              clearTimeout(timeoutId);
              timeoutId = undefined;
              callback();
            },
          });
          const stream = createReadableStreamFromReadable(body);

          responseHeaders.set("Content-Type", "text/html");

          pipe(body);

          resolve(
            new Response(stream, {
              headers: responseHeaders,
              status: responseStatusCode,
            }),
          );
        },
        onShellError(error: unknown) {
          reject(error);
        },
        onError(error: unknown) {
          responseStatusCode = 500;
          // Log streaming rendering errors from inside the shell.  Don't log
          // errors encountered during initial shell rendering since they'll
          // reject and get logged in handleDocumentRequest.
          if (shellRendered) handleError(error, { request });
        },
      },
    );
  });
}
