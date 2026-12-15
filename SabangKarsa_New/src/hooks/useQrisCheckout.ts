import { useSearchParams } from "react-router-dom";
import { usePaymentMethod } from "@/hooks/usePaymentMethod";

// The order being paid lives in the address, so a reload does not lose it or book twice.
export function useQrisCheckout() {
  const [params, setParams] = useSearchParams();
  const orderId = params.get("pesanan");
  const method = usePaymentMethod(!orderId);
  const open = (id: string) => {
    setParams({ pesanan: id }, { replace: true });
    window.scrollTo(0, 0);
  };
  return {
    orderId,
    qrisActive: method.data?.metode === "qris",
    closed: method.data?.pemesanan_ditutup === true,
    // Only while the first answer is on its way; on an error the form shows and the server still guards.
    checking: !orderId && method.isPending,
    open,
  };
}
