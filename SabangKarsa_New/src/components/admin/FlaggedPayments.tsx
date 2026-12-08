import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { fetchFlagged, resolveFlagged, type FlaggedPayment } from "@/lib/flagged";
import "../../i18n/i18n";

const rupiah = (value: number) => `Rp ${Number(value || 0).toLocaleString("id-ID")}`;

// Pembayaran yang tidak bisa diputuskan sistem dan harus dicek manusia.
export function FlaggedPayments() {
  const { t } = useTranslation();
  const [rows, setRows] = useState<FlaggedPayment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRows(await fetchFlagged());
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const close = async (row: FlaggedPayment) => {
    if (!window.confirm(t("ad-flag-confirm"))) return;
    setBusy(row.id);
    setError(null);
    try {
      await resolveFlagged(row);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
    await load();
    setBusy(null);
  };

  const kinds = { penginapan: t("ad-flag-stay"), rental: t("ad-flag-rental"), tourGuide: t("ad-flag-guide") };
  const headings = [t("ad-flag-order"), t("ad-flag-buyer"), t("ad-flag-amount"), t("ad-flag-reason"), ""];

  return (
    <section className="bg-admin-card rounded-lg border border-admin overflow-hidden">
      <div className="px-6 py-4 border-b border-admin">
        <h2 className="text-lg font-semibold text-admin">
          {t("ad-flag-title")}
          {rows && rows.length > 0 && ` (${rows.length})`}
        </h2>
        <p className="text-sm text-admin-muted">{t("ad-flag-subtitle")}</p>
      </div>

      {error && <p className="px-6 py-3 text-sm text-red-600 dark:text-red-400">{error}</p>}

      {rows === null ? (
        !error && <p className="p-6 text-center text-admin-muted">{t("admin-dt-loading")}</p>
      ) : rows.length === 0 ? (
        <p className="p-6 text-center text-admin-muted">{t("ad-flag-empty")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/30">
              <tr>
                {headings.map((heading, index) => (
                  <th key={index} className="px-4 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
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
                    <div className="text-muted-foreground whitespace-nowrap">{row.from} / {row.to}</div>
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
                  <td className="px-4 py-4 max-w-sm">{row.reason}</td>
                  <td className="px-4 py-4">
                    <Button size="sm" variant="outline" disabled={busy === row.id} onClick={() => close(row)}>
                      {t("ad-flag-done")}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
