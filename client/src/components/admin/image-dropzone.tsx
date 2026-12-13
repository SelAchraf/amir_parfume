import { useId, useRef, useState, type DragEvent, type ReactNode, type Ref } from "react";
import { Trans } from "react-i18next";
import { AdminIcon, type AdminIconName } from "./icons";
import { Spinner, cx } from "./ui";
import { useAdminI18n } from "./i18n";

export const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp,image/avif";

/** Same rules as `<input accept>`: `.ext`, `type/*` or an exact MIME type. */
export function matchesAccept(file: File, accept: string): boolean {
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return accept
    .split(",")
    .map((a) => a.trim().toLowerCase())
    .filter(Boolean)
    .some((a) => (a.startsWith(".") ? name.endsWith(a) : a.endsWith("/*") ? type.startsWith(a.slice(0, -1)) : type === a));
}

/** Same limit as the server (middleware/upload.ts): refused here, by name, before the upload starts (forms audit FM19). */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/**
 * Splits picked or dropped files into those to send and a message for each one left out, so a wrong file is
 * named instead of vanishing without a word.
 */
function useScreen(accept: string, onFiles: (files: File[]) => void, multiple?: boolean) {
  const { t } = useAdminI18n();
  const [refused, setRefused] = useState<string[]>([]);
  const deliver = (all: File[]) => {
    const images = accept.includes("image/");
    const notes: string[] = [];
    const ok = all.filter((f) => {
      if (!matchesAccept(f, accept)) return notes.push(t(images ? "errors.FILE_TYPE" : "images.wrongType", { name: f.name, interpolation: { escapeValue: false } })), false;
      if (images && f.size > MAX_IMAGE_BYTES) return notes.push(t("errors.FILE_SIZE", { name: f.name, interpolation: { escapeValue: false } })), false;
      return true;
    });
    setRefused(notes);
    if (ok.length) onFiles(multiple ? ok : ok.slice(0, 1));
  };
  return { refused, deliver };
}

function Refused({ notes }: { notes: string[] }) {
  if (!notes.length) return null;
  return (
    <ul role="alert" className="text-alerte mt-2 grid gap-0.5 text-xs font-medium">
      {notes.map((n) => <li key={n}>{n}</li>)}
    </ul>
  );
}

type DropOptions = { multiple?: boolean; onFiles: (files: File[]) => void; inactive?: boolean };

/**
 * Drag-and-drop of files onto one element. A depth counter keeps the highlight steady while the
 * pointer crosses child elements; drags that carry no files (e.g. reordering images) are ignored.
 */
function useFileDrop({ multiple, onFiles, inactive }: DropOptions) {
  const [over, setOver] = useState(false);
  const depth = useRef(0);
  const hasFiles = (e: DragEvent) => e.dataTransfer.types.includes("Files");
  const reset = () => { depth.current = 0; setOver(false); };
  const handlers = {
    onDragEnter: (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth.current += 1;
      if (!inactive) setOver(true);
    },
    onDragOver: (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = inactive ? "none" : "copy";
    },
    onDragLeave: (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth.current = Math.max(0, depth.current - 1);
      if (depth.current === 0) setOver(false);
    },
    onDrop: (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      reset();
      if (inactive) return;
      const files = [...e.dataTransfer.files];
      if (files.length) onFiles(multiple ? files : files.slice(0, 1));
    },
  };
  return { over: over && !inactive, handlers };
}

/** The hidden picker both components open; it is cleared after each pick so the same file can be chosen again. */
function HiddenPicker({ inputRef, accept, multiple, onFiles }: { inputRef: Ref<HTMLInputElement>; accept: string; multiple?: boolean; onFiles: (files: File[]) => void }) {
  return (
    <input
      ref={inputRef}
      type="file"
      accept={accept}
      multiple={multiple}
      hidden
      tabIndex={-1}
      onChange={(e) => {
        const files = [...(e.target.files ?? [])];
        e.target.value = "";
        if (files.length) onFiles(files);
      }}
    />
  );
}

export type ImageDropzoneProps = {
  multiple?: boolean;
  accept?: string;
  onFiles: (files: File[]) => void;
  busy?: boolean;
  disabled?: boolean;
  /** Extra sentence after the rules, for this use only. */
  hint?: ReactNode;
  /** Overrides « Glissez une image / des images ici… ». */
  title?: ReactNode;
  /** Overrides the image rules line (format and size), for non-image uses. */
  rules?: ReactNode;
  icon?: AdminIconName;
  className?: string;
};

/** The admin's one upload zone: the whole dashed box is the button, and it also takes dropped files. Admin only (D-019). */
export function ImageDropzone({ multiple, accept = IMAGE_ACCEPT, onFiles, busy, disabled, hint, title, rules, icon = "image-plus", className }: ImageDropzoneProps) {
  const { t } = useAdminI18n();
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const rulesId = useId();
  const inactive = busy || disabled;
  const { refused, deliver } = useScreen(accept, onFiles, multiple);
  const { over, handlers } = useFileDrop({ multiple, onFiles: deliver, inactive });

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        aria-busy={busy || undefined}
        aria-labelledby={titleId}
        aria-describedby={rulesId}
        onClick={() => { if (!inactive) inputRef.current?.click(); }}
        {...handlers}
        className={cx(
          "border-trait-fort grid w-full justify-items-center gap-2 rounded-xs border border-dashed px-6 py-10 text-center transition-colors duration-160 ease-expo motion-reduce:transition-none",
          !inactive && "hover:border-encre-2 hover:bg-nacre cursor-pointer",
          over && "border-accent bg-accent-fond border-solid hover:border-accent hover:bg-accent-fond",
          busy && "cursor-progress",
          disabled && "bg-poudre text-encre-2 border-trait cursor-not-allowed",
          className,
        )}
      >
        <span className="grid size-6 place-items-center text-encre">
          {busy ? <Spinner className="size-5 motion-reduce:animate-none" /> : <AdminIcon name={icon} className={cx("size-6", disabled && "text-encre-2")} />}
        </span>
        <span id={titleId} className="font-semibold text-balance">{title ?? t(multiple ? "images.dropMany" : "images.dropOne")}</span>
        <span id={rulesId} className="text-encre-2 max-w-prose text-sm">
          {rules ?? <Trans t={t} i18nKey="images.rules" components={[<bdi dir="ltr" className="num" />]} />}
          {hint && <> {hint}</>}
        </span>
      </button>
      <Refused notes={refused} />
      <HiddenPicker inputRef={inputRef} accept={accept} multiple={multiple} onFiles={deliver} />
    </>
  );
}

/**
 * A preview area that also takes a dropped file, for « replace » once an image is set.
 * `children` gets `pick()`, which opens the same file picker (for the « Remplacer » button: the keyboard path).
 */
export function ImageDropTarget({ accept = IMAGE_ACCEPT, onFiles, busy, disabled, className, children }: { accept?: string; onFiles: (files: File[]) => void; busy?: boolean; disabled?: boolean; className?: string; children: (pick: () => void) => ReactNode }) {
  // A callback ref kept in state: `pick` reaches the input without reading a ref during render.
  const [input, setInput] = useState<HTMLInputElement | null>(null);
  const inactive = busy || disabled;
  const { refused, deliver } = useScreen(accept, onFiles);
  const { over, handlers } = useFileDrop({ onFiles: deliver, inactive });
  const pick = () => { if (!inactive) input?.click(); };
  return (
    <div
      {...handlers}
      aria-busy={busy || undefined}
      className={cx("-m-2 rounded-xs border border-transparent p-2 transition-colors duration-160 ease-expo motion-reduce:transition-none", over && "border-accent bg-accent-fond", className)}
    >
      {children(pick)}
      <Refused notes={refused} />
      <HiddenPicker inputRef={setInput} accept={accept} onFiles={deliver} />
    </div>
  );
}
