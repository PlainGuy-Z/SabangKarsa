import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { fetchMethod } from "@/lib/qris";

// The order being paid lives in the address, so a reload does not lose it or book twice.
export function useQrisCheckout() {
  const [params, setParams] = useSearchParams();
  const orderId = params.get("pesanan");
  const method = useQuery({
    queryKey: ["payment-method"],
    queryFn: ({ signal }) => fetchMethod(signal),
    enabled: !orderId,
    staleTime: 0,
  });
  const open = (id: string) => {
    setParams({ pesanan: id }, { replace: true });
    window.scrollTo(0, 0);
  };
  return { orderId, qrisActive: method.data?.metode === "qris", open };
}
