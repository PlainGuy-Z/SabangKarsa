import { useCallback, useRef } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useClampPage, useListParams, useSearchBox } from "@/hooks/useListParams";
import { readResponse, toQuery } from "@/lib/http";
import { fetchListing } from "@/lib/listing";
import type { Paged } from "@/lib/pagination";

export const CATALOG_SIZE = 9;

// Satu halaman katalog; cari, filter, dan urut dikerjakan server.
export function useCatalog<T>(path: "penginapan" | "rental" | "tourguides") {
  const { params, page, setPage, setFilter } = useListParams();
  const search = params.get("q") ?? "";
  const type = params.get("type") ?? "";
  const sort = params.get("sort") || "name";
  const listRef = useRef<HTMLElement>(null);

  const commitSearch = useCallback((value: string) => setFilter("q", value), [setFilter]);
  const [text, setText] = useSearchBox(search, commitSearch);

  const query = toQuery({ page, limit: CATALOG_SIZE, q: search, type, sort });
  const list = useQuery({
    queryKey: ["catalog", path, query],
    queryFn: () => fetchListing(`${path}?${query}`).then(readResponse<Paged<T>>),
    placeholderData: keepPreviousData,
  });
  useClampPage(list, page, setPage);

  const goToPage = (next: number) => {
    setPage(next);
    const top = listRef.current?.getBoundingClientRect().top;
    // Disisakan ruang untuk navbar yang menempel di atas.
    if (top !== undefined) window.scrollTo({ top: window.scrollY + top - 80, behavior: "smooth" });
  };

  return {
    list,
    listRef,
    goToPage,
    text,
    setText,
    type,
    sort,
    setType: (value: string) => setFilter("type", value),
    setSort: (value: string) => setFilter("sort", value === "name" ? "" : value),
  };
}
