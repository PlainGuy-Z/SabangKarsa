export interface Paged<T> {
  data: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export const PAGE_SIZES = [10, 20, 50];

export const readPage = (value: string | null) => Math.max(1, Number.parseInt(value || "", 10) || 1);

export const readLimit = (value: string | null) =>
  PAGE_SIZES.includes(Number(value)) ? Number(value) : PAGE_SIZES[0];

// First, last, and the pages around the current one; "gap" stands for the rest.
export function pageNumbers(page: number, totalPages: number): (number | "gap")[] {
  const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  if (totalPages <= 7) return range(1, totalPages);
  if (page <= 4) return [...range(1, 5), "gap", totalPages];
  if (page >= totalPages - 3) return [1, "gap", ...range(totalPages - 4, totalPages)];
  return [1, "gap", page - 1, page, page + 1, "gap", totalPages];
}
