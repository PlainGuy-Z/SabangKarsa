import { motion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ThemeToggle } from '@/components/theme-toogle';
import { Footer } from '@/components/layouts/footer';
import { useNavigate } from 'react-router-dom';
import type { UserData } from '@/types/userData';
import { useTranslation } from "react-i18next";
import { TransactionTable } from '@/components/admin/TransactionTable';
import "../../../i18n/i18n";

// Orders for the seller's own listings, shown as the same transaction list the admin uses.
export default function PemesananPage() {
  const navigate = useNavigate();
  const userData: UserData = JSON.parse(localStorage.getItem("user") || "{}");
  const { t } = useTranslation();

  if (!userData.id || userData.role !== "seller") {
    navigate(-1);
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="bg-card bg-emerald-500 text-white dark:text-white">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="sm" onClick={() => navigate(-1)} className="flex items-center gap-2">
              <ArrowLeft className="w-4 h-4" /> {t("usrbook-back-btn")}
            </Button>
            <div>
              <h1 className="text-2xl font-bold">{t("usrbook-header")}</h1>
              <p>{t("usrbook-line")}</p>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-8">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <TransactionTable scope="seller" />
        </motion.div>
      </div>

      <Footer />
    </div>
  );
}
