// Angka, uang, dan tanggal ditulis dengan gaya Indonesia di seluruh web.

export const formatNumber = (value: number | string) => Number(value || 0).toLocaleString("id-ID");
export const rupiah = (value: number | string) => `Rp ${formatNumber(value)}`;

// Urutannya selalu tanggal-bulan-tahun; nama bulan mengikuti bahasa yang dipilih.
const localeOf = (language?: string) => (language?.toLowerCase().startsWith("en") ? "en-GB" : "id-ID");

// Tanggal pesanan adalah hari kalender yang disimpan pukul 00.00 UTC,
// jadi dibaca sebagai UTC agar tidak bergeser sehari di zona waktu lain.
export const formatDay = (value: string | Date, language?: string) =>
  new Date(value).toLocaleDateString(localeOf(language), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

// Waktu kejadian (misalnya bukti diunggah) ditampilkan menurut jam perangkat.
export const formatMoment = (value: string | Date, language?: string) =>
  new Date(value).toLocaleString(localeOf(language), { dateStyle: "medium", timeStyle: "short" });
