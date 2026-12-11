import { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { formatDA } from "~/lib/format";
import { formatAlgerianMobile } from "~/lib/phone";
import type { ReceiptData } from "~/types/admin";

const when = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", hourCycle: "h23", timeZone: "Africa/Algiers" });

/**
 * Thermal receipt (D-011). Black on white, one column, sized in millimetres for 58 or 80 mm paper
 * (printable width ≈ paper − 8 mm). The paper size needs a height (`80mm auto` is not valid CSS and was ignored),
 * so the ticket is measured on screen and the page cut to it. `a4` prints the same ticket centred on an A4 sheet when no
 * thermal printer is connected.
 */
export function Receipt({ data, a4 = false }: { data: ReceiptData; a4?: boolean }) {
  const { sale, store, receiptWidthMm } = data;
  const width = receiptWidthMm - 8;
  const small = receiptWidthMm === 58;
  const legal = [store.legal?.rc && `RC ${store.legal.rc}`, store.legal?.nif && `NIF ${store.legal.nif}`].filter(Boolean).join(" · ");
  const ticket = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLStyleElement>(null);
  useLayoutEffect(() => {
    const el = ticket.current;
    if (!el) return;
    const fit = () => {
      if (!page.current) return;
      // Margins and 2 mm to spare. Always taller than wide: a wider page would print sideways.
      const height = Math.max(receiptWidthMm + 1, Math.ceil((el.offsetHeight * 25.4) / 96) + 10);
      page.current.textContent = a4 ? "@page { size: A4; margin: 15mm; }" : `@page { size: ${receiptWidthMm}mm ${height}mm; margin: 4mm; }`;
    };
    fit();
    const watch = new ResizeObserver(fit); // the font arriving changes the height
    watch.observe(el);
    return () => watch.disconnect();
  }, [receiptWidthMm, a4]);
  return (
    <div ref={ticket} className="receipt bg-white text-black" dir="ltr" lang="fr" style={{ width: `${width}mm`, fontSize: small ? "8.5pt" : "9.5pt", lineHeight: 1.35 }}>
      <style ref={page} />
      <header className="text-center">
        <p className="font-display text-[1.6em] leading-tight font-semibold">{store.name}</p>
        {store.nameAr && <p lang="ar" dir="rtl">{store.nameAr}</p>}
        {store.addressFr && <p>{store.addressFr}</p>}
        {store.phone && <p className="num">Tél. {formatAlgerianMobile(store.phone.replace(/\s/g, ""))}</p>}
        {legal && <p className="num">{legal}</p>}
      </header>
      <hr className="my-[1.5mm] border-t border-dashed border-black" />
      {/* 58 mm: number and date each on their own line, so « AP-2026-123458 » never breaks in two. */}
      <p className={small ? "num grid" : "num flex justify-between gap-2"}><span className="whitespace-nowrap">Ticket {sale.number}</span><span>{when.format(new Date(sale.createdAt))}</span></p>
      {sale.seller && <p>Vendeur : {sale.seller.name}</p>}
      {sale.customerName && sale.customerName !== "Client boutique" && <p>Client : {sale.customerName}</p>}
      <hr className="my-[1.5mm] border-t border-dashed border-black" />
      <ul>
        {sale.items.map((i) => (
          <li key={i.id} className="mb-[1mm]">
            <p className="font-semibold">{i.productNameSnapshot} <span className="num font-normal">{i.variantLabelSnapshot}</span></p>
            <p className="num flex justify-between gap-2">
              <span>{i.qty} × {formatDA(i.unitPriceDa)}</span>
              <span>{formatDA(i.lineTotalDa)}</span>
            </p>
          </li>
        ))}
      </ul>
      <hr className="my-[1.5mm] border-t border-black" />
      {sale.discountDa > 0 && (
        <>
          <p className="num flex justify-between"><span>Sous-total</span><span>{formatDA(sale.subtotalDa)}</span></p>
          <p className="num flex justify-between"><span>Remise</span><span>−{formatDA(sale.discountDa)}</span></p>
        </>
      )}
      <p className="num flex justify-between text-[1.35em] font-bold"><span>TOTAL</span><span>{formatDA(sale.totalDa)}</span></p>
      <p className="flex justify-between gap-2"><span>Payé en espèces</span><span lang="ar" dir="rtl">مدفوع نقدًا</span></p>
      {sale.status !== "LIVREE" && <p className="mt-[1mm] text-center font-bold">*** VENTE {sale.status === "RETOURNEE" ? "RETOURNÉE" : "ANNULÉE"} ***</p>}
      <hr className="my-[1.5mm] border-t border-dashed border-black" />
      <footer className="text-center">
        <p>Échange ou remboursement sous 7 jours, produit scellé, sur présentation de ce ticket.</p>
        <p className="mt-[1mm] font-semibold">Merci de votre visite</p>
        <p lang="ar" dir="rtl">شكرا على زيارتكم</p>
      </footer>
    </div>
  );
}

/**
 * Prints a receipt from the current page without a pop-up: the ticket is portalled to <body>,
 * and the print stylesheet hides everything else while `body.printing-receipt` is set. On screen it is laid out
 * but invisible, so its height can be measured.
 */
export function PrintableReceipt({ data, a4 }: { data: ReceiptData | null; a4?: boolean }) {
  if (!data || typeof document === "undefined") return null;
  return createPortal(
    <div id="receipt-print" aria-hidden className="invisible fixed inset-s-0 top-0 -z-10 print:visible print:static">
      <Receipt data={data} a4={a4} />
    </div>,
    document.body,
  );
}

export function printReceipt() {
  document.body.classList.add("printing-receipt");
  const done = () => {
    document.body.classList.remove("printing-receipt");
    window.removeEventListener("afterprint", done);
  };
  window.addEventListener("afterprint", done);
  // Let React commit the portal before the print dialog snapshots the page.
  requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
}
