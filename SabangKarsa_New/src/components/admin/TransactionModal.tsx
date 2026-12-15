import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { FileImage } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Details, Modal } from "@/components/admin/Modal";
import { decide, proofUrl, type Decision } from "@/lib/qris";
import { isWaiting, type Transaction, type TransactionScope } from "@/lib/transactions";
import { formatDay, formatMoment, rupiah } from "@/lib/format";
import "../../i18n/i18n";

type Rejection = Exclude<Decision, "setujui">;

// Read-only details of one transaction. A QRIS proof that waits can be decided here.
export function TransactionModal({ row, scope, kinds, statusText, onClose }: {
  row: Transaction;
  scope: TransactionScope;
  kinds: Record<Transaction["kind"], string>;
  statusText: string;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Rejection | null>(null);
  const [reason, setReason] = useState("");
  const [failure, setFailure] = useState<string | null>(null);

  const waiting = isWaiting(row);
  const qris = row.qris;

  const answer = useMutation({
    mutationFn: ({ aksi, alasan }: { aksi: Decision; alasan?: string }) =>
      decide({ jenis: row.kind, id: row.id, diunggah_at: qris?.diunggah_at ?? "" }, aksi, alasan),
    onMutate: () => setFailure(null),
    onSuccess: onClose,
    onError: (problem) => setFailure(problem.message),
    // Lists and counters elsewhere show this payment too.
    onSettled: () => {
      for (const key of ["transactions", "admin", "orders"]) queryClient.invalidateQueries({ queryKey: [key] });
    },
  });

  const approve = () => {
    const amount = rupiah(row.total);
    const name = qris?.nama_pengirim ?? "-";
    const message = scope === "admin" ? t("qr-ad-confirm", { amount, name }) : t("tx-confirm-seller", { amount, name });
    if (window.confirm(qris?.bentrok ? `${message}\n\n${t("qr-ad-clash")}` : message)) answer.mutate({ aksi: "setujui" });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (draft && reason.trim()) answer.mutate({ aksi: draft, alasan: reason.trim() });
  };

  const day = (value: string) => formatDay(value, i18n.language);
  const items: [string, React.ReactNode][] = [
    [t("tx-field-method"), row.metode === "qris" ? t("tx-method-qris") : t("tx-method-ipaymu")],
    [t("ad-field-status"), statusText],
    [t("ad-flag-buyer"), row.buyer],
    [t("ad-tab-1-col-4"), row.phone],
    [t("ad-tab-1-col-2"), row.email],
    [t("ad-field-service"), `${day(row.from)} - ${day(row.to)}`],
    [t("tx-field-ordered"), formatMoment(row.createdAt, i18n.language)],
  ];
  if (qris?.nama_pengirim) items.push([t("ad-field-sender"), qris.nama_pengirim]);
  if (qris?.diunggah_at) items.push([t("ad-field-uploaded"), formatMoment(qris.diunggah_at, i18n.language)]);
  if (qris?.status === "ditolak" && qris.alasan_tolak) items.push([t("tx-field-reject-reason"), qris.alasan_tolak]);
  if (qris?.diputuskan_oleh) items.push([t("tx-field-decided"), qris.diputuskan_oleh]);
  if (scope === "admin" && row.metode === "ipaymu") items.push([t("tx-field-trx"), row.trx ?? "-"]);
  items.push([t("ad-field-id"), row.id]);

  const footer = !waiting ? undefined : draft ? (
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
      <Button className="flex-1 bg-admin-accent text-white hover:opacity-90" disabled={answer.isPending} onClick={approve}>
        {t("qr-ad-approve")}
      </Button>
      <Button variant="outline" className="flex-1 text-red-700 dark:text-red-400" disabled={answer.isPending} onClick={() => setDraft("tolak")}>
        {t("qr-ad-reject")}
      </Button>
      <Button className="flex-1 bg-red-700 text-white hover:bg-red-800" disabled={answer.isPending} onClick={() => setDraft("batalkan")}>
        {t("qr-ad-void")}
      </Button>
    </div>
  );

  return (
    <Modal title={t("tx-detail")} subtitle={`${row.item} · ${kinds[row.kind]}`} onClose={onClose} footer={footer}>
      {failure && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{failure}</p>}
      {qris?.bentrok && <p className="rounded-lg bg-red-100 p-3 text-sm font-medium text-red-800 dark:bg-red-950 dark:text-red-300">{t("qr-ad-clash")}</p>}
      {scope === "admin" && row.reason && (
        <p className="rounded-lg bg-red-100 p-3 text-sm font-medium text-red-800 dark:bg-red-950 dark:text-red-300">
          {t("tx-field-reason")}: {row.reason}
        </p>
      )}
      <div>
        <div className="text-xs text-admin-muted">{t("ad-flag-amount")}</div>
        <div className="text-2xl font-bold tabular-nums text-admin">{rupiah(row.total)}</div>
      </div>
      <Details items={items} />
      {row.metode === "ipaymu" && row.status === "pending" && !row.expired && <p className="text-sm text-admin-muted">{t("tx-ipaymu-note")}</p>}
      {qris?.nama_pengirim && (
        <a href={proofUrl({ jenis: row.kind, id: row.id })} target="_blank" rel="noreferrer" className="ring-admin flex items-center justify-center gap-2 rounded-lg border border-admin bg-admin px-3 py-2 text-sm font-semibold text-admin-accent hover:bg-admin-accent-soft">
          <FileImage className="h-4 w-4" />
          {t("qr-ad-proof")}
        </a>
      )}
    </Modal>
  );
}
