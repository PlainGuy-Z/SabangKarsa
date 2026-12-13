import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { ThemeProvider } from "./components/theme/theme-provider";
import { HomePage } from "./pages/HomePage";
import { PageTransitionWrapper } from "./components/transitions/PageTransitionWrapper";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { restoreSession } from "./lib/session";
import { useEffect, Suspense } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./lib/queryClient";
import { lazyPage } from "./lib/lazyPage";

// Beranda dimuat langsung; halaman lain diambil saat dibuka.
const LoginPage = lazyPage(() => import("./pages/auth/LoginPage"), (m) => m.LoginPage);
const RegisterPage = lazyPage(() => import("./pages/auth/RegisterPage"), (m) => m.RegisterPage);
const DestinationsPage = lazyPage(() => import("./pages/destinations/DestinationsPage"), (m) => m.DestinationsPage);
const DestinationDetailPage = lazyPage(() => import("./pages/destinations/DestinationDetailPage"), (m) => m.DestinationDetailPage);
const PenginapanPage = lazyPage(() => import("./pages/layanan/penginapan/PenginapanPage"), (m) => m.PenginapanPage);
const InformationsPage = lazyPage(() => import("./pages/informations/InformationsPage"), (m) => m.InformationsPage);
const DetailInformations = lazyPage(() => import("./pages/informations/DetailInformations"), (m) => m.DetailInformations);
const AgendaPage = lazyPage(() => import("./pages/agenda/AgendaPage"), (m) => m.AgendaPage);
const AgendaDetail = lazyPage(() => import("./pages/agenda/AgendaDetail"), (m) => m.AgendaDetail);
const StrollPage = lazyPage(() => import("./pages/stroll/StrollPage"), (m) => m.StrollPage);
const StrollDetailPage = lazyPage(() => import("./pages/stroll/StrollDetailPage"), (m) => m.StrollDetailPage);
const AboutUs = lazyPage(() => import("./pages/aboutus/AboutUs"), (m) => m.AboutUs);
const RentalPage = lazyPage(() => import("./pages/layanan/rentaldansupir/RentalPage"), (m) => m.RentalPage);
const TourGuidePage = lazyPage(() => import("./pages/layanan/tourguide/TourGuidePage"), (m) => m.default);
const VerificationFormPage = lazyPage(() => import("./pages/verification/VerificationFormPage"), (m) => m.VerificationFormPage);
const VerificationSuccessPage = lazyPage(() => import("./pages/verification/VerificationSuccessPage"), (m) => m.VerificationSuccessPage);
const DashboardPage = lazyPage(() => import("./pages/layanan/dashboard/DashboardPage"), (m) => m.default);
const AdminDashboard = lazyPage(() => import("./pages/verification/AdminDashboard"), (m) => m.default);
const PenginapanDetailPage = lazyPage(() => import("./pages/layanan/penginapan/PenginapanDetailPage"), (m) => m.default);
const DetailRentalPage = lazyPage(() => import("./pages/layanan/rentaldansupir/DetailRentalPage"), (m) => m.default);
const DetailTourGuidePage = lazyPage(() => import("./pages/layanan/tourguide/DetailTourGuidePage"), (m) => m.default);
const BookingPenginapanPage = lazyPage(() => import("./pages/layanan/booking/BookingPenginapanPage"), (m) => m.default);
const BookingRentalPage = lazyPage(() => import("./pages/layanan/booking/BookingRentalPage"), (m) => m.default);
const BookingTourguidePage = lazyPage(() => import("./pages/layanan/booking/BookingTourguidePage"), (m) => m.default);
const PemesananPage = lazyPage(() => import("./pages/layanan/pemesanan/PemesananPage"), (m) => m.default);
const PesananPage = lazyPage(() => import("./pages/layanan/pemesanan/PesananPage"), (m) => m.default);
const NotFound = lazyPage(() => import("./pages/NotFound"), (m) => m.NotFound);
const ContactPage = lazyPage(() => import("./pages/legal/ContactPage"), (m) => m.ContactPage);
const TermsPage = lazyPage(() => import("./pages/legal/TermsPage"), (m) => m.TermsPage);
const RefundPage = lazyPage(() => import("./pages/legal/RefundPage"), (m) => m.RefundPage);
const FaqPage = lazyPage(() => import("./pages/legal/FaqPage"), (m) => m.FaqPage);
const GlobalChatbot = lazyPage(() => import("./components/chatbot/global-chatbot"), (m) => m.GlobalChatbot);

function App() {
  if (localStorage.getItem("language") === null) localStorage.setItem("language", "ID");
  if (localStorage.getItem("chatbot") === null) localStorage.setItem("chatbot", JSON.stringify({
    user: [], 
    bot: []
  }));
  
  useEffect(() => {
    const controller = new AbortController();
    void restoreSession(controller.signal);
    return () => controller.abort();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider defaultTheme="light" storageKey="vite-ui-theme">
        <Router>
          <PageTransitionWrapper>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/destinations" element={<DestinationsPage />} />
              <Route path="/destinations/:id" element={<DestinationDetailPage />} />
              <Route path="/layanan/penginapan" element={<PenginapanPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/informations" element={<InformationsPage />} />
              <Route path="/informations/:id" element={<DetailInformations />} />
              <Route path="/agenda" element={<AgendaPage />} />
              <Route path="/agenda/:id" element={<AgendaDetail />} />
              <Route path="/stroll" element={<StrollPage />} />
              <Route path="/stroll/:id" element={<StrollDetailPage />} />
              <Route path="/about" element={<AboutUs />} />
              <Route path="/layanan/rental" element={<RentalPage />} />
              <Route path="/layanan/tourguide" element={<TourGuidePage />} />
              <Route path="/verification/seller" element={<VerificationFormPage />} />
              <Route path="/verification-success" element={<VerificationSuccessPage />} />
              <Route path="/layanan/dashboard" element={<DashboardPage />} />
              <Route path="/admin/dashboard" element={<AdminDashboard />} />
              <Route path="/layanan/penginapan/:id" element={<PenginapanDetailPage />} />
              <Route path="/layanan/rental/:id" element={<DetailRentalPage />} />
              <Route path="/layanan/tour-guide/:id" element={<DetailTourGuidePage />} />
            
              <Route path="/penginapan/:id/booking" element={<BookingPenginapanPage />} />
              <Route path="/rental/:id/booking" element={<BookingRentalPage />} />
              <Route path="/tourguide/:id/booking" element={<BookingTourguidePage />} />
              <Route path="/pemesanan" element={<PemesananPage />} />
              <Route path="/pesanan" element={<PesananPage />} />
              <Route path="/kontak" element={<ContactPage />} />
              <Route path="/syarat-ketentuan" element={<TermsPage />} />
              <Route path="/kebijakan-refund" element={<RefundPage />} />
              <Route path="/faq" element={<FaqPage />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </PageTransitionWrapper>
          <Suspense fallback={null}>
            <GlobalChatbot />
          </Suspense>
        </Router>
        <SpeedInsights />
        <Analytics />
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
