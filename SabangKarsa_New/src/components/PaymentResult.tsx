import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { CheckCircle2, Clock, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePaymentStatus } from "@/hooks/usePaymentStatus";
import { parseOrderReference, type OrderKind } from "@/lib/qris";
import "../i18n/i18n";

const GIVE_UP_MS = 2 * 60 * 1000;
const tone = {
  ok: "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-100",
  wait: "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100",
  bad: "border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-100",
};

// Where the buyer lands after iPaymu: the webhook may arrive a moment after the redirect, so wait for it here.
export function PaymentResult() {
  const [params, setParams] = useSearchParams();
  const result = params.get("payment");
  const order = parseOrderReference(params.get("pesanan"));
  if (!order || (result !== "success" && result !== "failed")) return null;

  const close = () =>
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      next.delete("payment");
      next.delete("pesanan");
      return next;
    }, { replace: true });
  return <Watch jenis={order.jenis} id={order.id} returned={result} onClose={close} />;
}

function Watch({ jenis, id, returned, onClose }: { jenis: OrderKind; id: string; returned: "success" | "failed"; onClose: () => void }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const status = usePaymentStatus(jenis, id, { giveUpAfterMs: GIVE_UP_MS });
  const state = status.data?.keadaan;
  const stillWaiting = state === "menunggu_bayar" || state === "menunggu" || (!state && status.isPending);

  // Polling stops after a while; then say the payment is still being processed instead of spinning forever.
  const [late, setLate] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setLate(true), GIVE_UP_MS);
    return () => window.clearTimeout(timer);
  }, []);

  // The lists below show this payment too.
  useEffect(() => {
    if (state) queryClient.invalidateQueries({ queryKey: ["orders"] });
  }, [state, queryClient]);

  let view = { tone: tone.wait, Icon: Loader2, spin: true, title: t("pay-checking"), text: t("pay-checking-text") };
  if (state === "lunas") {
    view = { tone: tone.ok, Icon: CheckCircle2, spin: false, title: t("pay-success-title"), text: "" };
  } else if (returned === "failed" || state === "dibatalkan" || state === "kedaluwarsa") {
    view = { tone: tone.bad, Icon: XCircle, spin: false, title: t("pay-unfinished-title"), text: t("pay-unfinished-text") };
  } else if (stillWaiting && late) {
    view = { tone: tone.wait, Icon: Clock, spin: false, title: t("pay-slow-title"), text: t("pay-slow-text") };
  }

  return (
    <div role="status" className={`flex gap-3 rounded-lg border p-4 ${view.tone}`}>
      <view.Icon className={`h-6 w-6 flex-shrink-0 ${view.spin ? "animate-spin" : ""}`} />
      <div className="flex-1">
        <p className="font-semibold">{view.title}</p>
        {view.text && <p className="text-sm">{view.text}</p>}
      </div>
      {!view.spin && (
        <Button variant="ghost" size="sm" onClick={onClose}>
          {t("pay-dismiss")}
        </Button>
      )}
    </div>
  );
}
