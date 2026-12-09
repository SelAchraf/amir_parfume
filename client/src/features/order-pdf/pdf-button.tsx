import { useLocale } from "~/lib/use-locale";
import { Icon } from "~/components/store/icons";
import type { PdfState } from "./use-order-pdf";

/**
 * « Télécharger le récapitulatif (PDF) »: always there, because a browser may block or only open the automatic
 * download (iOS Safari). A failure says so in one line and leaves the button.
 */
export function PdfButton({ state, onClick, className = "" }: { state: PdfState; onClick: () => void; className?: string }) {
  const { t } = useLocale();
  const busy = state === "busy";
  return (
    <div className={className}>
      <button
        type="button"
        onClick={onClick}
        aria-disabled={busy || undefined}
        aria-describedby="pdf-status"
        className="text-prune hover:text-accent inline-flex min-h-11 items-center gap-2 text-sm font-semibold underline-offset-[0.22em] transition-colors hover:underline aria-disabled:cursor-progress aria-disabled:opacity-60"
      >
        <Icon name="download" className="size-5 shrink-0" />
        {t("confirm.pdf")}
      </button>
      <p id="pdf-status" role="status" className={`text-small ${state === "failed" ? "text-danger" : "text-brume"}`}>
        {busy ? t("confirm.pdfBusy") : state === "failed" ? t("confirm.pdfFailed") : state === "done" ? t("confirm.pdfDone") : ""}
      </p>
    </div>
  );
}
