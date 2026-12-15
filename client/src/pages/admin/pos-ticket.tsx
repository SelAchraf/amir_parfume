import { useEffect, useState } from "react";
import { redirect } from "react-router";
import type { Route } from "./+types/pos-ticket";
import { pos, toApiError } from "~/services/admin";
import { Receipt } from "~/components/admin/receipt";

export const meta: Route.MetaFunction = ({ loaderData }) => [{ title: loaderData ? `Ticket ${loaderData.sale.number}` : "Ticket" }, { name: "robots", content: "noindex,nofollow" }];

/** Reprint of a counter receipt, outside the admin chrome; prints itself on open. */
export async function clientLoader({ params, request }: Route.ClientLoaderArgs) {
  try {
    return await pos.receipt(params.id);
  } catch (err) {
    if (toApiError(err).status === 401) {
      const url = new URL(request.url);
      throw redirect(`/admin/connexion?suite=${encodeURIComponent(url.pathname)}`);
    }
    throw err;
  }
}

export function HydrateFallback() {
  return <p className="admin p-8 text-sm">Préparation du ticket…</p>;
}

export default function PosTicket({ loaderData }: Route.ComponentProps) {
  const [a4, setA4] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => window.print(), 400);
    return () => clearTimeout(t);
  }, []);
  return (
    <main className="min-h-svh bg-[#e9e7e2] py-8 text-[#111] print:min-h-0 print:bg-white print:py-0">
      <div className="mx-auto mb-4 flex max-w-md flex-wrap items-center justify-end gap-2 px-4 text-sm print:hidden">
        <span className="me-auto text-[#444]">Papier {loaderData.receiptWidthMm} mm (réglable dans Informations)</span>
        <label className="inline-flex min-h-10 items-center gap-2">
          <input type="checkbox" className="size-4 accent-black" checked={a4} onChange={(e) => setA4(e.target.checked)} />
          Format A4
        </label>
        <button type="button" onClick={() => window.print()} className="h-10 rounded-xs bg-[#18181a] px-4 font-semibold text-white">Imprimer</button>
        <button type="button" onClick={() => window.close()} className="h-10 rounded-xs border border-[#c9c5bc] bg-white px-4 font-semibold">Fermer</button>
      </div>
      <div className="mx-auto w-fit bg-white p-[4mm] shadow-[0_2px_12px_rgb(0_0_0/0.12)] print:p-0 print:shadow-none">
        <Receipt data={loaderData} a4={a4} />
      </div>
    </main>
  );
}
