import { useTranslation } from "react-i18next";
import { CalendarX } from "lucide-react";
import "../i18n/i18n";

// Shown in place of the booking form while the admin has closed new bookings.
export function BookingClosedNotice() {
  const { t } = useTranslation();
  return (
    <div role="status" className="flex items-start gap-3 rounded-lg border border-border bg-card p-6 text-card-foreground">
      <CalendarX className="mt-0.5 h-6 w-6 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
      <div>
        <h2 className="text-lg font-semibold">{t("bk-closed-title")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("bk-closed-sub")}</p>
      </div>
    </div>
  );
}
