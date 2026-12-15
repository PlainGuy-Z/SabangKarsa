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

export interface QrisSettings {
  aktif: boolean;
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

export const fetchMethod = (signal?: AbortSignal) => getJson<{ metode: "ipaymu" | "qris" }>("payments/metode", signal);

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
