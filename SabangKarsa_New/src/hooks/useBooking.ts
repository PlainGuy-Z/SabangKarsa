import { useEffect, useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { API_URL } from "@/lib/api";

interface BookingAnswer {
  error?: string;
  booking?: { _id: string; metode_bayar?: string };
  payment_url?: string; // penginapan
  payment?: { redirect_url?: string }; // rental and tour guide
}

interface Options {
  onQris: (id: string) => void;
  refused: string; // shown when the server gives no reason, or cannot be reached
  noPage: string; // shown when the order was made but there is nowhere to pay it
}

// Makes one order. QRIS is paid on the same page; only iPaymu leaves it.
export function useBooking(path: "penginapan" | "rental" | "tour-guide", { onQris, refused, noPage }: Options) {
  const queryClient = useQueryClient();
  // TanStack Query reports "pending" a tick late, so a very fast second click needs its own lock.
  const sending = useRef(false);
  const booking = useMutation({
    // Never held back and sent later: an order must not appear after the buyer has given up.
    networkMode: "always",
    mutationFn: async (order: object) => {
      const response = await fetch(`${API_URL}/booking/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(order),
      }).catch(() => {
        throw new Error(refused);
      });
      const data: BookingAnswer | null = await response.json().catch(() => null);
      if (!response.ok || !data) throw new Error(data?.error || refused);
      const qrisId = data.booking?.metode_bayar === "qris" ? data.booking._id : null;
      const url = data.payment_url ?? data.payment?.redirect_url;
      if (!qrisId && !url) throw new Error(noPage);
      return { qrisId, url };
    },
    onSuccess: ({ qrisId, url }) => {
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      if (qrisId) {
        sending.current = false;
        onQris(qrisId);
      } else window.location.assign(url!); // stays locked while the browser leaves
    },
    onError: () => {
      sending.current = false;
    },
  });

  // Coming back from the payment page can restore this one from the browser's cache, still locked.
  const { reset } = booking;
  useEffect(() => {
    const wake = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      sending.current = false;
      reset();
    };
    window.addEventListener("pageshow", wake);
    return () => window.removeEventListener("pageshow", wake);
  }, [reset]);

  const submit: typeof booking.mutate = (order, callbacks) => {
    if (sending.current) return;
    sending.current = true;
    booking.mutate(order, callbacks);
  };

  return {
    submit,
    // Stays busy while the browser is leaving, so a second click cannot order twice.
    busy: booking.isPending || Boolean(booking.data && !booking.data.qrisId),
    error: booking.error?.message,
  };
}
