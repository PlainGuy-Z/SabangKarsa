import { useTranslation } from "react-i18next";
import { FlaggedPayments } from "@/components/admin/FlaggedPayments";
import { QrisQueue } from "@/components/admin/QrisQueue";
import { Tabs } from "@/components/admin/ui";
import { useListParams } from "@/hooks/useListParams";
import { useAdminSummary } from "@/lib/admin";
import "../../i18n/i18n";

const SECTIONS = ["verifikasi", "periksa"] as const;

export function PaymentsPanel() {
  const { t } = useTranslation();
  const { params, setFilter } = useListParams();
  const { data: summary } = useAdminSummary();
  const section = SECTIONS.find((value) => value === params.get("bagian")) ?? "verifikasi";
  const labels = { verifikasi: t("qr-ad-tab-queue"), periksa: t("qr-ad-tab-check") };
  const counts = { verifikasi: summary?.pendingQris, periksa: summary?.flaggedPayments };

  return (
    <>
      <div>
        <Tabs
          label={t("ad-menu-payments")}
          value={section}
          onChange={(value) => setFilter("bagian", value === "verifikasi" ? "" : value)}
          options={SECTIONS.map((value) => ({ value, label: labels[value], count: counts[value] }))}
        />
      </div>
      {section === "verifikasi" && <QrisQueue />}
      {section === "periksa" && <FlaggedPayments />}
    </>
  );
}
