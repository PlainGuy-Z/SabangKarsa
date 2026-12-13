import { useState } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, CheckCircle, Users, Shield, FileText, UserCheck } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from "react-i18next";
import { AdminSidebar } from '@/components/admin/AdminSidebar';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { StatsCard } from '@/components/admin/StatsCard';
import { FlaggedPayments } from '@/components/admin/FlaggedPayments';
import { UsersPanel, type Notice } from '@/components/admin/UsersPanel';
import { VerificationPanel } from '@/components/admin/VerificationPanel';
import { useAdminSummary } from '@/lib/admin';
import type { UserData } from '@/types/userData';
import "../../i18n/i18n";

export default function AdminDashboard() {
  const navigate = useNavigate();
  const userData: UserData = JSON.parse(localStorage.getItem("user") || "{}");
  const { t } = useTranslation();

  if (!userData.id || userData.role !== "admin") {
    navigate(-1);
  }

  const [isCollapsed, setIsCollapsed] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [searchParams] = useSearchParams();
  const tab = searchParams.get('tab') || 'dashboard';
  const [shownTab, setShownTab] = useState(tab);
  const { data: summary } = useAdminSummary();

  // Pesan dari satu menu tidak ikut ke menu lain.
  if (shownTab !== tab) {
    setShownTab(tab);
    setNotice(null);
  }

  const headers: Record<string, { title: string; subtitle: string }> = {
    dashboard: { title: t("ad-header-t"), subtitle: t("ad-header-sub") },
    verifikasi: { title: t("ad-menu-verif"), subtitle: t("ad-verif-sub") },
    pembayaran: { title: t("ad-menu-payments"), subtitle: t("ad-payments-sub") },
  };
  const header = headers[tab] ?? headers.dashboard;

  return (
    <div className="flex h-screen bg-admin">
      {/* Sidebar */}
      <AdminSidebar isCollapsed={isCollapsed} setIsCollapsed={setIsCollapsed} />

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <AdminHeader title={header.title} subtitle={header.subtitle} />

        {notice && (
          <div className="px-6 pt-4" role="status">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className={`${notice.type === 'error' ? 'alert-error' : 'alert-success'} rounded-lg p-4`}
            >
              <div className="flex items-center gap-2">
                {notice.type === 'error' ? (
                  <>
                    <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400" />
                    <span className="font-medium text-red-800 dark:text-red-300">{t("ad-error")}</span>
                  </>
                ) : (
                  <>
                    <CheckCircle className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                    <span className="font-medium text-emerald-800 dark:text-emerald-300">{t("ad-success")}</span>
                  </>
                )}
              </div>
              <p className={`mt-1 ${notice.type === 'error' ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                {notice.text}
              </p>
            </motion.div>
          </div>
        )}

        {/* Content Area */}
        <div className="flex-1 overflow-auto p-6 pb-24">
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
          >
            {tab === 'verifikasi' && <VerificationPanel onNotice={setNotice} />}
            {tab === 'pembayaran' && <FlaggedPayments />}
            {tab !== 'verifikasi' && tab !== 'pembayaran' && (
              <>
                {/* Stats Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                  <StatsCard title={t("ad-card-t-1")} value={summary?.users ?? 0} icon={Users} color="blue" />
                  <StatsCard title={t("ad-card-t-2")} value={summary?.pendingVerifications ?? 0} icon={Shield} color="orange" />
                  <StatsCard title={t("ad-card-t-3")} value={summary?.sellers ?? 0} icon={UserCheck} color="emerald" />
                  <StatsCard title={t("ad-card-t-4")} value={summary?.admins ?? 0} icon={FileText} color="purple" />
                </div>

                <UsersPanel onNotice={setNotice} />
              </>
            )}
          </motion.div>
        </div>
      </div>
    </div>
  );
}
