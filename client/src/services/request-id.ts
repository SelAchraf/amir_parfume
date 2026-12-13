/**
 * The id of the request being rendered (D-094), so an error page and the web log can name it. The server entry
 * installs a getter backed by AsyncLocalStorage (`lib/visitor.server.ts`); in the browser there is none.
 */
let getter: () => string | undefined = () => undefined;
export const setRequestIdGetter = (fn: () => string | undefined) => {
  getter = fn;
};
export const currentRequestId = () => getter();
