import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { QrisCheckout } from "@/components/QrisCheckout";
import type { OrderKind } from "@/lib/qris";
import "../i18n/i18n";

export interface QrisOrder {
  _id: string;
  status_pembayaran: string;
  status_ipaymu?: number;
  metode_bayar?: string;
  qris?: { status?: string };
}

// An unfinished QRIS order is paid right inside its card.
export function QrisOrderLink({ kind, order }: { kind: OrderKind; order: QrisOrder }) {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const [open, setOpen] = useState(params.get("bayar") === order._id);
  if (order.metode_bayar !== "qris" || order.status_pembayaran !== "pending") return null;
  const label = open ? "qr-close" : order.qris?.status === "menunggu" ? "qr-open-status" : "qr-open-pay";

  return (
    <div className="mt-4 space-y-4">
      <Button aria-expanded={open} onClick={() => setOpen(!open)} className="w-full bg-emerald-500 text-white hover:bg-emerald-500">
        {t(label)}
      </Button>
      {open && <QrisCheckout jenis={kind} id={order._id} inline />}
    </div>
  );
}
