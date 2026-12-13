import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { readLimit, readPage } from "@/lib/pagination";

// Page, size, search and filters live in the address, so back and reload keep the position.
export function useListParams() {
  const [params, setParams] = useSearchParams();
  const page = readPage(params.get("page"));
  const limit = readLimit(params.get("limit"));

  const update = useCallback(
    (changes: Record<string, string | number | null>, replace: boolean) => {
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          for (const [name, value] of Object.entries(changes)) {
            if (value === null || value === "") next.delete(name);
            else next.set(name, String(value));
          }
          return next;
        },
        { replace }
      );
    },
    [setParams]
  );

  const setPage = useCallback((next: number, replace = false) => update({ page: next > 1 ? next : null }, replace), [update]);
  const setLimit = useCallback((next: number) => update({ limit: next, page: null }, true), [update]);
  // A new search or filter starts again from the first page.
  const setFilter = useCallback((name: string, value: string) => update({ [name]: value, page: null }, true), [update]);

  return { params, page, limit, setPage, setLimit, setFilter };
}

// Deleting the last item of the last page would otherwise leave an empty screen.
export function useClampPage(
  list: { data?: { totalPages: number }; isPlaceholderData: boolean },
  page: number,
  setPage: (page: number, replace?: boolean) => void
) {
  // Data lama yang ditahan selama menunggu tidak boleh menentukan halaman yang baru.
  const totalPages = list.isPlaceholderData ? undefined : list.data?.totalPages;
  useEffect(() => {
    if (totalPages && page > totalPages) setPage(totalPages, true);
  }, [totalPages, page, setPage]);
}

// A search box that reaches the address, and so the server, only after typing pauses.
export function useSearchBox(current: string, commit: (value: string) => void, delay = 300) {
  const [text, setText] = useState(current);
  const [seen, setSeen] = useState(current);

  // Follow the address when it changes on its own, for example with the back button.
  if (current !== seen) {
    setSeen(current);
    if (current !== text.trim()) setText(current);
  }

  useEffect(() => {
    if (text.trim() === current) return;
    const timer = setTimeout(() => commit(text.trim()), delay);
    return () => clearTimeout(timer);
  }, [text, current, commit, delay]);

  return [text, setText] as const;
}
