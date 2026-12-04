import { createPortal } from "react-dom";
import { formatDA } from "~/lib/format";
import { formatAlgerianMobile } from "~/lib/phone";
import type { ReceiptData } from "~/types/admin";

const when = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", hourCycle: "h23", timeZone: "Africa/Algiers" });

/**
 * Thermal receipt (D-011). Black on white, one column, sized in millimetres for 58 or 80 mm paper
 * (printable width ≈ paper − 8 mm). `a4` prints the same ticket centred on an A4 sheet when no
 * thermal printer is connected.
 */
export function Receipt({ data, a4 = false }: { data: ReceiptData; a4?: boolean }) {
  const { sale, store, receiptWidthMm } = data;
  const width = receiptWidthMm - 8;
  const small = receiptWidthMm === 58;
  const legal = [store.legal?.rc && `RC ${store.legal.rc}`, store.legal?.nif && `NIF ${store.legal.nif}`].filter(Boolean).join(" · ");
  return (
    <div className="receipt bg-white text-black" dir="ltr" lang="fr" style={{ width: `${width}mm`, fontSize: small ? "8.5pt" : "9.5pt", lineHeight: 1.35 }}>
      <style>{`@page { size: ${a4 ? "A4" : `${receiptWidthMm}mm auto`}; margin: ${a4 ? "15mm" : "4mm"}; }`}</style>
      <header className="text-center">
        <p className="font-display text-[1.6em] leading-tight font-semibold">{store.name}</p>
        {store.nameAr && <p lang="ar" dir="rtl">{store.nameAr}</p>}
        {store.addressFr && <p>{store.addressFr}</p>}
        {store.phone && <p className="num">Tél. {formatAlgerianMobile(store.phone.replace(/\s/g, ""))}</p>}
        {legal && <p className="num">{legal}</p>}
      </header>
      <hr className="my-[1.5mm] border-t border-dashed border-black" />
      <p className="num flex justify-between gap-2"><span>Ticket {sale.number}</span><span>{when.format(new Date(sale.createdAt))}</span></p>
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
      <p className="num flex justify-between"><span>Espèces reçues</span><span>{formatDA(sale.amountReceivedDa ?? sale.totalDa)}</span></p>
      <p className="num flex justify-between font-semibold"><span>Rendu</span><span>{formatDA(sale.changeDa)}</span></p>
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
 * and the print stylesheet hides everything else while `body.printing-receipt` is set.
 */
export function PrintableReceipt({ data, a4 }: { data: ReceiptData | null; a4?: boolean }) {
  if (!data || typeof document === "undefined") return null;
  return createPortal(
    <div id="receipt-print" aria-hidden className="hidden print:block">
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
