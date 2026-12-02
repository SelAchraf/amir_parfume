import axios from "axios";

/**
 * API client. Same-origin `/api/v1` in the browser (cookies stay first-party);
 * SSR loaders use API_INTERNAL_URL to reach the api process directly.
 */
const baseURL =
  typeof window === "undefined"
    ? `${process.env.API_INTERNAL_URL ?? "http://localhost:4000"}/api/v1`
    : "/api/v1";

export const api = axios.create({ baseURL, withCredentials: true, timeout: 10_000 });
