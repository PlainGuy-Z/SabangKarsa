import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SYNC_INTERVAL } from '@/lib/queryClient';
import { useTranslation } from "react-i18next";
import { DataTable } from '@/components/admin/DataTable';
import { Badge, FilterBar, Person } from '@/components/admin/ui';
import { UserDetailModal } from '@/components/admin/UserDetailModal';
import type { Notice } from '@/components/admin/UsersPanel';
import { Pagination } from '@/components/Pagination';
import { useClampPage, useListParams } from '@/hooks/useListParams';
import { API_URL } from '@/lib/api';
import {
  VERIFICATION_TONES,
  VERIFICATION_LABELS,
  useAdminSummary,
  type VerificationRequest,
  type VerificationStatus,
} from '@/lib/admin';
import { getJson, readResponse, toQuery } from '@/lib/http';
import type { Paged } from '@/lib/pagination';
import { formatMoment } from '@/lib/format';
import "../../i18n/i18n";

const STATUSES: VerificationStatus[] = ['pending', 'approved', 'rejected'];

export function VerificationPanel({ onNotice }: { onNotice: (notice: Notice) => void }) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const { params, page, limit, setPage, setLimit, setFilter } = useListParams();
  const status = STATUSES.find((value) => value === params.get('status')) ?? 'pending';
  const [selected, setSelected] = useState<VerificationRequest | null>(null);
  const { data: summary } = useAdminSummary();

  const query = toQuery({ status, page, limit });
  const requests = useQuery({
    queryKey: ['admin', 'verifications', query],
    queryFn: ({ signal }) => getJson<Paged<VerificationRequest>>(`admin/verifikasi?${query}`, signal),
    placeholderData: keepPreviousData,
    refetchInterval: SYNC_INTERVAL,
  });
  const { data, isPending, error } = requests;
  useClampPage(requests, page, setPage);

  const decide = useMutation({
    mutationFn: async ({ id, next }: { id: string; next: VerificationStatus }) =>
      readResponse(await fetch(`${API_URL}/admin/verifikasi/${id}/status`, {
        method: 'PUT',
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ status: next }),
      })),
    onSuccess: () => {
      onNotice({ type: 'success', text: t("ad-msg-9") });
      setSelected(null);
    },
    onError: () => onNotice({ type: 'error', text: t("ad-msg-8") }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['admin'] }),
  });

  const rows = (data?.data ?? []).map((request) => ({ ...request, name: request.user?.name || '-' }));

  return (
    <>
      <DataTable
        title={t("ad-menu-verif")}
        subtitle={t("ad-verif-sub")}
        loading={isPending}
        data={rows}
        startIndex={data ? (data.page - 1) * data.limit : 0}
        emptyMessage={error ? t("list-error") : t("ad-verif-empty")}
        onRowClick={setSelected}
        toolbar={
          <FilterBar
            label={t("filter-status-label")}
            value={status}
            onChange={(value) => setFilter('status', value === 'pending' ? '' : value)}
            options={STATUSES.map((value) => ({
              value,
              label: t(VERIFICATION_LABELS[value]),
              count: value === 'pending' ? summary?.pendingVerifications : undefined,
            }))}
          />
        }
        footer={data && <Pagination {...data} onPage={setPage} onLimit={setLimit} />}
        columns={[
          { key: 'name', label: t("ad-tab-1-col-1"), render: (value) => <Person name={value} /> },
          {
            key: 'updatedAt',
            label: t("ad-verif-date"),
            render: (value) => (value ? formatMoment(value, i18n.language) : '-'),
          },
          {
            key: 'status',
            label: t("ad-tab-1-col-6"),
            render: (value: VerificationStatus) => (
              <Badge tone={VERIFICATION_TONES[value]}>{t(VERIFICATION_LABELS[value])}</Badge>
            ),
          },
        ]}
      />

      {selected && (
        <UserDetailModal
          user={selected.user}
          verification={selected}
          busy={decide.isPending}
          onClose={() => setSelected(null)}
          onDecide={(next) => {
            onNotice(null);
            decide.mutate({ id: selected._id, next });
          }}
        />
      )}
    </>
  );
}
