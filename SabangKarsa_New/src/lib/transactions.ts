import { getJson, toQuery } from "./http";
import type { Paged } from "./pagination";

export type TransactionKind = "penginapan" | "rental" | "tourGuide";
export type TransactionScope = "admin" | "seller";

export interface Transaction {
  kind: TransactionKind;
  id: string;
  item: string;
  buyer: string;
  email: string;
  phone: string;
  total: number;
  from: string;
  to: string;
  status: "paid" | "pending" | "failed" | "cancelled";
  // Still pending but past its payment deadline, so nobody is waiting for it any more.
  expired: boolean;
  metode: "ipaymu" | "qris";
  createdAt: string;
  // Only QRIS orders carry this.
  qris?: {
    status: "menunggu" | "ditolak" | null;
    nama_pengirim: string | null;
    diunggah_at: string | null;
    alasan_tolak: string | null;
    bentrok: boolean;
    diputuskan_oleh?: string | null;
    diputuskan_at?: string | null;
  };
  // Admin only.
  trx?: string | null;
  reason?: string | null;
}

export interface TransactionFilters {
  kind: string;
  status: string;
  metode: string;
}

const PATHS: Record<TransactionScope, string> = { admin: "admin/transaksi", seller: "transaksi/saya" };

export const fetchTransactions = (
  scope: TransactionScope,
  page: number,
  limit: number,
  filters: TransactionFilters,
  signal?: AbortSignal
) => getJson<Paged<Transaction>>(`${PATHS[scope]}?${toQuery({ page, limit, ...filters })}`, signal);

// A QRIS proof that still waits for someone to decide.
export const isWaiting = (row: Transaction) =>
  row.metode === "qris" && row.status === "pending" && row.qris?.status === "menunggu";
