import { motion } from 'framer-motion';
import { ArrowLeft, Car, Home, User, Calendar, MapPin, CreditCard, Package } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ThemeToggle } from '@/components/theme-toogle';
import { Footer } from '@/components/layouts/footer';
import { useNavigate } from 'react-router-dom';
import type { UserData } from '@/types/userData';
import { useTranslation } from "react-i18next";
import "../../../i18n/i18n";
import { Pagination } from "@/components/Pagination";
import { PaymentResult } from "@/components/PaymentResult";
import { ORDER_STATUSES, useOrders } from "@/hooks/useOrders";
import { QrisOrderLink, type QrisOrder } from "@/components/QrisOrderLink";
import { formatDay, rupiah } from "@/lib/format";
import { expiredAtIpaymu } from "@/lib/qris";

// Interfaces
interface ResItem {
  _id: string;
  nama: string;
  name: string;
}

interface BookingRental extends QrisOrder {
  _id: string;
  rental: string | ResItem;
  tanggalMulai: string;
  tanggalSelesai: string;
  totalHarga: number;
  status_pembayaran: string;
}

interface BookingPenginapan extends QrisOrder {
  _id: string;
  penginapan: string | ResItem;
  check_in_date: string;
  check_out_date: string;
  jumlah_kamar: number;
  total_harga: number;
  status_pembayaran: string;
}

interface BookingTourGuide extends QrisOrder {
  _id: string;
  tourGuide: string | ResItem;
  tanggalMulai: string;
  tanggalSelesai: string;
  lokasiJemput: string;
  totalHarga: number;
  status_pembayaran: string;
}

export default function PesananPage() {
  const navigate = useNavigate();
  const userData: UserData = JSON.parse(localStorage.getItem("user") || "{}");
  const { t, i18n } = useTranslation();
  
  if (!userData.id || userData.role !== "buyer") {
    navigate(-1);
  }

  const { activeTab, setActiveTab, status, setStatus, orders, setPage, setLimit } = useOrders(
    "buyer",
    { rental: "booking/rental/me", penginapan: "booking/penginapan", tourguide: "booking/tour-guide/me" },
    !!userData.id
  );
  // Hanya tab yang terbuka yang dirender, jadi ketiganya membaca halaman yang sama.
  const rows = orders.data?.data ?? [];
  const rentalBookings = rows as BookingRental[];
  const penginapanBookings = rows as BookingPenginapan[];
  const tourGuideBookings = rows as BookingTourGuide[];
  const failure = !userData.id ? t("book-err-msg-1") : orders.isError ? t("book-err-msg-3") : null;

  // helper function
  const renderItemName = (item: string | { nama: string; name: string } | null) =>
    typeof item === 'string' ? item : item?.nama || item?.name || '-';

  const getStatusColor = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'paid':
      case 'settlement':
      case 'capture':
        return 'bg-emerald-500 text-white shadow-md';
      case 'pending':
        return 'bg-amber-700 text-white shadow-md';
      case 'expire':
      case 'cancel':
      case 'deny':
      case 'failed':
      case 'cancelled':
        return 'bg-red-700 text-white shadow-md';
      default:
        return 'bg-gray-600 text-white shadow-md';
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

  // A QRIS order that is still unpaid says where it stands with the admin.
  const orderText = (order: QrisOrder) => {
    if (order.metode_bayar === "qris" && order.status_pembayaran === "pending") {
      if (order.qris?.status === "menunggu") return t("qr-waiting");
      if (order.qris?.status === "ditolak") return t("qr-rejected");
    }
    if (expiredAtIpaymu(order)) return getStatusText("expire");
    return getStatusText(order.status_pembayaran);
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="bg-card bg-emerald-500 text-white dark:text-white">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="sm" onClick={() => navigate(-1)} className="flex items-center gap-2">
              <ArrowLeft className="w-4 h-4" /> {t("book-back-btn")}
            </Button>
            <div>
              <h1 className="text-2xl font-bold">{t("book-header")}</h1>
              <p>{t("book-line")}</p>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-8">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
            <>
              <PaymentResult />
              {/* Tab Navigation */}
              <div className="bg-card rounded-lg border border-border p-6">
                <div className="flex items-center gap-3 mb-6">
                  <div className="p-3 bg-emerald-500 rounded-lg shadow-md">
                    <Package className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold text-foreground">{t("book-cat-h")}</h2>
                    <p className="text-sm text-muted-foreground">{t("book-cat-p")}</p>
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
                    {t("book-rental-btn")}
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
                    {t("book-acc-btn")}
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
                    {t("book-tg-btn")}
                  </button>
                  <label className="ml-auto flex items-center gap-2 text-sm text-muted-foreground">
                    {t("filter-status-label")}
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                      className="h-11 rounded-lg border border-border bg-card px-3 text-foreground"
                    >
                      <option value="">{t("filter-status-all")}</option>
                      {ORDER_STATUSES.map((value) => (
                        <option key={value} value={value}>{getStatusText(value)}</option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              {failure ? (
                <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4">
                  <p className="text-red-600 dark:text-red-400">{failure}</p>
                </div>
              ) : orders.isPending ? (
                <div className="text-center py-12">
                  <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-500 mx-auto mb-4"></div>
                  <p className="text-muted-foreground">{t("book-loading")}</p>
                </div>
              ) : (
                <>
              {/* Rental Bookings */}
              {activeTab === 'rental' && (
                <div className="space-y-4">
                  <h3 className="text-xl font-semibold text-foreground flex items-center gap-2">
                    <Car className="w-5 h-5 text-emerald-700" />
                    {t("book-rental-h")}
                  </h3>
                  {rentalBookings.length === 0 ? (
                    <div className="text-center py-12 bg-card rounded-lg border border-border">
                      <Car className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                      <p className="text-muted-foreground">{status ? t("filter-no-match") : t("book-rental-p")}</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-2 items-start gap-6">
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
                                <h4 className="font-semibold text-foreground">{renderItemName(booking.rental)}</h4>
                                <p className="text-sm text-muted-foreground">{t("book-rental-ch-p")}</p>
                              </div>
                            </div>
                            <span className={`px-3 py-1 rounded-full text-xs font-medium ${getStatusColor(booking.status_pembayaran)}`}>
                              {orderText(booking)}
                            </span>
                          </div>
                          
                          <div className="space-y-3">
                            <div className="flex items-center gap-2 text-sm">
                              <Calendar className="w-4 h-4 text-muted-foreground" />
                              <span className="text-muted-foreground">{t("book-rental-periode")}</span>
                              <span className="text-foreground">
                                {formatDay(booking.tanggalMulai, i18n.language)} - {formatDay(booking.tanggalSelesai, i18n.language)}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-sm">
                              <CreditCard className="w-4 h-4 text-muted-foreground" />
                              <span className="text-muted-foreground">{t("book-rental-total")}</span>
                              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                {rupiah(booking.totalHarga)}
                              </span>
                            </div>
                          </div>
                          <QrisOrderLink kind="rental" order={booking} />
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
                    <Home className="w-5 h-5 text-emerald-700" />
                    {t("book-acc-h")}
                  </h3>
                  {penginapanBookings.length === 0 ? (
                    <div className="text-center py-12 bg-card rounded-lg border border-border">
                      <Home className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                      <p className="text-muted-foreground">{status ? t("filter-no-match") : t("book-acc-p")}</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-2 items-start gap-6">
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
                                <h4 className="font-semibold text-foreground">{renderItemName(booking.penginapan)}</h4>
                                <p className="text-sm text-muted-foreground">{t("book-acc-ch-p")}</p>
                              </div>
                            </div>
                            <span className={`px-3 py-1 rounded-full text-xs font-medium ${getStatusColor(booking.status_pembayaran)}`}>
                              {orderText(booking)}
                            </span>
                          </div>
                          
                          <div className="space-y-3">
                            <div className="flex items-center gap-2 text-sm">
                              <Calendar className="w-4 h-4 text-muted-foreground" />
                              <span className="text-muted-foreground">{t("book-acc-cin")}</span>
                              <span className="text-foreground">{formatDay(booking.check_in_date, i18n.language)}</span>
                            </div>
                            <div className="flex items-center gap-2 text-sm">
                              <Calendar className="w-4 h-4 text-muted-foreground" />
                              <span className="text-muted-foreground">{t("book-acc-cout")}</span>
                              <span className="text-foreground">{formatDay(booking.check_out_date, i18n.language)}</span>
                            </div>
                            <div className="flex items-center gap-2 text-sm">
                              <Home className="w-4 h-4 text-muted-foreground" />
                              <span className="text-muted-foreground">{t("book-acc-room")}</span>
                              <span className="text-foreground">{booking.jumlah_kamar} {t("book-acc-room-w")}</span>
                            </div>
                            <div className="flex items-center gap-2 text-sm">
                              <CreditCard className="w-4 h-4 text-muted-foreground" />
                              <span className="text-muted-foreground">{t("book-acc-total")}</span>
                              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                {rupiah(booking.total_harga)}
                              </span>
                            </div>
                          </div>
                          <QrisOrderLink kind="penginapan" order={booking} />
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
                    {t("book-tg-h")}
                  </h3>
                  {tourGuideBookings.length === 0 ? (
                    <div className="text-center py-12 bg-card rounded-lg border border-border">
                      <User className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                      <p className="text-muted-foreground">{status ? t("filter-no-match") : t("book-tg-p")}</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-2 items-start gap-6">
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
                                <h4 className="font-semibold text-foreground">{renderItemName(booking.tourGuide)}</h4>
                                <p className="text-sm text-muted-foreground">{t("book-tg-ch-p")}</p>
                              </div>
                            </div>
                            <span className={`px-3 py-1 rounded-full text-xs font-medium ${getStatusColor(booking.status_pembayaran)}`}>
                              {orderText(booking)}
                            </span>
                          </div>
                          
                          <div className="space-y-3">
                            <div className="flex items-center gap-2 text-sm">
                              <Calendar className="w-4 h-4 text-muted-foreground" />
                              <span className="text-muted-foreground">{t("book-tg-periode")}</span>
                              <span className="text-foreground">
                                {formatDay(booking.tanggalMulai, i18n.language)} - {formatDay(booking.tanggalSelesai, i18n.language)}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-sm">
                              <MapPin className="w-4 h-4 text-muted-foreground" />
                              <span className="text-muted-foreground">{t("book-tg-loc")}</span>
                              <span className="text-foreground">{booking.lokasiJemput}</span>
                            </div>
                            <div className="flex items-center gap-2 text-sm">
                              <CreditCard className="w-4 h-4 text-muted-foreground" />
                              <span className="text-muted-foreground">{t("book-tg-total")}</span>
                              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                {rupiah(booking.totalHarga)}
                              </span>
                            </div>
                          </div>
                          <QrisOrderLink kind="tourGuide" order={booking} />
                        </motion.div>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {orders.data && <Pagination {...orders.data} onPage={setPage} onLimit={setLimit} />}
                </>
              )}
            </>
        </motion.div>
      </div>

      <Footer />
    </div>
  );
}
