import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { SYNC_INTERVAL } from "@/lib/queryClient";
import { useTranslation } from "react-i18next";
import { DataTable } from "@/components/admin/DataTable";
import { TransactionModal } from "@/components/admin/TransactionModal";
import { Badge, FilterBar, Person, type Tone } from "@/components/admin/ui";
import { Pagination } from "@/components/Pagination";
import { useClampPage, useListParams } from "@/hooks/useListParams";
import { fetchTransactions, type Transaction, type TransactionScope } from "@/lib/transactions";
import { formatDay, rupiah } from "@/lib/format";
import "../../i18n/i18n";

const KINDS = ["penginapan", "rental", "tourGuide"] as const;
const STATUSES = ["menunggu", "pending", "kedaluwarsa", "paid", "failed", "cancelled"] as const;
const METHODS = ["ipaymu", "qris"] as const;
const pick = <T extends string>(options: readonly T[], value: string | null) => options.find((option) => option === value) ?? "";

// Same list for admin (everything) and seller (own listings); the data differs, not the screen.
export function TransactionTable({ scope }: { scope: TransactionScope }) {
  const { t, i18n } = useTranslation();
  const { params, page, limit, setPage, setLimit, setFilter } = useListParams();
  const filters = { kind: pick(KINDS, params.get("kind")), status: pick(STATUSES, params.get("status")), metode: pick(METHODS, params.get("metode")) };
  // The row shown in the modal is kept by id, so a refresh of the list cannot swap it for another.
  const [seenKey, setSeenKey] = useState<string | null>(null);

  const list = useQuery({
    queryKey: ["transactions", scope, page, limit, filters],
    queryFn: ({ signal }) => fetchTransactions(scope, page, limit, filters, signal),
    placeholderData: keepPreviousData,
    refetchInterval: SYNC_INTERVAL,
  });
  const { data, isPending, error } = list;
  useClampPage(list, page, setPage);

  const kinds = { penginapan: t("ad-flag-stay"), rental: t("ad-flag-rental"), tourGuide: t("ad-flag-guide") };
  const paid = { paid: t("usrbook-status-1"), pending: t("usrbook-status-2"), cancelled: t("usrbook-status-4"), failed: t("usrbook-status-7") };

  const statusOf = (row: Transaction): { label: string; tone: Tone } => {
    if (row.metode === "qris" && row.status === "pending") {
      if (row.qris?.status === "menunggu") return { label: t("tx-status-waiting"), tone: "warning" };
      if (row.qris?.status === "ditolak") return { label: t("tx-status-rejected"), tone: "danger" };
    }
    // Pending orders past their deadline are not waited for any more; the server decides which.
    if (row.expired) return { label: t("tx-status-expired"), tone: "neutral" };
    const tone: Tone = row.status === "paid" ? "accent" : row.status === "pending" ? "warning" : "danger";
    return { label: paid[row.status] ?? row.status, tone };
  };

  const day = (value: string) => formatDay(value, i18n.language);
  const rows = (data?.data ?? []).map((row) => ({ ...row, _id: `${row.kind}-${row.id}` }));
  const seen = rows.find((row) => row._id === seenKey) ?? null;
  const tabs = (all: string, values: readonly string[], label: (value: string) => string) => [
    { value: "", label: all },
    ...values.map((value) => ({ value, label: label(value) })),
  ];

  return (
    <>
      <DataTable
        title={t("tx-title")}
        count={data?.total}
        subtitle={scope === "admin" ? t("tx-sub-admin") : t("tx-sub-seller")}
        loading={isPending}
        error={error ? t("tx-failed") : null}
        data={rows}
        startIndex={data ? (data.page - 1) * data.limit : 0}
        emptyMessage={filters.kind || filters.status || filters.metode ? t("filter-no-match") : t("tx-empty")}
        onRowClick={(row: Transaction & { _id: string }) => setSeenKey(row._id)}
        rowLabel={(row: Transaction) => `${row.item}, ${row.buyer}`}
        toolbar={
          <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap">
            <FilterBar label={t("filter-kind-short")} value={filters.kind} onChange={(value) => setFilter("kind", value)} options={tabs(t("filter-kind-all"), KINDS, (value) => kinds[value as keyof typeof kinds])} />
            <FilterBar label={t("tx-filter-status")} value={filters.status} onChange={(value) => setFilter("status", value)} options={tabs(t("tx-filter-status-all"), STATUSES, (value) => (value === "menunggu" ? t("tx-filter-status-waiting") : value === "kedaluwarsa" ? t("tx-status-expired") : paid[value as keyof typeof paid]))} />
            <FilterBar label={t("tx-filter-method")} value={filters.metode} onChange={(value) => setFilter("metode", value)} options={tabs(t("tx-filter-method-all"), METHODS, (value) => t(`tx-method-${value}`))} />
          </div>
        }
        footer={data && data.total > 0 && <Pagination {...data} onPage={setPage} onLimit={setLimit} />}
        columns={[
          {
            key: "item",
            label: t("ad-flag-order"),
            render: (value, row: Transaction) => (
              <>
                <div className="font-medium">{value}</div>
                <div className="text-xs text-admin-muted">{kinds[row.kind]} · {day(row.from)} - {day(row.to)}</div>
                {row.reason && <Badge tone="danger">{t("tx-needs-check")}</Badge>}
              </>
            ),
          },
          { key: "buyer", label: t("ad-flag-buyer"), render: (value) => <Person name={value} /> },
          { key: "total", label: t("ad-flag-amount"), render: (value) => <span className="font-semibold tabular-nums">{rupiah(value)}</span> },
          { key: "metode", label: t("tx-col-method"), render: (value) => <Badge tone="neutral">{t(`tx-method-${value}`)}</Badge> },
          {
            key: "status",
            label: t("tx-col-status"),
            render: (_value, row: Transaction) => {
              const { label, tone } = statusOf(row);
              return <Badge tone={tone}>{label}</Badge>;
            },
          },
        ]}
      />

      {seen && <TransactionModal row={seen} scope={scope} kinds={kinds} statusText={statusOf(seen).label} onClose={() => setSeenKey(null)} />}
    </>
  );
}
