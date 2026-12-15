import { useNavigate, useParams, Link } from "react-router-dom";
import { Phone, MapPin, Instagram, ArrowLeft, User } from "lucide-react";
import { Navbar } from "@/components/layouts/navbar";
import { Footer } from "@/components/layouts/footer";
import { useTranslation } from "react-i18next";
import { NotFound } from "@/pages/NotFound";
import { LoadFailed } from "@/pages/LoadFailed";
import { Transition } from "@/pages/TransitionPage";
import type { UserData } from "@/types/userData";
import "../../../i18n/i18n";
import { useQuery } from "@tanstack/react-query";
import { isMissing, readResponse } from "@/lib/http";
import { fetchListing } from "@/lib/listing";
import { isSignedIn } from "@/lib/session";
import { rupiah } from "@/lib/format";
import { useBookingClosed } from "@/hooks/usePaymentMethod";
import "./DetailTourGuidePage.css";

interface TourGuide {
  _id: string;
  name: string;
  no_hp: string;
  instagram: string;
  kataKata: string;
  wilayah: string;
  kontakDisembunyikan?: boolean;
  penyedia: {
    _id: string;
  }
  harga: number;
  foto: string;
  error: string;
}

export default function DetailTourGuidePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: guide = null, isPending: loading, error: loadError, refetch, isFetching } = useQuery({
    queryKey: ["listing", "tourguides", id],
    queryFn: () => fetchListing(`tourguides/${id}`).then(readResponse<TourGuide>),
  });
  const user = JSON.parse(localStorage.getItem("user") || "{}") as UserData;
  const signedIn = isSignedIn();
  const { t, i18n } = useTranslation();
  const bookingClosed = useBookingClosed();
  const isEn = i18n.language.toLowerCase().startsWith("en");

  if (loading) {
    return (
      <Transition message={t("dtg-loading")} onComplete={() => navigate(`/layanan/tour-guide/${id}`)} />
    );
  }

  // Busy or offline is not "not found": the listing is still there, so offer to try again.
  if (loadError && !isMissing(loadError)) {
    return <LoadFailed onRetry={() => void refetch()} retrying={isFetching} />;
  }

  if (!guide || guide.error) {
    return (
      <NotFound title="Data" message={t("dtg-not-found")} buttonText={t("back-btn")} buttonRoute="/layanan/tourguide" />
    );
  }

  const showContacts = signedIn && !guide.kontakDisembunyikan;

  return (
    <div className="tdp-page">
      <Navbar />

      {/* Hero Image */}
      <section className="tdp-hero">
        <img src={guide.foto} alt={guide.name} className="tdp-hero-img" />
        <div className="tdp-hero-overlay" />
        <div className="tdp-hero-content">
          <nav className="tdp-breadcrumb" aria-label="Breadcrumb">
            <Link to="/">{isEn ? "Home" : "Beranda"}</Link>
            <span>/</span>
            <Link to="/layanan/tourguide">{isEn ? "Local Guide" : "Pemandu Lokal"}</Link>
            <span>/</span>
            <span>{guide.name}</span>
          </nav>
          <h1 className="tdp-hero-title">{guide.name}</h1>
          <div className="tdp-hero-meta">
            <MapPin size={15} />
            <span>{guide.wilayah}</span>
          </div>
        </div>
      </section>

      {/* Detail Section */}
      <section className="tdp-detail-section">
        <div className="tdp-container">
          <div className="tdp-layout">
            {/* Main Info */}
            <div className="tdp-main">
              {/* Back link */}
              <Link to="/layanan/tourguide" className="tdp-back-link">
                <ArrowLeft size={16} />
                {isEn ? "Back to guides" : "Kembali ke pemandu"}
              </Link>

              {/* Description */}
              <div className="tdp-section-block">
                <h2 className="tdp-section-title">{t("dtg-detail")}</h2>
                <p className="tdp-text">{guide.kataKata}</p>
              </div>

            </div>

            {/* Sidebar */}
            <div className="tdp-sidebar">
              <div className="tdp-sidebar-card">

                <div className="tdp-sidebar-price">
                  <span className="tdp-sidebar-price-label">{t("dtg-price")}</span>
                  <div className="tdp-sidebar-price-amount">
                    {rupiah(guide.harga)}
                  </div>
                </div>

                <div className="tdp-sidebar-info">
                  <User size={18} />
                  <span>{guide.name}</span>
                </div>
                
                <div className="tdp-sidebar-info">
                  <MapPin size={18} />
                  <span>{guide.wilayah}</span>
                </div>

                <div className="tdp-sidebar-contacts">
                  <div className="tdp-sidebar-info">
                    <Phone size={16} />
                    {showContacts ? (
                      <a href={`tel:${guide.no_hp}`} className="tdp-contact-link">
                        {guide.no_hp || (isEn ? "No phone" : "Tidak ada nomor")}
                      </a>
                    ) : (
                      <span>08**********</span>
                    )}
                  </div>
                  
                  <div className="tdp-sidebar-info">
                    <Instagram size={16} />
                    {guide.instagram ? (
                      <a href={`https://instagram.com/${guide.instagram.replace('@', '')}`} target="_blank" rel="noopener noreferrer" className="tdp-contact-link">
                        {guide.instagram}
                      </a>
                    ) : (
                      <span>-</span>
                    )}
                  </div>
                </div>

                {bookingClosed && (
                  <p role="status" className="mb-2 text-sm font-medium text-amber-800 dark:text-amber-300">
                    {t("bk-closed-title")}
                  </p>
                )}
                <button
                  disabled={bookingClosed || user.role !== "buyer" || guide.penyedia._id === user.id}
                  className="tdp-book-btn"
                  onClick={() => navigate(`/tourguide/${guide._id}/booking`)}
                >
                  {t("dtg-book-btn")}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
