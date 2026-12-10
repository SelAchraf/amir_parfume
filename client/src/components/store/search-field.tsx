import { SEARCH_MAX, useIsLeaving, useLiveSearch } from "~/lib/use-live-search";
import { SearchForm, type SearchFormProps } from "./search-form";

type FieldProps = Omit<
  SearchFormProps,
  "defaultValue" | "action" | "maxLength" | "inputRef" | "onChange" | "onSubmit" | "onClear"
> & {
  /** The search now in the URL. */
  q: string;
  /** Called with the trimmed text ("" = cleared) after a typing pause, at once on Enter or on clear. */
  onSearch: (q: string) => void;
};

/** Searches while typing (`useLiveSearch`): two letters at least, nothing sent once the shopper is leaving for another page. */
export function SearchField({ q, onSearch, ...rest }: FieldProps) {
  const leaving = useIsLeaving();
  const { input, onChange, onSubmit, clear } = useLiveSearch({
    q,
    min: 2,
    onSearch: (next, submitted) => {
      if (!leaving || submitted) onSearch(next);
    },
  });
  return (
    <SearchForm
      {...rest}
      defaultValue={q}
      maxLength={SEARCH_MAX}
      inputRef={input}
      onChange={onChange}
      onSubmit={onSubmit}
      onClear={clear}
    />
  );
}
