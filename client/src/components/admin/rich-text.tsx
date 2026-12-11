import { useCallback, useRef } from "react";
import { cx } from "./ui";
import { useAdminI18n } from "./i18n";

type Cmd = { key: string; run: (el: HTMLElement, ask: (q: string) => string | null) => void; className?: string };

const exec = (command: string, value?: string) => document.execCommand(command, false, value);

/** Labels and tooltips live in the admin dictionary (`richText.<key>.label` / `.title`). */
const COMMANDS: Cmd[] = [
  { key: "h2", run: () => exec("formatBlock", "<h2>") },
  { key: "h3", run: () => exec("formatBlock", "<h3>") },
  { key: "p", run: () => exec("formatBlock", "<p>") },
  { key: "bold", run: () => exec("bold"), className: "font-bold" },
  { key: "italic", run: () => exec("italic"), className: "italic" },
  { key: "ul", run: () => exec("insertUnorderedList") },
  { key: "ol", run: () => exec("insertOrderedList") },
  {
    key: "link",
    run: (_el, ask) => {
      const url = ask("richText.linkPrompt");
      if (url && /^(https:\/\/|tel:|mailto:)/.test(url)) exec("createLink", url);
    },
  },
  { key: "unlink", run: () => exec("unlink") },
];

/**
 * Small rich-text editor for CMS pages: only the tags the site allows (titles, paragraphs, bold,
 * italic, lists, links). The server sanitizes everything on save, so pasted markup cannot add
 * anything else. Uncontrolled: the initial HTML is set once, changes flow out through onChange.
 */
export function RichText({ id, value, onChange, dir, lang, label }: { id: string; value: string; onChange: (html: string) => void; dir?: "rtl" | "ltr"; lang?: string; label: string }) {
  const { t } = useAdminI18n();
  const ref = useRef<HTMLDivElement | null>(null);
  const initial = useRef(value);
  const setRef = useCallback((el: HTMLDivElement | null) => {
    if (el && !ref.current) el.innerHTML = initial.current;
    ref.current = el;
  }, []);
  const emit = () => ref.current && onChange(ref.current.innerHTML);

  return (
    <div className="border-trait-fort focus-within:border-accent bg-nacre rounded-xs border">
      <div role="toolbar" aria-label={t("richText.toolbar", { label })} className="border-trait flex flex-wrap gap-1 border-b p-1.5">
        {COMMANDS.map((c) => (
          <button
            key={c.key}
            type="button"
            title={t(`richText.${c.key}.title`)}
            onMouseDown={(e) => e.preventDefault()} // keep the text selection
            onClick={() => {
              ref.current?.focus();
              if (ref.current) c.run(ref.current, (q) => window.prompt(t(q), "https://"));
              emit();
            }}
            className={cx("text-encre-2 hover:bg-papier hover:text-encre h-8 rounded-xs px-2.5 text-[13px] pointer-coarse:h-10", c.className)}
          >
            {t(`richText.${c.key}.label`)}
          </button>
        ))}
      </div>
      <div
        id={id}
        ref={setRef}
        role="textbox"
        aria-multiline="true"
        aria-label={label}
        contentEditable
        suppressContentEditableWarning
        dir={dir}
        lang={lang}
        onInput={emit}
        onBlur={emit}
        onPaste={(e) => {
          // Paste as plain text: Word and web pages bring styles the site would strip anyway.
          e.preventDefault();
          exec("insertText", e.clipboardData.getData("text/plain"));
        }}
        className="cms-editor min-h-64 px-4 py-3 text-[15px] leading-relaxed focus:outline-none"
      />
    </div>
  );
}
