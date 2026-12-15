import { useEffect } from "react";
import { redirect, useSearchParams } from "react-router";
import type { Route } from "./+types/order-print";
import { orders, settings, toApiError } from "~/services/admin";
import { formatDA } from "~/lib/format";
import { formatAlgerianMobile } from "~/lib/phone";
import { DELIVERY_MODES, formatDateTime } from "~/components/admin/labels";

export const meta: Route.MetaFunction = ({ loaderData }) => [{ title: loaderData ? `${loaderData.order.number} — impression` : "Impression" }, { name: "robots", content: "noindex,nofollow" }];

/** Client-only like the rest of the admin; its own guard because it sits outside the admin layout. */
export async function clientLoader({ params, request }: Route.ClientLoaderArgs) {
  try {
    const [order, store] = await Promise.all([orders.get(params.id), settings.publicStore()]);
    return { order, store };
  } catch (err) {
    if (toApiError(err).status === 401) {
      const url = new URL(request.url);
      throw redirect(`/admin/connexion?suite=${encodeURIComponent(url.pathname + url.search)}`);
    }
    throw err;
  }
}

export function HydrateFallback() {
  return <p className="admin p-8 text-sm">Préparation du document…</p>;
}

/**
 * Two documents from one order: the invoice (« Facture » when the shop's legal identifiers are
 * filled in Informations, otherwise « Bon de commande ») and the delivery note that travels with
 * the parcel, with the cash amount to collect. A4, black on white, no admin chrome.
 */
export default function OrderPrint({ loaderData }: Route.ComponentProps) {
  const { order: o, store } = loaderData;
  const [params] = useSearchParams();
  const delivery = params.get("doc") === "livraison";
  const legal = store?.legal ?? {};
  const legalLine = [legal.rc && `RC ${legal.rc}`, legal.nif && `NIF ${legal.nif}`, legal.nis && `NIS ${legal.nis}`, legal.ai && `AI ${legal.ai}`].filter(Boolean).join(" · ");
  const title = delivery ? "Bon de livraison" : legalLine ? "Facture" : "Bon de commande";
  const toCollect = o.paymentMethod === "COD" && !["LIVREE", "RETOURNEE", "ANNULEE"].includes(o.status);

  useEffect(() => {
    const t = setTimeout(() => window.print(), 400);
    return () => clearTimeout(t);
  }, []);

  return (
    <main className="min-h-svh bg-[#e9e7e2] py-8 text-[#111] print:bg-white print:py-0">
      <style>{"@page { size: A4; margin: 14mm; } body { background: #fff; }"}</style>
      <div className="mx-auto mb-4 flex max-w-[210mm] justify-end gap-2 px-4 print:hidden">
        <button type="button" onClick={() => window.print()} className="h-10 rounded-xs bg-[#18181a] px-4 text-sm font-semibold text-white">Imprimer</button>
        <button type="button" onClick={() => window.close()} className="h-10 rounded-xs border border-[#c9c5bc] bg-white px-4 text-sm font-semibold">Fermer</button>
      </div>

      <article className="mx-auto max-w-[210mm] bg-white px-[14mm] py-[12mm] text-[11pt] leading-snug shadow-[0_2px_12px_rgb(0_0_0/0.12)] print:max-w-none print:p-0 print:shadow-none">
        <header className="flex items-start justify-between gap-8 border-b-2 border-[#111] pb-4">
          <div>
            <img src="/brand/logo-horizontal-light.svg" alt={store?.name ?? "Amir Parfume"} width={150} height={54} className="h-12 w-auto" />
            {store && (
              <p className="mt-2 text-[9.5pt]">
                {store.addressFr}
                <br />
                Tél. <span className="num">{formatAlgerianMobile(store.phone)}</span>
                {store.email ? ` · ${store.email}` : ""}
                {legalLine && <><br /><span className="num">{legalLine}</span></>}
              </p>
            )}
          </div>
          <div className="text-end">
            <h1 className="font-display text-[20pt] leading-tight">{title}</h1>
            <p className="num mt-1 font-sans text-[12pt] font-bold">{o.number}</p>
            <p className="num text-[9.5pt]">{formatDateTime(o.createdAt)}</p>
          </div>
        </header>

        <section className="grid grid-cols-2 gap-8 py-5 text-[10.5pt]">
          <div>
            <h2 className="mb-1 font-sans text-[9pt] font-bold tracking-wide uppercase">{delivery ? "Destinataire" : "Client"}</h2>
            <p className="font-semibold">{o.customerName}</p>
            <p className="num">{o.phoneDisplay}</p>
            {o.wilaya && (
              <p>
                {o.address && <>{o.address}<br /></>}
                {o.commune ? `${o.commune.nameFr}${o.commune.postCode ? ` ${o.commune.postCode}` : ""}, ` : ""}
                <span className="num">{o.wilaya.code}</span> {o.wilaya.nameFr}
              </p>
            )}
          </div>
          <div>
            <h2 className="mb-1 font-sans text-[9pt] font-bold tracking-wide uppercase">Livraison</h2>
            <p>{DELIVERY_MODES[o.deliveryMode]}</p>
            {(o.carrierName || o.trackingNumber) && <p>{o.carrierName}{o.trackingNumber ? <> · <span className="num">{o.trackingNumber}</span></> : null}</p>}
            <p>Paiement : {o.paymentMethod === "COD" ? "à la livraison, en espèces" : "espèces en boutique"}</p>
          </div>
        </section>

        <table className="w-full border-collapse text-[10.5pt]">
          <thead>
            <tr className="border-y border-[#111] text-[9pt] uppercase">
              <th className="py-1.5 text-start font-bold">Article</th>
              <th className="w-[3.5rem] py-1.5 ps-4 text-end font-bold">Qté</th>
              {!delivery && <th className="w-[8.5rem] py-1.5 ps-4 text-end font-bold whitespace-nowrap">Prix unitaire</th>}
              {!delivery && <th className="w-[8.5rem] py-1.5 ps-4 text-end font-bold">Total</th>}
            </tr>
          </thead>
          <tbody>
            {o.items.map((i) => (
              <tr key={i.id} className="border-b border-[#ccc]">
                <td className="py-2">
                  {i.productNameSnapshot} <span className="num">{i.variantLabelSnapshot}</span>
                  {delivery && i.variant?.barcodes[0] && <span className="num block text-[8.5pt] text-[#555]">{i.variant.barcodes[0].code}</span>}
                </td>
                <td className="num py-2 ps-4 text-end">{i.qty}</td>
                {!delivery && <td className="num py-2 ps-4 text-end whitespace-nowrap">{formatDA(i.unitPriceDa)}</td>}
                {!delivery && <td className="num py-2 ps-4 text-end whitespace-nowrap">{formatDA(i.lineTotalDa)}</td>}
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-4 flex justify-end">
          <dl className="w-64 text-[10.5pt]">
            {!delivery && (
              <>
                <div className="flex justify-between py-0.5"><dt>Sous-total</dt><dd className="num">{formatDA(o.subtotalDa)}</dd></div>
                <div className="flex justify-between py-0.5"><dt>Livraison</dt><dd className="num">{formatDA(o.deliveryFeeDa)}</dd></div>
                {o.discountDa > 0 && <div className="flex justify-between py-0.5"><dt>Remise</dt><dd className="num">−{formatDA(o.discountDa)}</dd></div>}
              </>
            )}
            <div className="mt-1 flex justify-between border-t-2 border-[#111] pt-1.5 text-[13pt] font-bold">
              <dt>{delivery ? (toCollect ? "À encaisser" : "Total") : "Total"}</dt>
              <dd className="num">{formatDA(o.totalDa)}</dd>
            </div>
          </dl>
        </div>

        {delivery ? (
          <section className="mt-10 grid grid-cols-2 gap-8 text-[9.5pt]">
            <div className="h-24 border border-[#999] p-2">Signature du livreur</div>
            <div className="h-24 border border-[#999] p-2">Reçu en bon état — signature du client</div>
          </section>
        ) : (
          <p className="mt-10 text-[9pt] text-[#444]">
            Retours et échanges sous 7 jours pour les produits scellés (voir « Livraison & retours » sur le site). Merci pour votre confiance.
          </p>
        )}
      </article>
    </main>
  );
}
