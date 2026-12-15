import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import "../i18n/i18n";

export const REDIRECT_SECONDS = 5;

// Shown the moment a payment is confirmed while the buyer is watching, then moves on to My Orders.
export function PaymentSuccess({ to = "/pesanan" }: { to?: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [left, setLeft] = useState(REDIRECT_SECONDS);

  useEffect(() => {
    if (left <= 0) {
      navigate(to);
      return;
    }
    const timer = window.setTimeout(() => setLeft((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [left, navigate, to]);

  return (
    <div role="status" className="flex gap-3 rounded-lg border border-emerald-300 bg-emerald-50 p-4 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-100">
      <CheckCircle2 className="h-6 w-6 flex-shrink-0" />
      <div className="space-y-2">
        <p className="text-lg font-semibold">{t("pay-success-title")}</p>
        <p className="text-sm">{t("pay-success-text", { count: Math.max(left, 0) })}</p>
        <Button asChild size="sm" className="bg-emerald-600 text-white hover:bg-emerald-700">
          <Link to={to}>{t("qr-my-orders")}</Link>
        </Button>
      </div>
    </div>
  );
}
