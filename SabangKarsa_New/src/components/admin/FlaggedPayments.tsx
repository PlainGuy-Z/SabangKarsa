import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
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

  const flagged = useQuery({
    queryKey: ["admin", "flagged", page, limit, kind],
    queryFn: () => fetchFlagged(page, limit, kind),
    placeholderData: keepPreviousData,
  });
  const { data, isPending, error } = flagged;
  useClampPage(flagged, page, setPage);

  const resolve = useMutation({
    mutationFn: resolveFlagged,
    onMutate: () => setFailure(null),
    onError: (problem) => setFailure(problem.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["admin"] }),
  });

  const close = (row: FlaggedPayment) => {
    if (window.confirm(t("ad-flag-confirm"))) resolve.mutate(row);
  };

  const rows = data?.data;
  const message = failure ?? error?.message;

  const kinds = { penginapan: t("ad-flag-stay"), rental: t("ad-flag-rental"), tourGuide: t("ad-flag-guide") };
  const headings = [t("ad-flag-order"), t("ad-flag-buyer"), t("ad-flag-amount"), t("ad-flag-reason")];

  return (
    <section className="bg-admin-card rounded-lg border border-admin overflow-hidden">
      <div className="px-6 py-4 border-b border-admin">
        <h2 className="text-lg font-semibold text-admin">
          {t("ad-flag-title")}
          {!!data?.total && ` (${data.total})`}
        </h2>
        <p className="text-sm text-admin-muted">{t("ad-flag-subtitle")}</p>
        <label className="mt-3 flex items-center gap-2 text-sm text-admin-muted">
          {t("filter-kind-label")}
          <select
            value={kind}
            onChange={(e) => setFilter("kind", e.target.value)}
            className="h-9 rounded-md border border-admin bg-admin px-2 text-admin"
          >
            <option value="">{t("filter-kind-all")}</option>
            {Object.entries(kinds).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
      </div>

      {message && <p className="px-6 py-3 text-sm text-red-600 dark:text-red-400">{message}</p>}

      {!rows ? (
        isPending && <p className="p-6 text-center text-admin-muted">{t("admin-dt-loading")}</p>
      ) : rows.length === 0 ? (
        <p className="p-6 text-center text-admin-muted">{kind ? t("filter-no-match") : t("ad-flag-empty")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/30">
              <tr>
                {headings.map((heading) => (
                  <th key={heading} className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => (
                <tr key={`${row.kind}-${row.id}`} className="align-top text-foreground">
                  <td className="px-4 py-4">
                    <div className="font-medium">{row.item}</div>
                    <div className="text-muted-foreground">{kinds[row.kind]}</div>
                    <div className="text-muted-foreground whitespace-nowrap">{row.from === "-" ? "-" : formatDay(row.from, i18n.language)} - {row.to === "-" ? "-" : formatDay(row.to, i18n.language)}</div>
                    <div className="text-xs text-muted-foreground">ID {row.id}</div>
                  </td>
                  <td className="px-4 py-4">
                    <div className="font-medium">{row.buyer}</div>
                    <div className="text-muted-foreground">{row.email}</div>
                    <div className="text-muted-foreground">{row.phone}</div>
                  </td>
                  <td className="px-4 py-4 whitespace-nowrap">
                    <div>{rupiah(row.total)}</div>
                    <div className="text-muted-foreground">{row.status}</div>
                  </td>
                  <td className="px-4 py-4 min-w-48 max-w-sm">
                    <p className="mb-2">{row.reason}</p>
                    <Button size="sm" variant="outline" disabled={resolve.isPending} onClick={() => close(row)}>
                      {t("ad-flag-done")}
                    </Button>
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
