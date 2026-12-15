import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SYNC_INTERVAL } from "@/lib/queryClient";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/admin/DataTable";
import { Details, Modal } from "@/components/admin/Modal";
import { FilterBar, Person } from "@/components/admin/ui";
import { Pagination } from "@/components/Pagination";
import { useClampPage, useListParams } from "@/hooks/useListParams";
import { fetchFlagged, resolveFlagged, type FlaggedPayment } from "@/lib/flagged";
import { formatDay, rupiah } from "@/lib/format";
import "../../i18n/i18n";

// Pembayaran yang tidak bisa diputuskan sistem dan harus dicek manusia.
export function FlaggedPayments() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const { params, page, limit, setPage, setLimit, setFilter } = useListParams();
  const kind = params.get("kind") || "";
  const [failure, setFailure] = useState<string | null>(null);
  const [seen, setSeen] = useState<FlaggedPayment | null>(null);

  const flagged = useQuery({
    queryKey: ["admin", "flagged", page, limit, kind],
    queryFn: () => fetchFlagged(page, limit, kind),
    placeholderData: keepPreviousData,
    refetchInterval: SYNC_INTERVAL,
  });
  const { data, isPending, error } = flagged;
  useClampPage(flagged, page, setPage);

  const resolve = useMutation({
    mutationFn: resolveFlagged,
    onMutate: () => setFailure(null),
    onSuccess: () => setSeen(null),
    onError: (problem) => setFailure(problem.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["admin"] }),
  });

  const close = (row: FlaggedPayment) => {
    if (window.confirm(t("ad-flag-confirm"))) resolve.mutate(row);
  };

  const message = failure ?? error?.message;

  const kinds = { penginapan: t("ad-flag-stay"), rental: t("ad-flag-rental"), tourGuide: t("ad-flag-guide") };
  const statuses: Record<string, string> = {
    paid: t("usrbook-status-1"), pending: t("usrbook-status-2"), cancelled: t("usrbook-status-4"), failed: t("usrbook-status-7"),
  };
  const day = (value: string) => (value === "-" ? "-" : formatDay(value, i18n.language));

  return (
    <>
      <DataTable
        title={t("ad-flag-title")}
        count={data?.total}
        subtitle={t("ad-flag-subtitle")}
        loading={isPending}
        error={message}
        data={(data?.data ?? []).map((row) => ({ ...row, _id: `${row.kind}-${row.id}` }))}
        startIndex={data ? (data.page - 1) * data.limit : 0}
        emptyMessage={kind ? t("filter-no-match") : t("ad-flag-empty")}
        onRowClick={setSeen}
        rowLabel={(row: FlaggedPayment) => `${row.item}, ${row.buyer}`}
        toolbar={
          <FilterBar
            label={t("filter-kind-short")}
            value={kind}
            onChange={(value) => setFilter("kind", value)}
            options={[{ value: "", label: t("filter-kind-all") }, ...Object.entries(kinds).map(([value, label]) => ({ value, label }))]}
          />
        }
        footer={data && data.total > 0 && <Pagination {...data} onPage={setPage} onLimit={setLimit} />}
        columns={[
          {
            key: "item",
            label: t("ad-flag-order"),
            render: (value, row: FlaggedPayment) => (
              <>
                <div className="font-medium">{value}</div>
                <div className="text-xs text-admin-muted">{kinds[row.kind]}</div>
              </>
            ),
          },
          { key: "buyer", label: t("ad-flag-buyer"), render: (value) => <Person name={value} /> },
          { key: "total", label: t("ad-flag-amount"), render: (value) => <span className="font-semibold tabular-nums">{rupiah(value)}</span> },
          // Alasan tetap terlihat: itulah yang menentukan baris mana dikerjakan dulu.
          { key: "reason", label: t("ad-flag-reason"), className: "max-w-64", render: (value) => <div className="whitespace-normal">{value}</div> },
        ]}
      />

      {seen && (
        <Modal
          title={t("ad-pay-detail")}
          subtitle={`${seen.item} · ${kinds[seen.kind]}`}
          onClose={() => setSeen(null)}
          footer={
            <Button className="w-full bg-admin-accent text-white hover:opacity-90" disabled={resolve.isPending} onClick={() => close(seen)}>
              {t("ad-flag-done")}
            </Button>
          }
        >
          {failure && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{failure}</p>}
          <p className="rounded-lg bg-red-100 p-3 text-sm font-medium text-red-800 dark:bg-red-950 dark:text-red-300">{seen.reason}</p>
          <Details
            items={[
              [t("ad-flag-amount"), rupiah(seen.total)],
              [t("ad-field-status"), statuses[seen.status] ?? seen.status],
              [t("ad-flag-buyer"), seen.buyer],
              [t("ad-tab-1-col-4"), seen.phone],
              [t("ad-tab-1-col-2"), seen.email],
              [t("ad-field-service"), `${day(seen.from)} - ${day(seen.to)}`],
              [t("ad-field-id"), seen.id],
            ]}
          />
        </Modal>
      )}
    </>
  );
}
