import { useTranslation } from "react-i18next";
import { CalendarX } from "lucide-react";
import "../i18n/i18n";

// Shown in place of the booking form while the admin has closed new bookings.
export function BookingClosedNotice() {
  const { t } = useTranslation();
  return (
    <div role="status" className="flex items-center gap-3 rounded-lg border border-border bg-card p-6 text-card-foreground">
      <CalendarX className="h-6 w-6 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
      <h2 className="text-lg font-semibold">{t("bk-closed-title")}</h2>
    </div>
  );
}

// Holds the form back until we know bookings are open, so it never flashes before the notice.
export function BookingStatusLoading() {
  const { t } = useTranslation();
  return (
    <div className="py-12 text-center" role="status" aria-label={t("bk-checking")}>
      <div className="mx-auto h-12 w-12 animate-spin rounded-full border-b-2 border-emerald-500" />
    </div>
  );
}
