/** The on-demand half of the PDF (D-080): data, words and drawing, loaded with import() when a PDF is made. */
import { buildOrderPdfData, type OrderPdfInput } from "./order-pdf-data";
import { renderOrderPdf } from "./render-order-pdf";
import type { FontName } from "./font-files";

export async function makeOrderPdf(input: OrderPdfInput, fonts: Record<FontName, ArrayBuffer>) {
  const data = buildOrderPdfData(input);
  return { fileName: data.fileName, bytes: await renderOrderPdf(data, fonts) };
}
