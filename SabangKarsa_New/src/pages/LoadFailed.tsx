import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Footer } from "@/components/layouts/footer";
import { Navbar } from "@/components/layouts/navbar";
import "../i18n/i18n";

// For a read that failed for a passing reason (too many requests, server down, offline):
// the data still exists, so the visitor is asked to try again instead of being told it is gone.
export function LoadFailed({ onRetry, retrying }: { onRetry: () => void; retrying: boolean }) {
  const { t } = useTranslation();

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <section className="relative h-[48vh] min-h-[400px] overflow-hidden">
        <div className="absolute inset-0">
          <img src="/assets/destinasi/pantaiiboih.webp" alt="Destinasi Sabang" className="h-full w-full scale-110 object-cover" />
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/40 to-black/20"></div>
        <div className="absolute inset-0 bg-gradient-to-r from-black/30 via-transparent to-black/30"></div>

        <div className="relative z-10 flex h-full items-center justify-center px-4 text-center text-white">
          <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8 }} className="mx-auto max-w-4xl">
            <h1 className="mb-6 text-4xl font-bold md:text-6xl">{t("lf-title")}</h1>
            <p role="alert" className="mx-auto mb-8 max-w-2xl text-lg text-white/90 md:text-xl">
              {t("lf-message")}
            </p>
            <Button size="lg" className="bg-emerald-500 text-white hover:bg-emerald-600" disabled={retrying} onClick={onRetry}>
              {t(retrying ? "lf-retrying" : "lf-retry")}
            </Button>
          </motion.div>
        </div>
      </section>
      <Footer />
    </div>
  );
}
