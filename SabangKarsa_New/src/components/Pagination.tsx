import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { PAGE_SIZES, pageNumbers } from "@/lib/pagination";
import "../i18n/i18n";

interface PaginationProps {
  page: number;
  totalPages: number;
  total: number;
  limit: number;
  onPage: (page: number) => void;
  onLimit?: (limit: number) => void;
}

const button =
  "inline-flex h-9 min-w-9 items-center justify-center rounded-md border border-border px-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40";
const idle = "bg-card text-foreground hover:bg-muted";
const current = "border-transparent bg-emerald-500 text-white"; // teal situs, lihat index.css

export function Pagination({ page, totalPages, total, limit, onPage, onLimit }: PaginationProps) {
  const { t } = useTranslation();
  if (total === 0) return null;

  const from = Math.min((page - 1) * limit + 1, total);
  const to = Math.min(page * limit, total);

  return (
    <div className="flex flex-col items-center gap-3 py-3 sm:flex-row sm:justify-between">
      <div className="flex flex-wrap items-center justify-center gap-4 text-sm text-muted-foreground">
        {onLimit && (
          <label className="flex items-center gap-2">
            {t("pg-per-page")}
            <select
              value={limit}
              onChange={(e) => onLimit(Number(e.target.value))}
              className="h-9 rounded-md border border-border bg-card px-2 text-foreground"
            >
              {PAGE_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        )}
        <span>{t("pg-showing", { from, to, total })}</span>
      </div>

      {totalPages > 1 && (
        <nav className="flex flex-wrap items-center justify-center gap-1" aria-label={t("pg-label")}>
          <button type="button" className={`${button} ${idle}`} disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label={t("pg-prev")}>
            <ChevronLeft className="h-4 w-4" />
          </button>
          {pageNumbers(page, totalPages).map((item, index) =>
            item === "gap" ? (
              <span key={`gap-${index}`} className="px-1 text-muted-foreground">
                …
              </span>
            ) : (
              <button
                type="button"
                key={item}
                className={`${button} ${item === page ? current : idle}`}
                aria-current={item === page ? "page" : undefined}
                onClick={() => onPage(item)}
              >
                {item}
              </button>
            )
          )}
          <button type="button" className={`${button} ${idle}`} disabled={page >= totalPages} onClick={() => onPage(page + 1)} aria-label={t("pg-next")}>
            <ChevronRight className="h-4 w-4" />
          </button>
        </nav>
      )}
    </div>
  );
}
