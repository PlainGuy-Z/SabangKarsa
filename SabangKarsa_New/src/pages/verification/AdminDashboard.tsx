import { useState } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, CheckCircle, Users, Shield, FileText, UserCheck } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from "react-i18next";
import { AdminSidebar } from '@/components/admin/AdminSidebar';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { StatStrip } from '@/components/admin/StatsCard';
import { PaymentsPanel } from '@/components/admin/PaymentsPanel';
import { TransactionTable } from '@/components/admin/TransactionTable';
import { QrisSettings } from '@/components/admin/QrisSettings';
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

  // Di layar sempit menu dimulai dalam keadaan tertutup.
  const [isCollapsed, setIsCollapsed] = useState(() => window.innerWidth < 900);
  const [notice, setNotice] = useState<Notice>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') || 'dashboard';
  const [shownTab, setShownTab] = useState(tab);
  const { data: summary } = useAdminSummary();

  // Pesan dari satu menu tidak ikut ke menu lain.
  if (shownTab !== tab) {
    setShownTab(tab);
    setNotice(null);
  }

  const role = searchParams.get('role') || '';
  // Angka di atas tabel sekaligus menjadi saringan tabelnya.
  const showRole = (next: string) => setSearchParams(next ? { role: next } : {}, { replace: true });

  const headers: Record<string, { title: string; subtitle: string }> = {
    dashboard: { title: t("ad-header-t"), subtitle: t("ad-header-sub") },
    verifikasi: { title: t("ad-menu-verif"), subtitle: t("ad-verif-sub") },
    transaksi: { title: t("tx-menu"), subtitle: t("tx-header-admin") },
    pembayaran: { title: t("ad-menu-payments"), subtitle: t("ad-payments-sub") },
    metode: { title: t("ad-menu-method"), subtitle: t("ad-method-sub") },
  };
  const header = headers[tab] ?? headers.dashboard;

  return (
    <div className="flex h-screen bg-admin">
      {/* Sidebar */}
      <AdminSidebar isCollapsed={isCollapsed} setIsCollapsed={setIsCollapsed} />

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Header */}
        <AdminHeader title={header.title} subtitle={header.subtitle} />

        {notice && (
          <div className="px-6 pt-4" role="status">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className={`rounded-lg border p-4 ${notice.type === 'error' ? 'border-red-300 bg-red-100 text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-300' : 'border-admin bg-admin-accent-soft text-admin-accent'}`}
            >
              <div className="flex items-center gap-2">
                {notice.type === 'error' ? (
                  <>
                    <AlertCircle className="w-5 h-5" />
                    <span className="font-medium">{t("ad-error")}</span>
                  </>
                ) : (
                  <>
                    <CheckCircle className="w-5 h-5" />
                    <span className="font-medium">{t("ad-success")}</span>
                  </>
                )}
              </div>
              <p className="mt-1">
                {notice.text}
              </p>
            </motion.div>
          </div>
        )}

        {/* Content Area */}
        <div className="flex-1 overflow-auto p-3 pb-24 sm:p-6 sm:pb-24">
          <motion.div key={tab} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mx-auto max-w-7xl space-y-5">
            {tab === 'verifikasi' && <VerificationPanel onNotice={setNotice} />}
            {tab === 'transaksi' && <TransactionTable scope="admin" />}
            {tab === 'pembayaran' && <PaymentsPanel />}
            {tab === 'metode' && <QrisSettings />}
            {tab !== 'verifikasi' && tab !== 'transaksi' && tab !== 'pembayaran' && tab !== 'metode' && (
              <>
                <StatStrip
                  stats={[
                    { title: t("ad-card-t-1"), value: summary?.users ?? 0, icon: Users, onClick: () => showRole(''), active: !role },
                    { title: t("ad-card-t-2"), value: summary?.pendingVerifications ?? 0, icon: Shield, onClick: () => setSearchParams({ tab: 'verifikasi' }), attention: true },
                    { title: t("ad-card-t-3"), value: summary?.sellers ?? 0, icon: UserCheck, onClick: () => showRole('seller'), active: role === 'seller' },
                    { title: t("ad-card-t-4"), value: summary?.admins ?? 0, icon: FileText, onClick: () => showRole('admin'), active: role === 'admin' },
                  ]}
                />

                <UsersPanel onNotice={setNotice} />
              </>
            )}
          </motion.div>
        </div>
      </div>
    </div>
  );
}
