import { useTranslation } from "react-i18next";
import { FlaggedPayments } from "@/components/admin/FlaggedPayments";
import { QrisQueue } from "@/components/admin/QrisQueue";
import { QrisSettings } from "@/components/admin/QrisSettings";
import { useListParams } from "@/hooks/useListParams";
import { useAdminSummary } from "@/lib/admin";
import "../../i18n/i18n";

const SECTIONS = ["verifikasi", "periksa", "pengaturan"] as const;

export function PaymentsPanel() {
  const { t } = useTranslation();
  const { params, setFilter } = useListParams();
  const { data: summary } = useAdminSummary();
  const section = SECTIONS.find((value) => value === params.get("bagian")) ?? "verifikasi";
  const labels = { verifikasi: t("qr-ad-tab-queue"), periksa: t("qr-ad-tab-check"), pengaturan: t("qr-ad-tab-settings") };
  const counts = { verifikasi: summary?.pendingQris, periksa: summary?.flaggedPayments, pengaturan: 0 };

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {SECTIONS.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={section === value}
            onClick={() => setFilter("bagian", value === "verifikasi" ? "" : value)}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              section === value ? "bg-emerald-500 text-white" : "border border-admin bg-admin-card text-admin hover:bg-muted"
            }`}
          >
            {labels[value]}
            {!!counts[value] && ` (${counts[value]})`}
          </button>
        ))}
      </div>
      {section === "verifikasi" && <QrisQueue />}
      {section === "periksa" && <FlaggedPayments />}
      {section === "pengaturan" && <QrisSettings />}
    </>
  );
}
