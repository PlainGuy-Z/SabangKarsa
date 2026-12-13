import { useCallback, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useTranslation } from "react-i18next";
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/admin/DataTable';
import { UserDetailModal } from '@/components/admin/UserDetailModal';
import { Pagination } from '@/components/Pagination';
import { useClampPage, useListParams, useSearchBox } from '@/hooks/useListParams';
import { API_URL } from '@/lib/api';
import { VERIFICATION_COLORS, VERIFICATION_LABELS, type AdminUser, type Verification } from '@/lib/admin';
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
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['admin'] }),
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
          <div className="flex flex-wrap gap-2">
            <label className="relative flex-1 min-w-56">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-admin-muted" />
              <input
                type="search"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={t("ad-search-ph")}
                aria-label={t("ad-search-ph")}
                className="h-9 w-full rounded-md border border-admin bg-admin pl-9 pr-3 text-sm text-admin"
              />
            </label>
            <select
              value={role}
              onChange={(e) => setFilter('role', e.target.value)}
              aria-label={t("ad-tab-1-col-3")}
              className="h-9 rounded-md border border-admin bg-admin px-2 text-sm text-admin"
            >
              <option value="">{t("ad-role-all")}</option>
              {ROLES.map((value, i) => (
                <option key={value} value={value}>{t(`ad-role-${i + 1}`)}</option>
              ))}
            </select>
          </div>
        }
        footer={data && <Pagination {...data} onPage={setPage} onLimit={setLimit} />}
        columns={[
          {
            key: 'name',
            label: t("ad-tab-1-col-1"),
            render: (value) => <div className="font-medium">{value}</div>,
          },
          {
            key: 'email',
            label: t("ad-tab-1-col-2"),
            render: (value) => <div className="text-muted-foreground">{value}</div>,
          },
          {
            key: 'role',
            label: t("ad-tab-1-col-3"),
            render: (value) => (
              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                value === 'admin'
                  ? 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-300'
                  : value === 'seller'
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-300'
                  : 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300'
              }`}>
                {value}
              </span>
            ),
          },
          {
            key: 'no_hp',
            label: t("ad-tab-1-col-4"),
            render: (value) => value || '-',
          },
          {
            key: 'alamat',
            label: t("ad-tab-1-col-5"),
            render: (value) => <div className="max-w-xs truncate">{value || '-'}</div>,
          },
          {
            key: 'verifikasi',
            label: t("ad-tab-1-col-6"),
            render: (verification: Verification | null) =>
              verification ? (
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${VERIFICATION_COLORS[verification.status]}`}>
                  {t(VERIFICATION_LABELS[verification.status])}
                </span>
              ) : (
                <span className="text-sm text-muted-foreground">{t("ad-verif-status-4")}</span>
              ),
          },
          {
            key: '_id',
            label: t("ad-tab-1-col-7"),
            render: (_, user: AdminUser) => (
              <div className="flex gap-1">
                {ROLES.map((value, i) => {
                  const label = t(`ad-role-${i + 1}`);
                  const current = user.role === value;
                  return (
                    <Button
                      key={value}
                      size="sm"
                      variant="outline"
                      disabled={current || changeRole.isPending}
                      onClick={(e) => {
                        e.stopPropagation();
                        confirmRole(user, value, label);
                      }}
                      className={`text-xs h-6 px-2 ${current ? 'bg-emerald-600 text-white border-emerald-600 disabled:opacity-100' : ''}`}
                    >
                      {label}
                    </Button>
                  );
                })}
              </div>
            ),
          },
        ]}
      />

      {selected && (
        <UserDetailModal user={selected} verification={selected.verifikasi} onClose={() => setSelected(null)} />
      )}
    </>
  );
}
