import { AdminIcon } from "./icons";
import { buttonClass, cx, useToast } from "./ui";
import { useAdminI18n } from "./i18n";

/** Copies `text`. Icon only; `label` is its accessible name. */
export function CopyButton({ text, label, done }: { text: string; label: string; done: string }) {
  const toast = useToast();
  const { t } = useAdminI18n();
  const copy = async () => {
    try {
      // Undefined outside HTTPS and localhost: lands in the catch, like a refused permission.
      await navigator.clipboard.writeText(text);
      toast("success", done);
    } catch {
      toast("error", t("order.copy.failed"));
    }
  };
  return (
    <button type="button" onClick={copy} aria-label={label} title={label} className={cx(buttonClass("ghost", "sm"), "size-10 px-0")}>
      <AdminIcon name="copy" className="size-4" />
    </button>
  );
}
