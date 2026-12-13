import type { QueryClient } from "@tanstack/react-query";

// Setelah layanan disimpan atau dihapus, semua tampilan yang memuatnya diambil ulang.
export const refreshListings = (client: QueryClient) =>
  Promise.all(["services", "catalog", "listing"].map((key) => client.invalidateQueries({ queryKey: [key] })));
