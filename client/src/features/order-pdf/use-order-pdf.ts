import { useCallback, useEffect, useRef, useState } from "react";
import { useShell } from "~/app/locale-boundary";
import { useLocale } from "~/lib/use-locale";
import { lastOrderFor } from "~/features/cart/last-order";
import type { Tracked } from "~/types/store";
import type { OrderPdfInput } from "./order-pdf-data";
import { FONT_FILES } from "./font-files";

/** Builds the PDF in the browser (D-080): the library, fontkit and the fonts load only now, never with the page. */
export async function downloadOrderPdf(input: OrderPdfInput) {
  const [{ makeOrderPdf }, fonts] = await Promise.all([import("./make-order-pdf"), fetchFonts()]);
  const { fileName, bytes } = await makeOrderPdf(input, fonts);
  const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.append(a);
  a.click();
  a.remove();
  // Safari reads the blob after click() returns: keep it a while.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

async function fetchFonts() {
  const entries = await Promise.all(
    Object.entries(FONT_FILES).map(async ([k, file]) => {
      const res = await fetch(`/fonts/pdf/${file}`);
      if (!res.ok) throw new Error(`font ${file}: ${res.status}`);
      return [k, await res.arrayBuffer()] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<keyof typeof FONT_FILES, ArrayBuffer>;
}

/** sessionStorage flag: the automatic download happens once per order, not on every reload. */
const autoKey = (number: string) => `amir.pdfAuto.${number}`;

export type PdfState = "idle" | "busy" | "done" | "failed";

/**
 * The summary PDF of an order shown on the page. `auto`: download it once when the page opens (confirmation page,
 * with the order in this tab). The customer block comes from this tab only; elsewhere the PDF leaves it out.
 */
export function useOrderPdf(order: Tracked | null, { auto = false } = {}) {
  const { locale, t } = useLocale();
  const { settings } = useShell();
  const [state, setState] = useState<PdfState>("idle");
  const running = useRef(false);

  const make = useCallback(async () => {
    if (!order || running.current) return false;
    running.current = true;
    setState("busy");
    try {
      const last = lastOrderFor(order.number);
      await downloadOrderPdf({ order, shop: settings.store, customer: last, locale, t: (key, opts) => String(t(key, opts ?? {})), origin: window.location.origin });
      setState("done");
      return true;
    } catch {
      // Nothing about the order or the customer is logged.
      setState("failed");
      return false;
    } finally {
      running.current = false;
    }
  }, [order, settings.store, locale, t]);

  useEffect(() => {
    if (!auto || !order) return;
    try {
      if (sessionStorage.getItem(autoKey(order.number))) return;
      // Set first: a reload while it is being made must not start a second download.
      sessionStorage.setItem(autoKey(order.number), "1");
    } catch {
      return;
    }
    // Starting the download is the effect's job (an outside side effect); make() reports its progress in state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void make();
  }, [auto, order, make]);

  return { state, make };
}
