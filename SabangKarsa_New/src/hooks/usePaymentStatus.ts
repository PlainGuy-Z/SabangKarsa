import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchStatus, pollDelay, type OrderKind } from "@/lib/qris";

// Asks the light status route while an order waits, and stops once it has a final answer.
export function usePaymentStatus(jenis: OrderKind, id: string, { enabled = true, giveUpAfterMs }: { enabled?: boolean; giveUpAfterMs?: number } = {}) {
  const [startedAt] = useState(() => Date.now());

  return useQuery({
    queryKey: ["payment-status", jenis, id],
    queryFn: ({ signal }) => fetchStatus(jenis, id, signal),
    enabled,
    retry: false,
    staleTime: 0,
    refetchInterval: (query) =>
      pollDelay({
        failed: query.state.status === "error",
        state: query.state.data?.keadaan,
        expired: Boolean(giveUpAfterMs) && Date.now() - startedAt > (giveUpAfterMs ?? 0),
      }),
  });
}
