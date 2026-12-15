import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { SYNC_INTERVAL } from "@/lib/queryClient";
import { useClampPage, useListParams } from "@/hooks/useListParams";
import { getJson, toQuery } from "@/lib/http";
import type { Paged } from "@/lib/pagination";

export const ORDER_TABS = ["rental", "penginapan", "tourguide"] as const;
export type OrderTab = (typeof ORDER_TABS)[number];
export const ORDER_STATUSES = ["paid", "pending", "cancelled", "failed"];

// Only the open tab is requested, one page at a time.
export function useOrders(scope: "buyer" | "seller", paths: Record<OrderTab, string>, enabled: boolean) {
  const { params, page, limit, setPage, setLimit, setFilter } = useListParams();
  const activeTab = ORDER_TABS.find((tab) => tab === params.get("tab")) ?? "rental";
  const setActiveTab = (tab: OrderTab) => setFilter("tab", tab === "rental" ? "" : tab);
  const status = ORDER_STATUSES.find((value) => value === params.get("status")) ?? "";
  const setStatus = (value: string) => setFilter("status", value);

  const query = toQuery({ page, limit, status });
  const orders = useQuery({
    queryKey: ["orders", scope, activeTab, query],
    queryFn: ({ signal }) => getJson<Paged<unknown>>(`${paths[activeTab]}?${query}`, signal),
    enabled,
    refetchInterval: SYNC_INTERVAL,
    // Rows from another tab have a different shape, so only the same tab is kept while waiting.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[2] === activeTab ? keepPreviousData(previous) : undefined,
  });
  useClampPage(orders, page, setPage);

  return { activeTab, setActiveTab, status, setStatus, orders, setPage, setLimit };
}
