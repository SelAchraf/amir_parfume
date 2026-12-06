import { AdminIcon } from "./icons";
import { buttonClass, cx, useToast } from "./ui";
import { useAdminI18n } from "./i18n";

/** Copies `text`. Icon only by default (`label` is its name); `showLabel` writes the label next to the icon. */
export function CopyButton({ text, label, done, showLabel }: { text: string; label: string; done: string; showLabel?: boolean }) {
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
    <button type="button" onClick={copy} aria-label={showLabel ? undefined : label} title={showLabel ? undefined : label} className={cx(buttonClass(showLabel ? "secondary" : "ghost", "sm"), !showLabel && "size-10 px-0")}>
      <AdminIcon name="copy" className="size-4" />
      {showLabel && label}
    </button>
  );
}
