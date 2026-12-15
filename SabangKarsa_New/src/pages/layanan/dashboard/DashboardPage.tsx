import { useState, useEffect } from 'react';
import { keepPreviousData, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { SYNC_INTERVAL } from '@/lib/queryClient';
import { motion } from 'framer-motion';
import { useSearchParams } from 'react-router-dom';
import { SellerSidebar } from '../../../components/dashboardseller/SellerSidebar';
import { SellerHeader } from '../../../components/dashboardseller/SellerHeader';
import { SellerStatsCard } from '../../../components/dashboardseller/SellerStatsCard';
import { ServiceList } from '../../../components/dashboardseller/ServiceList';
import RentalForm from '../../../components/dashboardseller/RentalForm';
import TourGuideForm from '../../../components/dashboardseller/TourGuideForm';
import PenginapanForm from '../../../components/dashboardseller/PenginapanForm';
import { Car, Users, Home } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { UserData } from '@/types/userData';
import { useTranslation } from "react-i18next";
import axios, { AxiosError } from 'axios';
import "../../../i18n/i18n";
import { API_URL } from "@/lib/api";
import { fetchListing } from "@/lib/listing";
import { refreshListings } from "@/lib/listingQueries";
import { readResponse, toQuery } from "@/lib/http";
import type { Paged } from "@/lib/pagination";
import { Pagination } from "@/components/Pagination";
import { ServiceFilters } from "@/components/dashboardseller/ServiceFilters";
import { useClampPage, useListParams } from "@/hooks/useListParams";

export interface EditData {
  key: string;
  data: any;
}

const SERVICE_TABS = {
  'rental-saya': { path: 'rental', type: 'rental', title: 'db-service-1' },
  'penginapan-saya': { path: 'penginapan', type: 'penginapan', title: 'db-service-2' },
  'tourguide-saya': { path: 'tourguides', type: 'tourguide', title: 'db-service-3' },
} as const;

const readServices = (path: string, params: Record<string, string | number>) =>
  fetchListing(`${path}?${toQuery({ mine: 1, ...params })}`).then(readResponse<Paged<any>>);

export default function DashboardPage() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const userData: UserData = JSON.parse(localStorage.getItem("user") || "{}");
  
  if (!userData.id || userData.role !== "seller") {
    navigate(-1);
  }

  const [searchParams] = useSearchParams();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [editData, setEditData] = useState<EditData>({key: "", data: null});

  // Get current tab and form from URL params
  const currentTab = searchParams.get('tab') || 'dashboard';
  const currentForm = searchParams.get('form');

  const [user, setUser] = useState<{
    id: string; name: string; role: string; email: string; no_hp: string; alamat: string;
  } | null>(null);

  useEffect(() => {
    const stored = localStorage.getItem('user');
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        setUser(parsed?.user || parsed);
      } catch (e) {
        console.error(t("db-err-msg-1"), e);
      }
    }
  }, [t]);

  const queryClient = useQueryClient();
  const { params, page, limit, setPage, setLimit, setFilter } = useListParams();
  const filters = { q: params.get('q') || '', type: params.get('type') || '', sort: params.get('sort') || '' };
  const filtered = !!(filters.q || filters.type);
  const serviceTab = currentForm ? undefined : SERVICE_TABS[currentTab as keyof typeof SERVICE_TABS];

  // Kartu beranda hanya butuh jumlahnya.
  const [rentalCount, penginapanCount, tourguideCount] = useQueries({
    queries: ['rental', 'penginapan', 'tourguides'].map((path) => ({
      queryKey: ['services', path, 'count'],
      queryFn: () => readServices(path, { page: 1, limit: 1 }),
      enabled: !currentForm && currentTab === 'dashboard',
      refetchInterval: SYNC_INTERVAL,
    })),
  });

  const services = useQuery({
    queryKey: ['services', serviceTab?.path, page, limit, filters],
    queryFn: () => readServices(serviceTab!.path, { page, limit, ...filters }),
    enabled: !!serviceTab,
    refetchInterval: SYNC_INTERVAL,
    // Hanya halaman dari tab yang sama yang boleh ditahan sambil menunggu.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === serviceTab?.path ? keepPreviousData(previous) : undefined,
  });
  useClampPage(services, page, setPage);

  // Handle edit
  const handleEdit = (type: 'rental' | 'penginapan' | 'tourguide', data: any) => {
    setEditData({
      key: type,
      data: data
    });
    // Redirect to form page
    navigate(`/layanan/dashboard?form=${type}`)
  };

  const remove = useMutation({
    mutationFn: ({ type, data }: { type: 'rental' | 'penginapan' | 'tourguide'; data: any }) =>
      axios.delete(`${API_URL}/${type === "tourguide" ? "tourguides" : type}/${data._id}`, { withCredentials: true }),
    onSuccess: () => refreshListings(queryClient),
    onError: (error) => {
      const err = error as AxiosError<{ error?: string }>;
      console.error(err);
      alert(`${t("listing-delete-failed")}: ${err.response?.data?.error || err.message}`);
    },
  });

  // Data yang tadi diedit tidak boleh terbawa ke formulir tambah.
  const openForm = (form: string) => {
    setEditData({key: "", data: null});
    navigate(`/layanan/dashboard?form=${form}`);
  };

  // Handle close form
  const handleCloseForm = () => {
    setEditData({key: "", data: null});
    navigate(`/layanan/dashboard`);
  };

  // Get page title and subtitle based on current tab/form
  const getPageInfo = () => {
    if (currentForm) {
      switch (currentForm) {
        case 'rental':
          return { title: editData ? t("db-rental-edit") : t("db-rental-add"), subtitle: t("db-rental-sub") };
        case 'penginapan':
          return { title: editData ? t("db-acc-edit") : t("db-acc-add"), subtitle: t("db-acc-sub") };
        case 'tourguide':
          return { title: editData ? t("db-tg-edit") : t("db-tg-add"), subtitle: t("db-tg-sub") };
        default:
          return { title: t("db-seller"), subtitle: t("db-seller-sub") };
      }
    }

    switch (currentTab) {
      case 'rental-saya':
        return { title: t("db-my-rental"), subtitle: t("db-my-rental-sub") };
      case 'penginapan-saya':
        return { title: t("db-my-acc"), subtitle: t("db-my-acc-sub") };
      case 'tourguide-saya':
        return { title: t("db-my-tg"), subtitle: t("db-my-tg-sub") };
      default:
        return { title: t("db-seller"), subtitle: t("db-seller-sub") };
    }
  };

  const pageInfo = getPageInfo();

  return (
    <div className="flex h-screen bg-admin">
      {/* Sidebar */}
      <SellerSidebar isCollapsed={isCollapsed} setIsCollapsed={setIsCollapsed} />
      
      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <SellerHeader 
          title={pageInfo.title}
          subtitle={pageInfo.subtitle}
          user={user}
        />

        {/* Content */}
        <main className="flex-1 overflow-y-auto p-6 pb-24">
          {/* Dashboard Overview */}
          {!currentForm && currentTab === 'dashboard' && (
            <div className="space-y-6">
              {/* Stats Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <SellerStatsCard
                  title={t("db-card-title-1")}
                  value={rentalCount.data?.total ?? 0}
                  icon={Car}
                  color="blue"
                  description={t("db-card-desc")}
                  onClick={() => navigate('/layanan/dashboard?tab=rental-saya')}
                />
                <SellerStatsCard
                  title={t("db-card-title-2")}
                  value={penginapanCount.data?.total ?? 0}
                  icon={Home}
                  color="purple"
                  description={t("db-card-desc")}
                  onClick={() => navigate('/layanan/dashboard?tab=penginapan-saya')}
                />
                <SellerStatsCard
                  title={t("db-card-title-3")}
                  value={tourguideCount.data?.total ?? 0}
                  icon={Users}
                  color="emerald"
                  description={t("db-card-desc")}
                  onClick={() => navigate('/layanan/dashboard?tab=tourguide-saya')}
                />
              </div>

              {/* Quick Actions */}
              <div className="bg-admin-card rounded-lg border border-admin p-6">
                <h3 className="text-lg font-semibold text-admin mb-4">{t("db-add-h")}</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <motion.div
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    className="p-4 border border-admin rounded-lg cursor-pointer hover:bg-admin transition-colors"
                    onClick={() => openForm('rental')}
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-blue-500 text-white rounded-lg">
                        <Car className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="font-medium text-admin">{t("db-rental-add-h")}</h4>
                        <p className="text-sm text-admin-muted">{t("db-rental-add-p")}</p>
                      </div>
                    </div>
                  </motion.div>

                  <motion.div
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    className="p-4 border border-admin rounded-lg cursor-pointer hover:bg-admin transition-colors"
                    onClick={() => openForm('penginapan')}
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-purple-500 text-white rounded-lg">
                        <Home className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="font-medium text-admin">{t("db-acc-add-h")}</h4>
                        <p className="text-sm text-admin-muted">{t("db-acc-add-p")}</p>
                      </div>
                    </div>
                  </motion.div>

                  <motion.div
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    className="p-4 border border-admin rounded-lg cursor-pointer hover:bg-admin transition-colors"
                    onClick={() => openForm('tourguide')}
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-emerald-500 text-white rounded-lg">
                        <Users className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="font-medium text-admin">{t("db-tg-add-h")}</h4>
                        <p className="text-sm text-admin-muted">{t("db-tg-add-p")}</p>
                      </div>
                    </div>
                  </motion.div>
                </div>
              </div>
            </div>
          )}

          {/* Layanan saya */}
          {serviceTab && (
            services.isError ? (
              <div className="bg-admin-card rounded-lg border border-admin p-8 text-center">
                <p className="text-admin-muted mb-3">{t("list-error")}</p>
                <button type="button" className="text-sm font-medium text-admin underline" onClick={() => services.refetch()}>
                  {t("list-retry")}
                </button>
              </div>
            ) : (
              <ServiceList
                key={serviceTab.type}
                title={t(serviceTab.title)}
                services={services.data?.data ?? []}
                total={services.data?.total ?? 0}
                loading={services.isPending}
                emptyMessage={filtered ? t("filter-no-match") : undefined}
                toolbar={
                  <ServiceFilters
                    key={serviceTab.type}
                    type={serviceTab.type}
                    search={filters.q}
                    kind={filters.type}
                    sort={filters.sort}
                    setFilter={setFilter}
                  />
                }
                type={serviceTab.type}
                onEdit={(service) => handleEdit(serviceTab.type, service)}
                onDelete={(service) => remove.mutate({ type: serviceTab.type, data: service })}
                setter={setEditData}
                footer={services.data && <Pagination {...services.data} onPage={setPage} onLimit={setLimit} />}
              />
            )
          )}

          {/* Forms */}
          {currentForm && user && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="bg-admin-card rounded-lg border border-admin overflow-hidden"
            >
              {currentForm === 'rental' && (
                <RentalForm 
                  user={user} 
                  setActiveForm={handleCloseForm} 
                  editData={editData} 
                  setter={setEditData}
                />
              )}
              {currentForm === 'tourguide' && (
                <TourGuideForm 
                  user={user} 
                  setActiveForm={handleCloseForm} 
                  editData={editData} 
                  setter={setEditData}
                />
              )}
              {currentForm === 'penginapan' && (
                <PenginapanForm 
                  user={user} 
                  setActiveForm={handleCloseForm} 
                  editData={editData} 
                  setter={setEditData}
                />
              )}
            </motion.div>
          )}
        </main>
      </div>
    </div>
  );
}
