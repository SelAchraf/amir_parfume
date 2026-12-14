import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { AdminI18nProvider, adminInstance, loadAdminI18n } from "./i18n";
import { Field, FieldErrors, Input, NumberInput, type NumberValue } from "./ui";
import { errorMessage, summaryOf, useErrorText } from "./form-errors";
import rawFr from "./i18n/fr.json";
import { frenchDict } from "~/lib/i18n/french";
import ar from "./i18n/ar.json";

// The admin loads French through frenchDict (no-break spaces before « : ; ! ? »). Text queries fold
// no-break spaces back into plain ones, so they match against the raw file.
const fr = frenchDict(rawFr);

beforeAll(async () => {
  await loadAdminI18n("fr");
});
afterEach(cleanup);

const wrap = (node: React.ReactNode) => render(<AdminI18nProvider i18n={adminInstance()}>{node}</AdminI18nProvider>);

function Price({ initial = null as NumberValue, onSeen = (_: NumberValue) => {} }) {
  const [v, setV] = useState<NumberValue>(initial);
  return (
    <Field label="Prix">
      {(id, d) => <NumberInput id={id} aria-describedby={d} max={10_000_000} value={v} onValue={(n) => { setV(n); onSeen(n); }} />}
    </Field>
  );
}

describe("NumberInput (forms audit FM3)", () => {
  it("reads « 1 500 DA » and Arabic digits, keeps empty as empty", () => {
    const seen: NumberValue[] = [];
    wrap(<Price onSeen={(n) => seen.push(n)} />);
    const input = screen.getByLabelText<HTMLInputElement>("Prix");
    expect(input.type).toBe("text");
    expect(input.inputMode).toBe("numeric");
    fireEvent.change(input, { target: { value: "1 500 DA" } });
    fireEvent.change(input, { target: { value: "١٥٠٠" } });
    fireEvent.change(input, { target: { value: "" } });
    expect(seen).toEqual([1500, 1500, null]);
  });

  it("refuses « 1.500 » with a message after the field is left, and keeps the text typed", () => {
    const seen: NumberValue[] = [];
    wrap(<Price initial={6900} onSeen={(n) => seen.push(n)} />);
    const input = screen.getByLabelText<HTMLInputElement>("Prix");
    fireEvent.change(input, { target: { value: "1.500" } });
    expect(Number.isNaN(seen.at(-1))).toBe(true);
    expect(input.value).toBe("1.500");
    expect(screen.queryByText(rawFr.errors.NUMBER_FORMAT)).toBeNull(); // not while typing
    fireEvent.blur(input);
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText(rawFr.errors.NUMBER_FORMAT)).toBeTruthy();
    fireEvent.change(input, { target: { value: "1500" } });
    expect(screen.queryByText(rawFr.errors.NUMBER_FORMAT)).toBeNull();
    expect(seen.at(-1)).toBe(1500);
  });
});

describe("Field", () => {
  it("marks its control invalid and points it at the message", () => {
    wrap(<Field label="Nom" required error="Champ obligatoire.">{(id, d) => <Input id={id} aria-describedby={d} />}</Field>);
    const input = screen.getByLabelText(/Nom/);
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.getAttribute("aria-required")).toBe("true");
    expect(document.getElementById(input.getAttribute("aria-describedby") ?? "")?.textContent).toBe("Champ obligatoire.");
  });

  it("takes the server's message for its name from FieldErrors", () => {
    wrap(<FieldErrors value={{ slug: "Adresse déjà prise" }}><Field name="slug" label="Adresse">{(id, d) => <Input id={id} aria-describedby={d} />}</Field></FieldErrors>);
    expect(screen.getByText("Adresse déjà prise")).toBeTruthy();
    expect(screen.getByLabelText("Adresse").getAttribute("aria-invalid")).toBe("true");
  });
});

describe("server refusals in the admin language (D-092)", () => {
  const refusal = { status: 400, code: "BAD_REQUEST", message: "Données invalides", details: [
    { path: "body.variants.1.size", code: "DUPLICATE_SIZE", message: "x", params: { line: 1 } },
    { path: "body.username", code: "FORMAT", message: "x" },
  ] };

  function Probe() {
    const e = useErrorText();
    return <p>{Object.entries(e.fields(refusal)).map(([k, v]) => `${k}=${v}`).join("|")}</p>;
  }

  it("translates codes by field, with their figures, and switches language", async () => {
    wrap(<Probe />);
    const expected = (d: typeof fr) => `variants.1.size=${d.errors.DUPLICATE_SIZE.replace("{{line}}", "1")}|username=${d.errors.field.username.FORMAT}`;
    expect(screen.getByText(expected(rawFr))).toBeTruthy();
    await act(() => loadAdminI18n("ar"));
    expect(screen.getByText(expected(ar))).toBeTruthy();
    await act(() => loadAdminI18n("fr"));
  });

  it("falls back to the server's text for a code it does not know, and names a network failure", () => {
    expect(summaryOf({ status: 409, code: "SOMETHING_NEW", message: "Texte du serveur" })).toBe("Texte du serveur");
    expect(summaryOf(refusal)).toBe("2 erreurs");
    expect(errorMessage(new Error("boom"))).toBe(fr.errors.GENERIC);
  });
});

describe("call form, cancel reason (FM18)", () => {
  it("says why instead of a dead button, and clears the message on typing", async () => {
    const { CallForm } = await import("./call-form");
    const { ConfirmProvider, ToastProvider } = await import("./ui");
    wrap(
      <ToastProvider>
        <ConfirmProvider>
          <CallForm orderId="o1" onDone={() => {}} />
        </ConfirmProvider>
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: fr.call.btn.cancelled }));
    const cancel = screen.getByRole("button", { name: fr.enum.statusAction.ANNULEE });
    expect((cancel as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(cancel);
    const reason = screen.getByLabelText(new RegExp(fr.call.reason));
    expect(reason.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("alert").textContent).toContain(fr.errors.REQUIRED);
    fireEvent.change(reason, { target: { value: "x" } });
    expect(reason.getAttribute("aria-invalid")).not.toBe("true");
    fireEvent.click(cancel);
    expect(screen.getByRole("alert").textContent).toContain(fr.errors.TOO_SHORT.replace("{{min}}", "2"));
  });
});
