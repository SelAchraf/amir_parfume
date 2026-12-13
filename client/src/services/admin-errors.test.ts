import { AxiosError, AxiosHeaders, type AxiosResponse } from "axios";
import { describe, expect, it } from "vitest";
import { toApiError } from "./admin";

const config = { headers: new AxiosHeaders() };
const failed = (status: number, data: unknown, headers: Record<string, string> = {}) =>
  new AxiosError("x", "ERR_BAD_RESPONSE", config, null, { status, data, headers, statusText: "", config } as AxiosResponse);

describe("admin failures in one shape (D-094)", () => {
  it("reads fields (or details), the code and the request id", () => {
    const e = toApiError(failed(409, { error: { code: "PRODUCT_STALE", message: "m", fields: [{ path: "", code: "PRODUCT_STALE", message: "m" }], requestId: "r-12345678" } }));
    expect(e).toMatchObject({ status: 409, code: "PRODUCT_STALE", requestId: "r-12345678", retryable: false });
    expect(e.details?.[0]?.code).toBe("PRODUCT_STALE");
    expect(toApiError(failed(400, { error: { code: "VALIDATION", message: "m", details: [{ path: "body.x", message: "y" }] } })).details).toHaveLength(1);
  });

  it("an HTML 502 during a deploy is « unavailable » and worth retrying, with nginx's reference", () => {
    expect(toApiError(failed(502, "<html>Bad Gateway</html>", { "x-request-id": "ngx-1234567890" }))).toMatchObject({ code: "UNAVAILABLE", retryable: true, requestId: "ngx-1234567890" });
  });

  it("no answer: a timeout or the network", () => {
    expect(toApiError(new AxiosError("t", "ECONNABORTED", config))).toMatchObject({ status: 0, code: "TIMEOUT", retryable: true });
    expect(toApiError(new AxiosError("n", "ERR_NETWORK", config))).toMatchObject({ status: 0, code: "NETWORK", retryable: true });
  });
});
