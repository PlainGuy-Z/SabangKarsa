import { motion } from 'framer-motion';
import { CheckCircle, Eye, FileText, X } from 'lucide-react';
import { useTranslation } from "react-i18next";
import { Button } from '@/components/ui/button';
import { API_URL } from '@/lib/api';
import { VERIFICATION_COLORS, VERIFICATION_LABELS, type AdminUser, type Verification } from '@/lib/admin';
import "../../i18n/i18n";

interface UserDetailModalProps {
  user: AdminUser | null;
  verification?: Verification | null;
  onClose: () => void;
  // Diisi hanya di menu verifikasi.
  onDecide?: (status: 'approved' | 'rejected') => void;
  busy?: boolean;
}

export function UserDetailModal({ user, verification, onClose, onDecide, busy }: UserDetailModalProps) {
  const { t } = useTranslation();
  const documents = [
    { type: 'ktp', label: t("ad-ktp"), color: 'text-blue-600 dark:text-blue-400' },
    { type: 'npwp', label: t("ad-npwp"), color: 'text-emerald-600 dark:text-emerald-400' },
    { type: 'dokumenBisnis', label: t("ad-bussiness"), color: 'text-purple-600 dark:text-purple-400' },
  ];

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-admin-card rounded-lg border border-admin w-full max-w-2xl max-h-full overflow-y-auto relative shadow-xl"
      >
        <div className="flex items-center justify-between p-6 border-b border-admin">
          <div>
            <h2 className="text-lg font-semibold text-admin">{t("ad-user-detail-h")}</h2>
            <p className="text-sm text-admin-muted">{t("ad-user-detail-p")}</p>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose} className="p-2">
            <X className="w-4 h-4" />
          </Button>
        </div>

        <div className="p-6 space-y-6">
          <dl className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            {[
              [t("ad-tab-1-col-1"), user?.name],
              [t("ad-tab-1-col-2"), user?.email],
              [t("ad-tab-1-col-3"), user?.role],
              [t("ad-tab-1-col-4"), user?.no_hp],
              [t("ad-tab-1-col-5"), user?.alamat],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="font-medium text-admin">{label}</dt>
                <dd className="text-admin-muted break-words">{value || '-'}</dd>
              </div>
            ))}
          </dl>

          {verification ? (
            <div className="space-y-6 pt-4 border-t border-admin">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-4">
                  <div>
                    <h3 className="text-sm font-medium text-admin mb-2">{t("ad-verif-status-h")}</h3>
                    <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${VERIFICATION_COLORS[verification.status]}`}>
                      {t(VERIFICATION_LABELS[verification.status])}
                    </span>
                  </div>

                  {verification.catatan && (
                    <div>
                      <h3 className="text-sm font-medium text-admin mb-2">{t("ad-note")}</h3>
                      <p className="text-sm text-admin-muted bg-admin p-3 rounded-lg">{verification.catatan}</p>
                    </div>
                  )}
                </div>

                <div className="space-y-4">
                  <h3 className="text-sm font-medium text-admin">{t("ad-docs")}</h3>
                  <div className="space-y-3">
                    {documents.map((doc) => (
                      <div key={doc.type} className="flex items-center justify-between p-3 bg-admin rounded-lg">
                        <div className="flex items-center gap-2">
                          <FileText className={`w-4 h-4 ${doc.color}`} />
                          <span className="text-sm font-medium text-admin">{doc.label}</span>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => window.open(`${API_URL}/admin/verifikasi/${verification._id}/dokumen/${doc.type}`, '_blank')}
                        >
                          <Eye className="w-4 h-4 mr-1" />
                          {t("ad-see-button")}
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {onDecide && verification.status === 'pending' && (
                <div className="flex gap-4 pt-4 border-t border-admin">
                  <Button disabled={busy} onClick={() => onDecide('approved')} className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white">
                    <CheckCircle className="w-4 h-4 mr-2" />
                    {t("ad-approve-btn")}
                  </Button>
                  <Button disabled={busy} onClick={() => onDecide('rejected')} className="flex-1 bg-red-600 hover:bg-red-700 text-white border-red-600 hover:border-red-700">
                    <X className="w-4 h-4 mr-2" />
                    {t("ad-reject-btn")}
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <p className="pt-4 border-t border-admin text-sm text-admin-muted">
              {t("ad-verif-status-h")}: {t("ad-verif-status-4")}
            </p>
          )}
        </div>
      </motion.div>
    </div>
  );
}
