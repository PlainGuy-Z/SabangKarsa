import { useTranslation } from "react-i18next";
import { DetailButton } from '@/components/admin/Modal';
import { Note, Panel, tableHead, tableRow } from '@/components/admin/ui';
import "../../i18n/i18n"

interface Column {
  key: string;
  label: string;
  render?: (value: any, row: any) => React.ReactNode;
  className?: string;
}

interface DataTableProps {
  title: string;
  subtitle?: string;
  columns: Column[];
  data: any[];
  loading?: boolean;
  onRowClick?: (row: any) => void;
  emptyMessage?: string;
  toolbar?: React.ReactNode;
  footer?: React.ReactNode;
  startIndex?: number;
  count?: number;
  error?: string | null;
  // Disebut pembaca layar pada tombol mata tiap baris.
  rowLabel?: (row: any) => string;
}

export function DataTable({
  title,
  subtitle,
  columns,
  data,
  loading = false,
  onRowClick,
  emptyMessage = localStorage.getItem("language") === "ID" ? "Tidak ada data ditemukan" : "No data found",
  toolbar,
  footer,
  startIndex = 0,
  count,
  error,
  rowLabel = (row) => row.name
}: DataTableProps) {
  const { t } = useTranslation();

  return (
    <Panel title={title} count={count} subtitle={subtitle} toolbar={toolbar} footer={footer}>
      {error && <p role="alert" className="px-5 py-3 text-sm text-red-700 dark:text-red-400">{error}</p>}
      {loading ? (
        <Note>{t("admin-dt-loading")}</Note>
      ) : data.length === 0 ? (
        <Note>{emptyMessage}</Note>
      ) : (
        <div className="overflow-x-auto">
          <table className="admin-stack w-full text-sm">
            <thead className="border-b border-admin">
              <tr>
                <th className={`${tableHead} hidden w-12 sm:table-cell`}>{t("admin-dt-number")}</th>
                {columns.map((column) => (
                  <th key={column.key} className={`${tableHead} ${column.className || ''}`}>{column.label}</th>
                ))}
                <th className={tableHead}>{t("admin-dt-act")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.map((row, index) => (
                <tr key={row._id || index} className={`${tableRow} cursor-pointer`} onClick={() => onRowClick?.(row)}>
                  <td className="hidden whitespace-nowrap px-4 py-3 align-middle tabular-nums text-admin-muted sm:table-cell">{startIndex + index + 1}</td>
                  {columns.map((column) => (
                    <td key={column.key} data-label={column.label} className={`whitespace-nowrap px-4 py-3 align-middle ${column.className || ''}`}>
                      {column.render ? column.render(row[column.key], row) : row[column.key]}
                    </td>
                  ))}
                  <td className="whitespace-nowrap px-4 py-3 align-middle">
                    <DetailButton label={rowLabel(row)} onClick={() => onRowClick?.(row)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
