import { useEffect, useMemo, useRef, type FormEvent } from "react";
import { useLocation, useNavigation, useSearchParams } from "react-router";
import { useDebouncedCallback } from "./use-debounced-callback";

/** The server refuses a longer `q`. */
export const SEARCH_MAX = 80;

/**
 * The query string the user is heading to: the one being loaded for this page, else the current one.
 * A filter clicked while a search loads (or the reverse) builds on it, so neither is lost.
 */
export function useLatestParams(): URLSearchParams {
  const { pathname } = useLocation();
  const navigation = useNavigation();
  const [params] = useSearchParams();
  const pending = navigation.location?.pathname === pathname ? navigation.location.search : null;
  return useMemo(() => (pending === null ? params : new URLSearchParams(pending)), [pending, params]);
}

type Options = {
  /** The search now in the URL. */
  q: string;
  /** Called with the trimmed text ("" = cleared) after a typing pause, or at once on submit. */
  onSearch: (q: string, submitted: boolean) => void;
  /** Shorter text is not searched (an empty field always is). */
  min?: number;
};

/**
 * A search field that searches while typing. The input is uncontrolled: results arriving never touch
 * it, so focus, caret and Android composition survive. It is only rewritten when `q` changes from
 * outside (back button, « Tout effacer »).
 */
export function useLiveSearch({ q, onSearch, min = 1 }: Options) {
  const input = useRef<HTMLInputElement>(null);
  // What this field asked for and the URL has not caught up with yet, latest last.
  const sent = useRef([q]);

  const search = (submitted: boolean) => {
    if (!input.current) return;
    const text = input.current.value.trim().slice(0, SEARCH_MAX).trim();
    if (text && text.length < min) return;
    if (!submitted && text === sent.current.at(-1)) return;
    sent.current.push(text);
    onSearch(text, submitted);
  };
  const typing = useDebouncedCallback(() => search(false));
  const { cancel } = typing;

  useEffect(() => {
    const own = sent.current.includes(q);
    if (own && q !== sent.current.at(-1)) return; // an earlier search of ours landed; a newer one is on its way
    sent.current = [q];
    if (own) return;
    cancel();
    if (input.current) input.current.value = q;
  }, [q, cancel]);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    cancel();
    search(true);
  };
  /** The field was just emptied (its clear button): search for nothing now, not after the typing pause. */
  const clear = () => {
    cancel();
    search(false);
  };
  return { input, onChange: typing.run, onSubmit, clear };
}

/** True while the user is on their way to another page: a late search must not call them back. */
export function useIsLeaving() {
  const { pathname } = useLocation();
  const to = useNavigation().location?.pathname;
  return to !== undefined && to !== pathname;
}
