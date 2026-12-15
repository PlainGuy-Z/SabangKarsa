import { API_URL } from "./api";
import { getJson, readResponse } from "./http";

export type OrderKind = "penginapan" | "rental" | "tourGuide";

export type PaymentState = "bisa_unggah" | "ditolak" | "menunggu" | "lunas" | "dibatalkan" | "kedaluwarsa";

export interface QrisPayment {
  jenis: OrderKind;
  id: string;
  item: string;
  total: number;
  dari: string;
  sampai: string;
  keadaan: PaymentState;
  batas: string | null;
  alasan_tolak: string | null;
  nama_pengirim: string | null;
  qr: string | null;
  merchant: string | null;
}

// What the payment page watches. iPaymu orders add "menunggu_bayar": waiting for the buyer's money.
export type WatchedState = PaymentState | "menunggu_bayar";

export interface PaymentStatus {
  jenis: OrderKind;
  id: string;
  metode: "ipaymu" | "qris";
  keadaan: WatchedState;
}

export interface QrisSettings {
  aktif: boolean;
  pemesanan_ditutup: boolean;
  tersedia: boolean;
  merchant: string | null;
  qr: string | null;
  diubah: string | null;
}

export type Decision = "setujui" | "tolak" | "batalkan";

const send = async <T>(path: string, method: string, body: FormData | object): Promise<T> => {
  const form = body instanceof FormData;
  const response = await fetch(`${API_URL}/${path}`, {
    method,
    credentials: "include",
    headers: form ? undefined : { "Content-Type": "application/json" },
    body: form ? body : JSON.stringify(body),
  });
  return readResponse<T>(response);
};

// iPaymu itself said the payment time ran out (code -2). Stored as "failed", but it is an expiry,
// not a refused or cancelled payment, so it reads as expired.
export const expiredAtIpaymu = (order: { status_pembayaran?: string; status_ipaymu?: number }): boolean =>
  order.status_pembayaran === "failed" && order.status_ipaymu === -2;

export const fetchMethod = (signal?: AbortSignal) =>
  getJson<{ metode: "ipaymu" | "qris"; pemesanan_ditutup: boolean }>("payments/metode", signal);

export const fetchStatus = (jenis: string, id: string, signal?: AbortSignal) =>
  getJson<PaymentStatus>(`payments/status/${encodeURIComponent(jenis)}/${encodeURIComponent(id)}`, signal);

export const fetchPayment = (jenis: string, id: string, signal?: AbortSignal) =>
  getJson<QrisPayment>(`payments/qris/${encodeURIComponent(jenis)}/${encodeURIComponent(id)}`, signal);

export function sendProof(jenis: string, id: string, file: Blob, name: string) {
  const form = new FormData();
  form.set("nama_pengirim", name);
  form.set("bukti", file, file.type === "image/png" ? "bukti.png" : "bukti.jpg");
  return send<QrisPayment>(`payments/qris/${encodeURIComponent(jenis)}/${encodeURIComponent(id)}/bukti`, "POST", form);
}

export const fetchSettings = (signal?: AbortSignal) => getJson<QrisSettings>("admin/pembayaran/pengaturan", signal);
export const setActive = (aktif: boolean) => send<QrisSettings>("admin/pembayaran/pengaturan", "PUT", { aktif });
export const setBookingClosed = (closed: boolean) =>
  send<QrisSettings>("admin/pembayaran/pengaturan", "PUT", { pemesanan_ditutup: closed });

export function sendQrisImage(file: Blob, save: boolean) {
  const form = new FormData();
  if (save) form.set("simpan", "ya");
  form.set("gambar", file, file.type === "image/png" ? "qris.png" : "qris.jpg");
  return send<QrisSettings>("admin/pembayaran/qris-gambar", "POST", form);
}

// Admin and the seller who owns the listing decide through the same route.
export interface QrisTarget {
  jenis: OrderKind;
  id: string;
  diunggah_at: string;
}

export const proofUrl = (target: Pick<QrisTarget, "jenis" | "id">) =>
  `${API_URL}/transaksi/qris/${target.jenis}/${target.id}/bukti`;

export const decide = (target: QrisTarget, aksi: Decision, alasan?: string) =>
  send<{ message: string }>(`transaksi/qris/${target.jenis}/${target.id}`, "PUT", {
    aksi,
    alasan,
    // The server refuses the decision if the buyer has sent a different proof since this was loaded.
    diunggah_at: target.diunggah_at,
  });

const SHRINK_ABOVE = 900 * 1024; // the VPS proxy refuses bodies over 1 MB by default
const LONGEST_SIDE = 1600;

// Large photos are redrawn smaller before sending. Small files are sent untouched.
export async function shrinkImage(file: File): Promise<Blob> {
  if (file.size <= SHRINK_ABOVE) return file;
  const bitmap = await createImageBitmap(file);
  const ratio = Math.min(1, LONGEST_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * ratio);
  canvas.height = Math.round(bitmap.height * ratio);
  const context = canvas.getContext("2d");
  if (!context) return file;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  return blob ?? file;
}

const REFERENCE_KINDS: Record<string, OrderKind> = { PNG: "penginapan", RNT: "rental", TG: "tourGuide" };

// iPaymu sends the buyer back with the order's reference, for example PNG-<id>.
export function parseOrderReference(value: string | null): { jenis: OrderKind; id: string } | null {
  const match = /^(PNG|RNT|TG)-([0-9a-f]{24})$/i.exec(value ?? "");
  return match ? { jenis: REFERENCE_KINDS[match[1].toUpperCase()], id: match[2].toLowerCase() } : null;
}

export const POLL_FAST_MS = 5_000;
// After a failed read (for example the host answering 429) ask less often instead of piling on.
export const POLL_SLOW_MS = 15_000;

// How long to wait before asking about a payment again; false once the answer is final.
export function pollDelay({ failed, state, expired }: { failed: boolean; state?: WatchedState; expired?: boolean }): number | false {
  if (expired) return false;
  if (failed) return POLL_SLOW_MS;
  return !state || state === "menunggu" || state === "menunggu_bayar" ? POLL_FAST_MS : false;
}
