import { useCallback, useRef } from "react";
import { cx } from "./ui";

type Cmd = { label: string; title: string; run: (el: HTMLElement) => void; className?: string };

const exec = (command: string, value?: string) => document.execCommand(command, false, value);

const COMMANDS: Cmd[] = [
  { label: "Titre", title: "Titre de section (H2)", run: () => exec("formatBlock", "<h2>") },
  { label: "Sous-titre", title: "Sous-titre (H3)", run: () => exec("formatBlock", "<h3>") },
  { label: "Paragraphe", title: "Texte normal", run: () => exec("formatBlock", "<p>") },
  { label: "G", title: "Gras", run: () => exec("bold"), className: "font-bold" },
  { label: "I", title: "Italique", run: () => exec("italic"), className: "italic" },
  { label: "Liste", title: "Liste à puces", run: () => exec("insertUnorderedList") },
  { label: "1. Liste", title: "Liste numérotée", run: () => exec("insertOrderedList") },
  {
    label: "Lien",
    title: "Ajouter un lien sur la sélection",
    run: () => {
      const url = window.prompt("Adresse du lien (https://…, tel:… ou mailto:…)", "https://");
      if (url && /^(https:\/\/|tel:|mailto:)/.test(url)) exec("createLink", url);
    },
  },
  { label: "Sans lien", title: "Retirer le lien", run: () => exec("unlink") },
];

/**
 * Small rich-text editor for CMS pages: only the tags the site allows (titles, paragraphs, bold,
 * italic, lists, links). The server sanitizes everything on save, so pasted markup cannot add
 * anything else. Uncontrolled: the initial HTML is set once, changes flow out through onChange.
 */
export function RichText({ id, value, onChange, dir, lang, label }: { id: string; value: string; onChange: (html: string) => void; dir?: "rtl" | "ltr"; lang?: string; label: string }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const initial = useRef(value);
  const setRef = useCallback((el: HTMLDivElement | null) => {
    if (el && !ref.current) el.innerHTML = initial.current;
    ref.current = el;
  }, []);
  const emit = () => ref.current && onChange(ref.current.innerHTML);

  return (
    <div className="border-trait-fort focus-within:border-accent bg-nacre rounded-xs border">
      <div role="toolbar" aria-label={`Mise en forme : ${label}`} className="border-trait flex flex-wrap gap-1 border-b p-1.5">
        {COMMANDS.map((c) => (
          <button
            key={c.label}
            type="button"
            title={c.title}
            onMouseDown={(e) => e.preventDefault()} // keep the text selection
            onClick={() => {
              ref.current?.focus();
              if (ref.current) c.run(ref.current);
              emit();
            }}
            className={cx("text-encre-2 hover:bg-papier hover:text-encre h-8 rounded-xs px-2.5 text-[13px]", c.className)}
          >
            {c.label}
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
