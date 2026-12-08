import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, Car, Home, User, Calendar, MapPin, CreditCard, Package} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ThemeToggle } from '@/components/theme-toogle';
import { Footer } from '@/components/layouts/footer';
import { useNavigate } from 'react-router-dom';
import type { UserData } from '@/types/userData';
import { useTranslation } from "react-i18next";
import "../../../i18n/i18n";
import { API_URL } from "@/lib/api";

interface User {
  _id: string;
  name: string;
  email: string;
}

interface BookingRental {
  _id: string;
  user: User | string;
  tanggalMulai: string;
  tanggalSelesai: string;
  totalHarga: number;
  status_pembayaran: string;
}

interface BookingPenginapan {
  _id: string;
  user: User | string;
  check_in_date: string;
  check_out_date: string;
  jumlah_kamar: number;
  total_harga: number;
  status_pembayaran: string;
}

interface BookingTourGuide {
  _id: string;
  user: User | string;
  tanggalMulai: string;
  tanggalSelesai: string;
  lokasiJemput: string;
  totalHarga: number;
  status_pembayaran: string;
}

export default function PemesananPage() {
  const navigate = useNavigate();
  const userData: UserData = JSON.parse(localStorage.getItem("user") || "{}");
  const { t } = useTranslation();

  if (!userData.id || userData.role !== "seller") {
    navigate(-1);
  }

  const [rentalBookings, setRentalBookings] = useState<BookingRental[]>([]);
  const [penginapanBookings, setPenginapanBookings] = useState<BookingPenginapan[]>([]);
  const [tourGuideBookings, setTourGuideBookings] = useState<BookingTourGuide[]>([]);
  const [activeTab, setActiveTab] = useState<'rental' | 'penginapan' | 'tourguide'>('rental');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!userData.id) {
      setError(t("usrbook-err-msg-1"));
      setLoading(false);
      return;
    }

    const fetchData = async () => {
      setLoading(true);
      setError(null);
      try {
        const [rentalRes, penginapanRes, tourguideRes] = await Promise.all([
          fetch(`${API_URL}/booking/rental/seller`, { credentials: "include" })
            .then((r) => r.json())
            .then((data) => {
              const dataArr = data.data;
              return Array.isArray(dataArr) ? dataArr : []
            }),

          fetch(`${API_URL}/booking/penginapan/seller`, { credentials: "include" })
            .then((r) => r.json())
            .then((data) => {
              const dataArr = data.data;
              return Array.isArray(dataArr) ? dataArr : []
            }),

          fetch(`${API_URL}/booking/tour-guide/seller`, { credentials: "include" })
            .then((r) => r.json())
            .then((data) => {
              const dataArr = data.data;
              return Array.isArray(dataArr) ? dataArr : []
            }),
        ]);

        setRentalBookings(rentalRes);
        setPenginapanBookings(penginapanRes);
        setTourGuideBookings(tourguideRes);
      } catch (error) {
        console.error(t("usrbook-err-msg-2"), error);
        setError(t("usrbook-err-msg-3"));
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [userData.id, t]);

  const getStatusColor = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'paid':
      case 'settlement':
      case 'capture':
        return 'bg-emerald-500 text-white shadow-md';
      case 'pending':
        return 'bg-amber-500 text-white shadow-md';
      case 'expire':
      case 'cancel':
      case 'deny':
      case 'failed':
      case 'cancelled':
        return 'bg-red-500 text-white shadow-md';
      default:
        return 'bg-gray-500 text-white shadow-md';
    }
  };

  const getStatusText = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'paid':
      case 'settlement':
      case 'capture':
        return t("usrbook-status-1");
      case 'pending':
        return t("usrbook-status-2");
      case 'expire':
        return t("usrbook-status-3");
      case 'cancel':
      case 'cancelled':
        return t("usrbook-status-4");
      case 'deny':
        return t("usrbook-status-5");
      case 'failed':
        return t("usrbook-status-7");
      default:
        return status || t("usrbook-status-6");
    }
  };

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
              <h1 className="text-2xl font-bold text-foreground">{t("usrbook-header")}</h1>
              <p className="text-muted-foreground">{t("usrbook-line")}</p>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-8">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
          {loading ? (
            <div className="text-center py-12">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-500 mx-auto mb-4"></div>
              <p className="text-muted-foreground">{t("usrbook-loading")}</p>
            </div>
          ) : error ? (
            <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4">
              <p className="text-red-600 dark:text-red-400">{error}</p>
            </div>
          ) : (
            <>
              {/* Tab Navigation */}
              <div className="bg-card rounded-lg border border-border p-6">
                <div className="flex items-center gap-3 mb-6">
                  <div className="p-3 bg-emerald-500 rounded-lg shadow-md">
                    <Package className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold text-foreground">{t("usrbook-cat-h")}</h2>
                    <p className="text-sm text-muted-foreground">{t("usrbook-cat-p")}</p>
                  </div>
                </div>
                
                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={() => setActiveTab('rental')}
                    className={`flex items-center gap-2 px-4 py-3 rounded-lg font-medium transition-all ${
                      activeTab === 'rental'
                        ? 'bg-emerald-500 text-white shadow-lg'
                        : 'bg-muted text-muted-foreground hover:bg-emerald-50 hover:text-emerald-600 dark:hover:bg-emerald-900/20'
                    }`}
                  >
                    <Car className="w-4 h-4" />
                    {t("usrbook-rental-btn")}
                  </button>
                  <button
                    onClick={() => setActiveTab('penginapan')}
                    className={`flex items-center gap-2 px-4 py-3 rounded-lg font-medium transition-all ${
                      activeTab === 'penginapan'
                        ? 'bg-emerald-500 text-white shadow-lg'
                        : 'bg-muted text-muted-foreground hover:bg-emerald-50 hover:text-emerald-600 dark:hover:bg-emerald-900/20'
                    }`}
                  >
                    <Home className="w-4 h-4" />
                    {t("usrbook-acc-btn")}
                  </button>
                  <button
                    onClick={() => setActiveTab('tourguide')}
                    className={`flex items-center gap-2 px-4 py-3 rounded-lg font-medium transition-all ${
                      activeTab === 'tourguide'
                        ? 'bg-emerald-500 text-white shadow-lg'
                        : 'bg-muted text-muted-foreground hover:bg-emerald-50 hover:text-emerald-600 dark:hover:bg-emerald-900/20'
                    }`}
                  >
                    <User className="w-4 h-4" />
                    {t("usrbook-tg-btn")}
                  </button>
                </div>
              </div>

              {/* Rental Bookings */}
              {activeTab === 'rental' && (
                <div className="space-y-4">
                  <h3 className="text-xl font-semibold text-foreground flex items-center gap-2">
                    <Car className="w-5 h-5 text-emerald-700" />
                    {t("usrbook-rental-book-h")}
                  </h3>
                  {rentalBookings.length === 0 ? (
                    <div className="text-center py-12 bg-card rounded-lg border border-border">
                      <Car className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                      <p className="text-muted-foreground">{t("usrbook-rental-book-p")}</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      {rentalBookings.map((booking) => (
                        <motion.div
                          key={booking._id}
                          initial={{ opacity: 0, scale: 0.95 }}
                          animate={{ opacity: 1, scale: 1 }}
                          className="bg-card rounded-lg border border-border p-6 hover:shadow-lg transition-shadow"
                        >
                          <div className="flex items-start justify-between mb-4">
                            <div className="flex items-center gap-3">
                              <div className="p-3 bg-emerald-500 rounded-lg shadow-md">
                                <Car className="w-5 h-5 text-white" />
                              </div>
                              <div>
                                <h4 className="font-semibold text-foreground">{t("usrbook-rental-ch-h")}</h4>
                                <p className="text-sm text-muted-foreground">{t("usrbook-rental-ch-p")}</p>
                              </div>
                            </div>
                            <span className={`px-3 py-1 rounded-full text-xs font-medium ${getStatusColor(booking.status_pembayaran)}`}>
                              {getStatusText(booking.status_pembayaran)}
                            </span>
                          </div>
                          
                          <div className="space-y-3">
                            <div className="flex items-center gap-2 text-sm">
                              <User className="w-4 h-4 text-muted-foreground" />
                              <span className="text-muted-foreground">{t("usrbook-rental-usr")}</span>
                              <span className="text-foreground">
                                {typeof booking.user === 'string' ? booking.user : `${booking.user.name} (${booking.user.email})`}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-sm">
                              <Calendar className="w-4 h-4 text-muted-foreground" />
                              <span className="text-muted-foreground">{t("usrbook-rental-periode")}</span>
                              <span className="text-foreground">
                                {new Date(booking.tanggalMulai).toLocaleDateString()} - {new Date(booking.tanggalSelesai).toLocaleDateString()}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-sm">
                              <CreditCard className="w-4 h-4 text-muted-foreground" />
                              <span className="text-muted-foreground">{t("usrbook-rental-total")}</span>
                              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                                Rp {booking.totalHarga.toLocaleString()}
                              </span>
                            </div>
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Penginapan Bookings */}
              {activeTab === 'penginapan' && (
                <div className="space-y-4">
                  <h3 className="text-xl font-semibold text-foreground flex items-center gap-2">
                    <Home className="w-5 h-5 text-emerald-600" />
                    {t("usrbook-acc-book-h")}
                  </h3>
                  {penginapanBookings.length === 0 ? (
                    <div className="text-center py-12 bg-card rounded-lg border border-border">
                      <Home className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                      <p className="text-muted-foreground">{t("usrbook-acc-book-p")}</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      {penginapanBookings.map((booking) => (
                        <motion.div
                          key={booking._id}
                          initial={{ opacity: 0, scale: 0.95 }}
                          animate={{ opacity: 1, scale: 1 }}
                          className="bg-card rounded-lg border border-border p-6 hover:shadow-lg transition-shadow"
                        >
                          <div className="flex items-start justify-between mb-4">
                            <div className="flex items-center gap-3">
                              <div className="p-3 bg-emerald-500 rounded-lg shadow-md">
                                <Home className="w-5 h-5 text-white" />
                              </div>
                              <div>
                                <h4 className="font-semibold text-foreground">{t("usrbook-acc-ch-h")}</h4>
                                <p className="text-sm text-muted-foreground">{t("usrbook-acc-ch-p")}</p>
                              </div>
                            </div>
                            <span className={`px-3 py-1 rounded-full text-xs font-medium ${getStatusColor(booking.status_pembayaran)}`}>
                              {getStatusText(booking.status_pembayaran)}
                            </span>
                          </div>
                          
                          <div className="space-y-3">
                            <div className="flex items-center gap-2 text-sm">
                              <User className="w-4 h-4 text-muted-foreground" />
                              <span className="text-muted-foreground">{t("usrbook-acc-usr")}</span>
                              <span className="text-foreground">
                                {typeof booking.user === 'string' ? booking.user : `${booking.user.name} (${booking.user.email})`}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-sm">
                              <Calendar className="w-4 h-4 text-muted-foreground" />
                              <span className="text-muted-foreground">{t("usrbook-acc-cin")}</span>
                              <span className="text-foreground">{new Date(booking.check_in_date).toLocaleDateString()}</span>
                            </div>
                            <div className="flex items-center gap-2 text-sm">
                              <Calendar className="w-4 h-4 text-muted-foreground" />
                              <span className="text-muted-foreground">{t("usrbook-acc-cout")}</span>
                              <span className="text-foreground">{new Date(booking.check_out_date).toLocaleDateString()}</span>
                            </div>
                            <div className="flex items-center gap-2 text-sm">
                              <Home className="w-4 h-4 text-muted-foreground" />
                              <span className="text-muted-foreground">{t("usrbook-acc-room")}</span>
                              <span className="text-foreground">{booking.jumlah_kamar} {t("usrbook-acc-room-w")}</span>
                            </div>
                            <div className="flex items-center gap-2 text-sm">
                              <CreditCard className="w-4 h-4 text-muted-foreground" />
                              <span className="text-muted-foreground">{t("usrbook-acc-total")}</span>
                              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                                Rp {booking.total_harga.toLocaleString()}
                              </span>
                            </div>
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Tour Guide Bookings */}
              {activeTab === 'tourguide' && (
                <div className="space-y-4">
                  <h3 className="text-xl font-semibold text-foreground flex items-center gap-2">
                    <User className="w-5 h-5 text-emerald-700" />
                    {t("usrbook-tg-book-h")}
                  </h3>
                  {tourGuideBookings.length === 0 ? (
                    <div className="text-center py-12 bg-card rounded-lg border border-border">
                      <User className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                      <p className="text-muted-foreground">{t("usrbook-tg-book-p")}</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      {tourGuideBookings.map((booking) => (
                        <motion.div
                          key={booking._id}
                          initial={{ opacity: 0, scale: 0.95 }}
                          animate={{ opacity: 1, scale: 1 }}
                          className="bg-card rounded-lg border border-border p-6 hover:shadow-lg transition-shadow"
                        >
                          <div className="flex items-start justify-between mb-4">
                            <div className="flex items-center gap-3">
                              <div className="p-3 bg-emerald-500 rounded-lg shadow-md">
                                <User className="w-5 h-5 text-white" />
                              </div>
                              <div>
                                <h4 className="font-semibold text-foreground">{t("usrbook-tg-ch-h")}</h4>
                                <p className="text-sm text-muted-foreground">{t("usrbook-tg-ch-p")}</p>
                              </div>
                            </div>
                            <span className={`px-3 py-1 rounded-full text-xs font-medium ${getStatusColor(booking.status_pembayaran)}`}>
                              {getStatusText(booking.status_pembayaran)}
                            </span>
                          </div>
                          
                          <div className="space-y-3">
                            <div className="flex items-center gap-2 text-sm">
                              <User className="w-4 h-4 text-muted-foreground" />
                              <span className="text-muted-foreground">{t("usrbook-tg-usr")}</span>
                              <span className="text-foreground">
                                {typeof booking.user === 'string' ? booking.user : `${booking.user.name} (${booking.user.email})`}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-sm">
                              <Calendar className="w-4 h-4 text-muted-foreground" />
                              <span className="text-muted-foreground">{t("usrbook-tg-periode")}</span>
                              <span className="text-foreground">
                                {new Date(booking.tanggalMulai).toLocaleDateString()} - {new Date(booking.tanggalSelesai).toLocaleDateString()}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-sm">
                              <MapPin className="w-4 h-4 text-muted-foreground" />
                              <span className="text-muted-foreground">{t("usrbook-tg-loc")}</span>
                              <span className="text-foreground">{booking.lokasiJemput}</span>
                            </div>
                            <div className="flex items-center gap-2 text-sm">
                              <CreditCard className="w-4 h-4 text-muted-foreground" />
                              <span className="text-muted-foreground">{t("usrbook-tg-total")}</span>
                              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                                Rp {booking.totalHarga.toLocaleString()}
                              </span>
                            </div>
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </motion.div>
      </div>

      <Footer />
    </div>
  );
}
