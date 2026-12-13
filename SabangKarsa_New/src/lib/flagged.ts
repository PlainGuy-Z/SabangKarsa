import { API_URL } from "./api";
import type { Paged } from "./pagination";

export type FlaggedKind = "penginapan" | "rental" | "tourGuide";

export interface FlaggedPayment {
  kind: FlaggedKind;
  id: string;
  item: string;
  buyer: string;
  email: string;
  phone: string;
  total: number;
  from: string;
  to: string;
  status: string;
  reason: string;
}

// The three booking types name their dates and totals differently.
const FIELDS = {
  penginapan: { item: "penginapan", total: "total_harga", from: "check_in_date", to: "check_out_date" },
  rental: { item: "rental", total: "totalHarga", from: "tanggalMulai", to: "tanggalSelesai" },
  tourGuide: { item: "tourGuide", total: "totalHarga", from: "tanggalMulai", to: "tanggalSelesai" },
} as const;

async function request(path: string, options: RequestInit = {}) {
  const response = await fetch(`${API_URL}/admin/pembayaran-bermasalah${path}`, {
    ...options,
    credentials: "include",
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error || data?.message || `HTTP ${response.status}`);
  return data;
}

const day = (value?: string) => value?.slice(0, 10) || "-";

export async function fetchFlagged(page = 1, limit = 10, kind = ""): Promise<Paged<FlaggedPayment>> {
  const answer = await request(`?page=${page}&limit=${limit}${kind ? `&kind=${kind}` : ""}`);
  const data = (answer.data as { kind: FlaggedKind; booking: any }[]).map(({ kind, booking }) => {
    const fields = FIELDS[kind];
    return {
      kind,
      id: booking._id,
      item: booking[fields.item]?.nama || booking[fields.item]?.name || "-",
      buyer: booking.user?.name || "-",
      email: booking.user?.email || "-",
      phone: booking.user?.no_hp || "-",
      total: booking[fields.total],
      from: day(booking[fields.from]),
      to: day(booking[fields.to]),
      status: booking.status_pembayaran,
      reason: booking.perlu_tinjauan,
    };
  });
  return { ...answer, data };
}

export async function resolveFlagged({ kind, id, reason }: Pick<FlaggedPayment, "kind" | "id" | "reason">): Promise<void> {
  await request(`/${kind}/${id}/selesai`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ alasan: reason }),
  });
}
