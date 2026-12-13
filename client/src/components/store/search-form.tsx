import type { ChangeEvent, FormEvent, RefObject } from "react";
import { Form } from "react-router";
import { useLocale } from "~/lib/use-locale";
import { Icon } from "./icons";

export type SearchFormProps = {
  /** Accessible name; the placeholder says the same or names the scope. */
  label: string;
  placeholder: string;
  /** Text shown at first. */
  defaultValue?: string;
  /** Plain GET target (no live search): the form submits there with `?q=`. */
  action?: string;
  /** Shows the « Rechercher » button after the field. */
  submit?: boolean;
  /** The live field passes SEARCH_MAX; the plain form needs none, the listing loader cuts `q` there. */
  maxLength?: number;
  /** 48 px on the search page, 44 px elsewhere. */
  size?: "md" | "lg";
  className?: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  onChange?: (e: ChangeEvent<HTMLInputElement>) => void;
  onSubmit?: (e: FormEvent<HTMLFormElement>) => void;
  onClear?: () => void;
};

/**
 * The storefront's one search field: magnifier at the start, the clear button at the end once there is
 * text (pure CSS, `:placeholder-shown`), the optional submit button after it. Without `onSubmit` it is a
 * plain GET form, so it works before hydration and costs almost no JS. Kept apart from the live
 * `SearchField` so the 404 view, which ships with every page, does not carry the live search.
 */
export function SearchForm({
  label,
  placeholder,
  defaultValue,
  action,
  submit,
  maxLength,
  size = "md",
  className = "",
  inputRef,
  onChange,
  onSubmit,
  onClear,
}: SearchFormProps) {
  const { t } = useLocale();
  const h = size === "lg" ? "h-12" : "h-11";
  return (
    <Form
      method="get"
      action={action}
      role="search"
      // No browser bubble: it speaks the browser's language, not the page's (an empty search lists everything).
      noValidate
      onSubmit={onSubmit}
      className={`flex gap-2 ${submit ? "max-sm:flex-col" : ""} ${className}`}
    >
      <div className="relative min-w-0 flex-1">
        <Icon
          name="search"
          className="text-brume pointer-events-none absolute inset-s-2.5 top-1/2 size-4.5 -translate-y-1/2"
        />
        <input
          ref={inputRef}
          type="search"
          name="q"
          defaultValue={defaultValue}
          onChange={onChange}
          maxLength={maxLength}
          autoComplete="off"
          enterKeyHint="search"
          placeholder={placeholder}
          aria-label={label}
          className={`field peer ${h} w-full ps-9 pe-11 placeholder-shown:pe-3 text-base text-ellipsis outline-none lg:text-sm [&::-webkit-search-cancel-button]:appearance-none`}
        />
        <button
          type="button"
          onClick={(e) => {
            const input = e.currentTarget.parentElement?.querySelector("input");
            if (!input) return;
            input.value = "";
            input.focus();
            onClear?.();
          }}
          aria-label={t("search.clear")}
          className={`text-brume hover:text-prune absolute inset-e-0 top-0 grid ${size === "lg" ? "size-12" : "size-11"} place-items-center -outline-offset-4 transition-colors duration-160 peer-placeholder-shown:hidden`}
        >
          <Icon name="close" className="size-4" />
        </button>
      </div>
      {submit && (
        <button type="submit" className={`btn-primary ${h} shrink-0 px-5`}>
          {t("search.submit")}
        </button>
      )}
    </Form>
  );
}
