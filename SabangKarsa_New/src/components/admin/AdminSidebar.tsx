import { useNavigate, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  LayoutDashboard,
  UserCheck,
  Wallet,
  Receipt,
  CreditCard,
  LogOut,
  ChevronLeft,
  ArrowLeft,
  ChevronRight
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ThemeToggle } from '@/components/theme-toogle';
import { useTranslation } from "react-i18next";
import "../../i18n/i18n"
import { signOut } from "@/lib/session";
import { useAdminSummary } from "@/lib/admin";

interface AdminSidebarProps {
  isCollapsed: boolean;
  setIsCollapsed: (collapsed: boolean) => void;
}

export function AdminSidebar({ isCollapsed, setIsCollapsed }: AdminSidebarProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const { data: summary } = useAdminSummary();
  const activeTab = new URLSearchParams(location.search).get('tab') || 'dashboard';

  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, path: '/admin/dashboard' },
    {
      id: 'verifikasi',
      label: t("ad-menu-verif"),
      icon: UserCheck,
      path: '/admin/dashboard?tab=verifikasi',
      count: summary?.pendingVerifications,
    },
    {
      id: 'transaksi',
      label: t("tx-menu"),
      icon: Receipt,
      path: '/admin/dashboard?tab=transaksi',
      count: summary?.pendingQris,
    },
    {
      id: 'pembayaran',
      label: t("ad-menu-payments"),
      icon: Wallet,
      path: '/admin/dashboard?tab=pembayaran',
      count: summary?.flaggedPayments,
    },
    {
      id: 'metode',
      label: t("ad-menu-method"),
      icon: CreditCard,
      path: '/admin/dashboard?tab=metode',
    },
  ];

  const handleLogout = async () => {
    await signOut();
    navigate('/', {replace: true});
  };

  return (
    <motion.div
      initial={false}
      animate={{ width: isCollapsed ? 80 : 280 }}
      className="h-screen flex-shrink-0 bg-admin-card border-r border-admin flex flex-col"
    >
      {/* Header */}
      <div className="p-3 border-b border-admin">
        <div className="flex items-center justify-between">
          {!isCollapsed && (
            <div className="flex items-center gap-3">
              <div className="w-13 h-13">
                <img 
                  src="/assets/images/SabangKarsa.png" 
                  alt="SabangKarsa Logo" 
                  className="w-full h-full object-contain"
                />
              </div>
              <div>
                <h2 className="text-lg font-bold text-admin">
                  {t("admin-sb-header")}
                </h2>
                <p className="text-xs text-admin-muted">
                  {t("admin-sb-p")}
                </p>
              </div>
            </div>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="p-2"
          >
            {isCollapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </Button>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-3">
        <div className="space-y-1">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.path)}
                aria-current={isActive ? 'page' : undefined}
                title={item.label}
                className={`ring-admin relative flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors ${
                  isActive ? 'bg-admin-accent-soft font-semibold text-admin-accent' : 'font-medium text-admin-muted hover:bg-admin hover:text-admin'
                }`}
              >
                {isActive && <span aria-hidden className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-admin-accent" />}
                <Icon className="h-5 w-5 flex-shrink-0" />
                {!isCollapsed && <span>{item.label}</span>}
                {!!item.count && (
                  <span
                    className={`min-w-5 rounded-full bg-amber-300 px-1.5 text-center text-xs font-bold leading-5 text-amber-950 ${
                      isCollapsed ? 'absolute right-1 top-1' : 'ml-auto'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Footer */}
      <div className="p-3 border-t border-admin space-y-3">
        {!isCollapsed && (
          <div className="flex items-center justify-between">
            <span className="text-sm text-admin-muted">
              {t("admin-sb-theme")}
            </span>
            <ThemeToggle />
          </div>
        )}

        <Button
          variant="ghost"
          onClick={() => navigate("/", { replace: true })}
          className="w-full justify-start gap-3 text-admin-muted hover:bg-admin hover:text-admin"
        >
          <ArrowLeft className="w-5 h-5 flex-shrink-0" />
          {!isCollapsed && <span>{t("back-btn")}</span>}
        </Button>
        
        <Button
          variant="ghost"
          onClick={handleLogout}
          className="w-full justify-start gap-3 text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-900/20"
        >
          <LogOut className="w-5 h-5 flex-shrink-0" />
          {!isCollapsed && <span>{t("admin-sb-exit")}</span>}
        </Button>
      </div>
    </motion.div>
  );
}
