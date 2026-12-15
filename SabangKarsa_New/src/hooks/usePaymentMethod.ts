import { useQuery } from "@tanstack/react-query";
import { fetchMethod } from "@/lib/qris";

// How new orders are paid and whether the admin has closed bookings. Always fresh: the admin can flip it any time.
export function usePaymentMethod(enabled = true) {
  return useQuery({
    queryKey: ["payment-method"],
    queryFn: ({ signal }) => fetchMethod(signal),
    enabled,
    staleTime: 0,
  });
}

// Only a confirmed "closed" closes the button; while loading or on error the server still guards.
export const useBookingClosed = () => usePaymentMethod().data?.pemesanan_ditutup === true;
