import type { ReactNode } from 'react';
import { CheckCircle, Eye, FileText, X } from 'lucide-react';
import { useTranslation } from "react-i18next";
import { Button } from '@/components/ui/button';
import { Details, Modal } from '@/components/admin/Modal';
import { Badge } from '@/components/admin/ui';
import { API_URL } from '@/lib/api';
import { VERIFICATION_LABELS, VERIFICATION_TONES, type AdminUser, type Verification } from '@/lib/admin';
import "../../i18n/i18n";

interface UserDetailModalProps {
  user: AdminUser | null;
  verification?: Verification | null;
  onClose: () => void;
  // Diisi hanya di menu verifikasi.
  onDecide?: (status: 'approved' | 'rejected') => void;
  busy?: boolean;
  children?: ReactNode;
}

const ROLE_KEYS: Record<string, string> = { buyer: "ad-role-1", seller: "ad-role-2", admin: "ad-role-3" };

export function UserDetailModal({ user, verification, onClose, onDecide, busy, children }: UserDetailModalProps) {
  const { t } = useTranslation();
  const documents = [
    { type: 'ktp', label: t("ad-ktp") },
    { type: 'npwp', label: t("ad-npwp") },
    { type: 'dokumenBisnis', label: t("ad-bussiness") },
  ];

  return (
    <Modal
      title={t("ad-user-detail-h")}
      subtitle={t("ad-user-detail-p")}
      onClose={onClose}
      footer={onDecide && verification?.status === 'pending' && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button disabled={busy} onClick={() => onDecide('approved')} className="flex-1 bg-admin-accent text-white hover:opacity-90">
            <CheckCircle className="h-4 w-4" />
            {t("ad-approve-btn")}
          </Button>
          <Button disabled={busy} variant="outline" onClick={() => onDecide('rejected')} className="flex-1 text-red-700 dark:text-red-400">
            <X className="h-4 w-4" />
            {t("ad-reject-btn")}
          </Button>
        </div>
      )}
    >
      <Details
        items={[
          [t("ad-tab-1-col-1"), user?.name],
          [t("ad-tab-1-col-2"), user?.email],
          [t("ad-tab-1-col-3"), user?.role && t(ROLE_KEYS[user.role] ?? user.role)],
          [t("ad-tab-1-col-4"), user?.no_hp],
          [t("ad-tab-1-col-5"), user?.alamat],
          [t("ad-verif-status-h"), verification
            ? <Badge tone={VERIFICATION_TONES[verification.status]}>{t(VERIFICATION_LABELS[verification.status])}</Badge>
            : t("ad-verif-status-4")],
        ]}
      />

      {verification?.catatan && (
        <div>
          <h3 className="mb-1 text-sm font-semibold text-admin">{t("ad-note")}</h3>
          <p className="rounded-lg bg-admin p-3 text-sm text-admin-muted">{verification.catatan}</p>
        </div>
      )}

      {verification && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-admin">{t("ad-docs")}</h3>
          {documents.map((doc) => (
            <div key={doc.type} className="flex items-center justify-between gap-3 rounded-lg border border-admin bg-admin px-3 py-2">
              <span className="flex items-center gap-2 text-sm font-medium text-admin">
                <FileText className="h-4 w-4 text-admin-accent" />
                {doc.label}
              </span>
              <Button size="sm" variant="outline" onClick={() => window.open(`${API_URL}/admin/verifikasi/${verification._id}/dokumen/${doc.type}`, '_blank')}>
                <Eye className="h-4 w-4" />
                {t("ad-see-button")}
              </Button>
            </div>
          ))}
        </div>
      )}

      {children}
    </Modal>
  );
}
