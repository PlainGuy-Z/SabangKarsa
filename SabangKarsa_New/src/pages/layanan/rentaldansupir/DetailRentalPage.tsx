import { useParams, useNavigate, Link } from "react-router-dom";
import { CarFront, Phone, ArrowLeft, Shield } from "lucide-react";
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
import "./DetailRentalPage.css";

interface Rental {
  _id: string;
  name: string;
  type: string;
  harga: number;
  deskripsi: string;
  gambar: string;
  kontakDisembunyikan?: boolean;
  penyedia: {
    _id: string;
  }
  namaPenyedia: string;
  no_telepon: string;
  error: string;
}

export default function DetailRentalPage() {
  const { id } = useParams<{ id: string }>();
  const { data: rental = null, isPending: loading, error: loadError, refetch, isFetching } = useQuery({
    queryKey: ["listing", "rental", id],
    queryFn: () => fetchListing(`rental/${id}`).then(readResponse<Rental>),
  });
  const user = JSON.parse(localStorage.getItem("user") || "{}") as UserData;
  const signedIn = isSignedIn();
  const { t, i18n } = useTranslation();
  const bookingClosed = useBookingClosed();
  const isEn = i18n.language.toLowerCase().startsWith("en");
  const navigate = useNavigate();

  if (loading) {
    return (
      <Transition message={t("dr-loading")} onComplete={() => navigate(`/layanan/rental/${id}`)} />
    );
  }

  // Busy or offline is not "not found": the listing is still there, so offer to try again.
  if (loadError && !isMissing(loadError)) {
    return <LoadFailed onRetry={() => void refetch()} retrying={isFetching} />;
  }

  if (!rental || rental.error) {
    return (
      <NotFound title="Data" message={t("dr-not-found")} buttonText={t("back-btn")} buttonRoute="/layanan/rental" />
    );
  }

  const showContacts = signedIn && !rental.kontakDisembunyikan;

  return (
    <div className="rdp-page">
      <Navbar />

      {/* Hero Image */}
      <section className="rdp-hero">
        <img
          src={rental.gambar}
          alt={rental.name}
          className="rdp-hero-img"
        />
        <div className="rdp-hero-overlay" />
        <div className="rdp-hero-content">
          <nav className="rdp-breadcrumb" aria-label="Breadcrumb">
            <Link to="/">{isEn ? "Home" : "Beranda"}</Link>
            <span>/</span>
            <Link to="/layanan/rental">{isEn ? "Vehicle Rental" : "Rental Kendaraan"}</Link>
            <span>/</span>
            <span>{rental.name}</span>
          </nav>
          <h1 className="rdp-hero-title">{rental.name}</h1>
          <div className="rdp-hero-meta">
            <CarFront size={15} />
            <span>{rental.type} · {t("dr-provider")}: {rental.namaPenyedia}</span>
          </div>
        </div>
      </section>

      {/* Detail Section */}
      <section className="rdp-detail-section">
        <div className="rdp-container">
          <div className="rdp-layout">
            {/* Main Info */}
            <div className="rdp-main">
              {/* Back link */}
              <Link to="/layanan/rental" className="rdp-back-link">
                <ArrowLeft size={16} />
                {isEn ? "Back to vehicles" : "Kembali ke kendaraan"}
              </Link>

              {/* Description */}
              <div className="rdp-section-block">
                <h2 className="rdp-section-title">{t("dr-desc")}</h2>
                <p className="rdp-text">{rental.deskripsi}</p>
              </div>

            </div>

            {/* Sidebar */}
            <div className="rdp-sidebar">
              <div className="rdp-sidebar-card">

                <div className="rdp-sidebar-price">
                  <span className="rdp-sidebar-price-label">{t("dr-price")}</span>
                  <div className="rdp-sidebar-price-amount">
                    {rupiah(rental.harga)} <span className="text-sm font-normal text-muted-foreground dark:text-gray-400">/ {t("dr-day")}</span>
                  </div>
                </div>

                <div className="rdp-sidebar-info">
                  <CarFront size={18} />
                  <span>{rental.type}</span>
                </div>
                
                <div className="rdp-sidebar-info">
                  <Shield size={18} />
                  <span>{rental.namaPenyedia}</span>
                </div>

                <div className="rdp-sidebar-contacts">
                  <div className="rdp-sidebar-info">
                    <Phone size={16} />
                    {showContacts ? (
                      <a href={`tel:${rental.no_telepon}`} className="rdp-contact-link">
                        {rental.no_telepon || (isEn ? "No phone" : "Tidak ada nomor")}
                      </a>
                    ) : (
                      <span>08**********</span>
                    )}
                  </div>
                </div>

                {bookingClosed && (
                  <p role="status" className="mb-2 text-sm font-medium text-amber-800 dark:text-amber-300">
                    {t("bk-closed-title")}
                  </p>
                )}
                <button
                  disabled={bookingClosed || user.role !== "buyer" || rental.penyedia._id === user.id}
                  className="rdp-book-btn"
                  onClick={() => window.location.href = `/rental/${rental._id}/booking`}
                >
                  {t("dr-book-btn")}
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
