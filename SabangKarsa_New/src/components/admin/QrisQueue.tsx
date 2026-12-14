import { useState, type FormEvent } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { FileImage } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/admin/DataTable";
import { Details, Modal } from "@/components/admin/Modal";
import { Badge, Person } from "@/components/admin/ui";
import { Pagination } from "@/components/Pagination";
import { useClampPage, useListParams } from "@/hooks/useListParams";
import { decide, fetchWaiting, proofUrl, type Decision, type QrisWaiting } from "@/lib/qris";
import { formatDay, formatMoment, rupiah } from "@/lib/format";
import "../../i18n/i18n";

type Rejection = Exclude<Decision, "setujui">;

const keyOf = (row: QrisWaiting) => `${row.jenis}-${row.id}`;

// Proofs waiting for an admin, nearest service date first.
export function QrisQueue() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const { page, limit, setPage, setLimit } = useListParams();
  // Salinan baris yang sedang dilihat: keputusan berlaku untuk bukti yang benar-benar tampil.
  const [seen, setSeen] = useState<QrisWaiting | null>(null);
  const [draft, setDraft] = useState<Rejection | null>(null);
  const [reason, setReason] = useState("");
  const [failure, setFailure] = useState<string | null>(null);

  const queue = useQuery({
    queryKey: ["admin", "qris", page, limit],
    queryFn: ({ signal }) => fetchWaiting(page, limit, signal),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  const { data, isPending, error } = queue;
  useClampPage(queue, page, setPage);

  const show = (row: QrisWaiting | null) => {
    setSeen(row);
    setDraft(null);
    setReason("");
    setFailure(null);
  };

  const answer = useMutation({
    mutationFn: ({ row, aksi, alasan }: { row: QrisWaiting; aksi: Decision; alasan?: string }) => decide(row, aksi, alasan),
    onMutate: () => setFailure(null),
    onSuccess: () => show(null),
    onError: (problem) => setFailure(problem.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["admin"] }),
  });

  const approve = (row: QrisWaiting) => {
    const warning = row.bentrok ? `\n\n${t("qr-ad-clash")}` : "";
    if (window.confirm(t("qr-ad-confirm", { amount: rupiah(row.total), name: row.nama_pengirim }) + warning)) {
      answer.mutate({ row, aksi: "setujui" });
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (seen && draft && reason.trim()) answer.mutate({ row: seen, aksi: draft, alasan: reason.trim() });
  };

  const kinds = { penginapan: t("ad-flag-stay"), rental: t("ad-flag-rental"), tourGuide: t("ad-flag-guide") };
  const service = (row: QrisWaiting) => `${formatDay(row.dari, i18n.language)} - ${formatDay(row.sampai, i18n.language)}`;

  return (
    <>
      <DataTable
        title={t("qr-ad-queue")}
        count={data?.total}
        subtitle={t("qr-ad-queue-sub")}
        loading={isPending}
        error={error?.message}
        data={(data?.data ?? []).map((row) => ({ ...row, _id: keyOf(row) }))}
        startIndex={data ? (data.page - 1) * data.limit : 0}
        emptyMessage={t("qr-ad-empty")}
        onRowClick={show}
        rowLabel={(row: QrisWaiting) => `${row.item}, ${row.pembeli}`}
        footer={data && data.total > 0 && <Pagination {...data} onPage={setPage} onLimit={setLimit} />}
        columns={[
          {
            key: "item",
            label: t("ad-flag-order"),
            render: (value, row: QrisWaiting) => (
              <>
                <div className="font-medium">{value}</div>
                <div className="text-xs text-admin-muted">{service(row)}</div>
                {row.bentrok && <Badge tone="danger">{t("ad-clash-short")}</Badge>}
              </>
            ),
          },
          { key: "pembeli", label: t("ad-flag-buyer"), render: (value) => <Person name={value} /> },
          { key: "total", label: t("ad-flag-amount"), render: (value) => <span className="font-semibold tabular-nums">{rupiah(value)}</span> },
        ]}
      />

      {seen && (
        <Modal
          title={t("ad-pay-detail")}
          subtitle={`${seen.item} · ${kinds[seen.jenis]}`}
          onClose={() => show(null)}
          footer={draft ? (
            <form onSubmit={submit} className="space-y-2">
              <p className="text-sm text-admin-muted">{t(draft === "tolak" ? "qr-ad-reject-hint" : "qr-ad-void-hint")}</p>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={300}
                required
                autoFocus
                aria-label={t("qr-ad-reason")}
                placeholder={t("qr-ad-reason")}
                className="ring-admin w-full rounded-lg border border-admin bg-admin p-2 text-sm text-admin placeholder:text-admin-muted"
              />
              <div className="flex gap-2">
                <Button type="submit" disabled={answer.isPending || !reason.trim()} className="bg-red-700 text-white hover:bg-red-800">
                  {t(draft === "tolak" ? "qr-ad-reject" : "qr-ad-void")}
                </Button>
                <Button type="button" variant="ghost" onClick={() => setDraft(null)}>
                  {t("qr-ad-cancel")}
                </Button>
              </div>
            </form>
          ) : (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button className="flex-1 bg-admin-accent text-white hover:opacity-90" disabled={answer.isPending} onClick={() => approve(seen)}>
                {t("qr-ad-approve")}
              </Button>
              <Button variant="outline" className="flex-1 text-red-700 dark:text-red-400" disabled={answer.isPending} onClick={() => setDraft("tolak")}>
                {t("qr-ad-reject")}
              </Button>
              <Button className="flex-1 bg-red-700 text-white hover:bg-red-800" disabled={answer.isPending} onClick={() => setDraft("batalkan")}>
                {t("qr-ad-void")}
              </Button>
            </div>
          )}
        >
          {failure && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{failure}</p>}
          {seen.bentrok && <p className="rounded-lg bg-red-100 p-3 text-sm font-medium text-red-800 dark:bg-red-950 dark:text-red-300">{t("qr-ad-clash")}</p>}
          <div>
            <div className="text-xs text-admin-muted">{t("ad-flag-amount")}</div>
            <div className="text-2xl font-bold tabular-nums text-admin">{rupiah(seen.total)}</div>
          </div>
          <Details
            items={[
              [t("ad-field-sender"), seen.nama_pengirim],
              [t("ad-field-uploaded"), formatMoment(seen.diunggah_at, i18n.language)],
              [t("ad-flag-buyer"), seen.pembeli],
              [t("ad-tab-1-col-4"), seen.telepon],
              [t("ad-tab-1-col-2"), seen.email],
              [t("ad-field-service"), service(seen)],
              [t("ad-field-id"), seen.id],
            ]}
          />
          <a href={proofUrl(seen)} target="_blank" rel="noreferrer" className="ring-admin flex items-center justify-center gap-2 rounded-lg border border-admin bg-admin px-3 py-2 text-sm font-semibold text-admin-accent hover:bg-admin-accent-soft">
            <FileImage className="h-4 w-4" />
            {t("qr-ad-proof")}
          </a>
        </Modal>
      )}
    </>
  );
}
