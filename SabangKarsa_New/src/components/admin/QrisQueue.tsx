import { useState, type FormEvent } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/Pagination";
import { useClampPage, useListParams } from "@/hooks/useListParams";
import { decide, fetchWaiting, proofUrl, rupiah, type Decision, type QrisWaiting } from "@/lib/qris";
import "../../i18n/i18n";

type Draft = { key: string; aksi: Exclude<Decision, "setujui"> } | null;

const keyOf = (row: QrisWaiting) => `${row.jenis}-${row.id}`;
const day = (value: string) => value.slice(0, 10);

// Proofs waiting for an admin, nearest service date first.
export function QrisQueue() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const { page, limit, setPage, setLimit } = useListParams();
  const [draft, setDraft] = useState<Draft>(null);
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

  const answer = useMutation({
    mutationFn: ({ row, aksi, alasan }: { row: QrisWaiting; aksi: Decision; alasan?: string }) => decide(row, aksi, alasan),
    onMutate: () => setFailure(null),
    onSuccess: () => {
      setDraft(null);
      setReason("");
    },
    onError: (problem) => setFailure(problem.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["admin"] }),
  });

  const approve = (row: QrisWaiting) => {
    const warning = row.bentrok ? `\n\n${t("qr-ad-clash")}` : "";
    if (window.confirm(t("qr-ad-confirm", { amount: rupiah(row.total), name: row.nama_pengirim }) + warning)) {
      answer.mutate({ row, aksi: "setujui" });
    }
  };

  const open = (row: QrisWaiting, aksi: NonNullable<Draft>["aksi"]) => {
    setDraft({ key: keyOf(row), aksi });
    setReason("");
  };

  const submit = (event: FormEvent, row: QrisWaiting) => {
    event.preventDefault();
    if (draft && reason.trim()) answer.mutate({ row, aksi: draft.aksi, alasan: reason.trim() });
  };

  const rows = data?.data;
  const message = failure ?? error?.message;
  const kinds = { penginapan: t("ad-flag-stay"), rental: t("ad-flag-rental"), tourGuide: t("ad-flag-guide") };
  const headings = [t("ad-flag-order"), t("ad-flag-buyer"), t("qr-ad-payment"), t("qr-ad-action")];

  return (
    <section className="overflow-hidden rounded-lg border border-admin bg-admin-card">
      <div className="border-b border-admin px-6 py-4">
        <h2 className="text-lg font-semibold text-admin">
          {t("qr-ad-queue")}
          {!!data?.total && ` (${data.total})`}
        </h2>
        <p className="text-sm text-admin-muted">{t("qr-ad-queue-sub")}</p>
      </div>

      {message && (
        <p role="alert" className="px-6 py-3 text-sm text-red-700 dark:text-red-400">
          {message}
        </p>
      )}

      {!rows ? (
        isPending && <p className="p-6 text-center text-admin-muted">{t("admin-dt-loading")}</p>
      ) : rows.length === 0 ? (
        <p className="p-6 text-center text-admin-muted">{t("qr-ad-empty")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/30">
              <tr>
                {headings.map((heading) => (
                  <th key={heading} className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => (
                <tr key={keyOf(row)} className="align-top text-foreground">
                  <td className="px-4 py-4">
                    <div className="font-medium">{row.item}</div>
                    <div className="text-muted-foreground">{kinds[row.jenis]}</div>
                    <div className="whitespace-nowrap text-muted-foreground">
                      {day(row.dari)} / {day(row.sampai)}
                    </div>
                    <div className="text-xs text-muted-foreground">ID {row.id}</div>
                    {row.bentrok && <p className="mt-1 max-w-48 font-medium text-red-700 dark:text-red-400">{t("qr-ad-clash")}</p>}
                  </td>
                  <td className="px-4 py-4">
                    <div className="font-medium">{row.pembeli}</div>
                    <div className="text-muted-foreground">{row.email}</div>
                    <div className="text-muted-foreground">{row.telepon}</div>
                  </td>
                  <td className="px-4 py-4">
                    <div className="whitespace-nowrap text-base font-semibold">{rupiah(row.total)}</div>
                    <div>{t("qr-ad-from", { name: row.nama_pengirim })}</div>
                    <div className="text-muted-foreground">
                      {new Date(row.diunggah_at).toLocaleString(i18n.language, { dateStyle: "medium", timeStyle: "short" })}
                    </div>
                    <a href={proofUrl(row)} target="_blank" rel="noreferrer" className="font-medium text-emerald-700 underline dark:text-emerald-400">
                      {t("qr-ad-proof")}
                    </a>
                  </td>
                  <td className="min-w-64 px-4 py-4">
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" className="bg-emerald-500 text-white hover:bg-emerald-500" disabled={answer.isPending} onClick={() => approve(row)}>
                        {t("qr-ad-approve")}
                      </Button>
                      <Button size="sm" variant="outline" disabled={answer.isPending} onClick={() => open(row, "tolak")}>
                        {t("qr-ad-reject")}
                      </Button>
                      <Button size="sm" variant="outline" className="text-red-700 dark:text-red-400" disabled={answer.isPending} onClick={() => open(row, "batalkan")}>
                        {t("qr-ad-void")}
                      </Button>
                    </div>
                    {draft?.key === keyOf(row) && (
                      <form onSubmit={(event) => submit(event, row)} className="mt-3 space-y-2">
                        <p className="text-muted-foreground">{t(draft.aksi === "tolak" ? "qr-ad-reject-hint" : "qr-ad-void-hint")}</p>
                        <textarea
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                          maxLength={300}
                          required
                          autoFocus
                          aria-label={t("qr-ad-reason")}
                          placeholder={t("qr-ad-reason")}
                          className="w-full rounded-md border border-admin bg-admin p-2 text-admin placeholder:text-muted-foreground"
                        />
                        <div className="flex gap-2">
                          <Button type="submit" size="sm" disabled={answer.isPending || !reason.trim()}>
                            {t(draft.aksi === "tolak" ? "qr-ad-reject" : "qr-ad-void")}
                          </Button>
                          <Button type="button" size="sm" variant="ghost" onClick={() => setDraft(null)}>
                            {t("qr-ad-cancel")}
                          </Button>
                        </div>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && (
        <div className="border-t border-admin px-4">
          <Pagination {...data} onPage={setPage} onLimit={setLimit} />
        </div>
      )}
    </section>
  );
}
