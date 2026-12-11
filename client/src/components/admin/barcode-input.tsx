import { useState, type KeyboardEvent } from "react";
import { cx } from "./ui";
import { useAdminI18n } from "./i18n";

/**
 * Barcode chips. A USB/Bluetooth scanner types the code and presses Enter, so Enter (or Tab, comma)
 * commits a code. Duplicates are ignored. Backspace on an empty field removes the last code.
 */
export function BarcodeInput({ value, onChange, disabled, label }: { value: string[]; onChange: (v: string[]) => void; disabled?: boolean; label: string }) {
  const { t } = useAdminI18n();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const commit = () => {
    const code = draft.trim();
    if (!code) return;
    if (!/^[0-9A-Za-z-]{4,32}$/.test(code)) return setError(t("barcode.invalid"));
    if (!value.includes(code)) onChange([...value, code]);
    setDraft("");
    setError(null);
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      commit();
    } else if (e.key === "Backspace" && !draft && value.length) {
      onChange(value.slice(0, -1));
    }
  };
  return (
    <div>
      <div className={cx("border-trait-fort bg-nacre flex min-h-10 flex-wrap items-center gap-1 rounded-xs border px-1.5 py-1 focus-within:border-encre", error && "border-alerte")}>
        {value.map((code) => (
          <span key={code} className="bg-papier border-trait num inline-flex items-center gap-1 rounded-xs border ps-1.5 text-xs">
            {code}
            {!disabled && (
              <button type="button" onClick={() => onChange(value.filter((c) => c !== code))} className="text-encre-2 hover:text-alerte px-1 text-sm leading-none relative pointer-coarse:after:absolute pointer-coarse:after:-inset-3 pointer-coarse:after:content-['']" aria-label={t("barcode.remove", { code })}>
                ×
              </button>
            )}
          </span>
        ))}
        <input
          value={draft}
          disabled={disabled}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKey}
          onBlur={commit}
          aria-label={label}
          aria-invalid={Boolean(error)}
          placeholder={value.length ? "" : t("barcode.placeholder")}
          inputMode="numeric"
          className="num min-w-28 flex-1 bg-transparent px-1 text-sm outline-none pointer-coarse:min-h-10"
        />
      </div>
      {error && <p className="text-alerte mt-1 text-xs">{error}</p>}
    </div>
  );
}
