import { useCallback, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SYNC_INTERVAL } from '@/lib/queryClient';
import { useTranslation } from "react-i18next";
import { Badge, FilterBar, Person, SearchField } from '@/components/admin/ui';
import { DataTable } from '@/components/admin/DataTable';
import { UserDetailModal } from '@/components/admin/UserDetailModal';
import { Pagination } from '@/components/Pagination';
import { useClampPage, useListParams, useSearchBox } from '@/hooks/useListParams';
import { API_URL } from '@/lib/api';
import { VERIFICATION_LABELS, VERIFICATION_TONES, type AdminUser, type Verification } from '@/lib/admin';
import { getJson, HttpError, readResponse, toQuery } from '@/lib/http';
import type { Paged } from '@/lib/pagination';
import "../../i18n/i18n";

const ROLES = ['buyer', 'seller', 'admin'] as const;

export type Notice = { type: 'error' | 'success'; text: string } | null;

export function UsersPanel({ onNotice }: { onNotice: (notice: Notice) => void }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { params, page, limit, setPage, setLimit, setFilter } = useListParams();
  const search = params.get('q') || '';
  const role = params.get('role') || '';
  const [selected, setSelected] = useState<AdminUser | null>(null);

  const commitSearch = useCallback((value: string) => setFilter('q', value), [setFilter]);
  const [text, setText] = useSearchBox(search, commitSearch);

  const query = toQuery({ page, limit, q: search, role });
  const users = useQuery({
    queryKey: ['admin', 'users', query],
    queryFn: ({ signal }) => getJson<Paged<AdminUser>>(`admin/users?${query}`, signal),
    placeholderData: keepPreviousData,
    refetchInterval: SYNC_INTERVAL,
  });
  const { data, isPending, error } = users;
  useClampPage(users, page, setPage);

  const changeRole = useMutation({
    mutationFn: async ({ user, next }: { user: AdminUser; next: string }) =>
      readResponse(await fetch(`${API_URL}/admin/users/${user._id}/role`, {
        method: 'PUT',
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ role: next }),
      })),
    onSuccess: () => onNotice({ type: 'success', text: t("ad-msg-7") }),
    onError: (failure) => {
      const status = failure instanceof HttpError ? failure.status : 0;
      onNotice({ type: 'error', text: t(status === 400 ? "ad-msg-4" : status === 404 ? "ad-msg-5" : "ad-msg-6") });
    },
    onSettled: () => {
      setSelected(null);
      return queryClient.invalidateQueries({ queryKey: ['admin'] });
    },
  });

  const confirmRole = (user: AdminUser, next: string, label: string) => {
    if (!window.confirm(t("ad-role-confirm", { name: user.name, role: label }))) return;
    onNotice(null);
    changeRole.mutate({ user, next });
  };

  return (
    <>
      <DataTable
        title={t("ad-tab-1-t")}
        subtitle={t("ad-tab-1-sub")}
        loading={isPending}
        data={data?.data ?? []}
        startIndex={data ? (data.page - 1) * data.limit : 0}
        emptyMessage={error ? t("ad-msg-2") : t("ad-tab-1-err")}
        onRowClick={setSelected}
        toolbar={
          <div className="flex flex-wrap items-center gap-3">
            <SearchField value={text} onChange={setText} placeholder={t("ad-search-ph")} clearLabel={t("ad-search-clear")} />
            <FilterBar
              label={t("ad-tab-1-col-3")}
              value={role}
              onChange={(value) => setFilter('role', value)}
              options={[{ value: '', label: t("ad-role-all") }, ...ROLES.map((value, i) => ({ value: value as string, label: t(`ad-role-${i + 1}`) }))]}
            />
          </div>
        }
        footer={data && <Pagination {...data} onPage={setPage} onLimit={setLimit} />}
        columns={[
          {
            key: 'name',
            label: t("ad-tab-1-col-1"),
            render: (value) => <Person name={value || '-'} />,
          },
          {
            key: 'role',
            label: t("ad-tab-1-col-3"),
            render: (value) => (
              <Badge tone={value === 'admin' ? 'solid' : value === 'seller' ? 'accent' : 'neutral'}>
                {t(`ad-role-${ROLES.indexOf(value) + 1}`)}
              </Badge>
            ),
          },
          {
            key: 'verifikasi',
            label: t("ad-tab-1-col-6"),
            render: (verification: Verification | null) =>
              verification ? (
                <Badge tone={VERIFICATION_TONES[verification.status]}>{t(VERIFICATION_LABELS[verification.status])}</Badge>
              ) : (
                <span className="text-admin-muted">{t("ad-verif-status-4")}</span>
              ),
          },
        ]}
      />

      {selected && (
        <UserDetailModal user={selected} verification={selected.verifikasi} onClose={() => setSelected(null)}>
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-admin">{t("ad-tab-1-col-7")}</h3>
            <div className="inline-flex gap-1 rounded-lg border border-admin bg-admin p-1">
              {ROLES.map((value, i) => {
                const label = t(`ad-role-${i + 1}`);
                const current = selected.role === value;
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={current}
                    disabled={current || changeRole.isPending}
                    onClick={() => confirmRole(selected, value, label)}
                    className={`ring-admin h-8 rounded-md px-3 text-sm font-medium ${
                      current ? 'bg-admin-accent text-white' : 'text-admin-muted hover:bg-admin-card hover:text-admin disabled:opacity-50'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </UserDetailModal>
      )}
    </>
  );
}
