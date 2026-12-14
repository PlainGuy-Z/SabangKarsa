# Pembayaran cadangan: QRIS dengan verifikasi manual

Status: disetujui
Tanggal: 2026-12-14

## Tujuan

iPaymu masih menunggu verifikasi, sementara pesanan harus sudah bisa dibayar. Admin bisa menyalakan QRIS sebagai pengganti iPaymu: pembeli membayar lewat QRIS merchant, mengunggah bukti, lalu admin menyetujui. Bawaannya tetap iPaymu (QRIS mati).

## Alur

```
pesan → halaman QRIS (nominal sudah terisi + unggah bukti)
      → menunggu verifikasi (tanpa batas waktu)
      → disetujui: lunas
      → ditolak: pembeli punya 24 jam untuk unggah ulang
```

## Aturan

| Keadaan | Tanggal ditahan |
|---|---|
| Belum unggah bukti | 24 jam sejak pesanan dibuat |
| Menunggu verifikasi | sampai admin memutuskan |
| Ditolak | 24 jam sejak ditolak |
| Lewat batas | dilepas, unggahan ditutup |

- Batas 24 jam hanya untuk QRIS. Pesanan iPaymu tetap memakai `PAYMENT_EXPIRY_HOURS` (bawaan 2 jam).
- Saat QRIS menyala, pesanan baru hanya memakai QRIS. Saat mati, hanya iPaymu.
- Metode dicatat di pesanan saat dibuat. Menyalakan atau mematikan tidak mengubah pesanan lama.
- Bila admin mengganti gambar QRIS, pesanan yang belum dibayar menampilkan QRIS yang baru.
- Pesanan yang menunggu verifikasi atau masih dalam masa unggah ulang ikut dihitung dalam batas 3 pesanan belum lunas per akun, dan tidak dihitung sebagai pesanan terbengkalai.
- Pesanan QRIS yang lewat batas tetap dihitung terbengkalai. Karena batasnya 24 jam, jendela hitungnya untuk QRIS menjadi 48 jam sejak dibuat; dengan jendela 24 jam yang sekarang, pesanan seperti ini tidak pernah terhitung.
- Pembeli tidak bisa membatalkan sendiri selama menunggu verifikasi.
- QRIS tidak bisa dinyalakan sebelum gambar QRIS tersimpan.
- Tidak ada email.

## Berganti mode

Tombol on/off hanya menentukan metode pesanan **baru**.

- Pesanan iPaymu yang belum dibayar saat QRIS dinyalakan tetap berjalan: halaman bayar iPaymu, notifikasi, cek ulang berkala, dan batas 2 jamnya tidak berubah.
- Pesanan QRIS yang belum selesai saat QRIS dimatikan tetap bisa dibayar, diunggah, dan diverifikasi.
- Cek ulang iPaymu tidak menyentuh pesanan QRIS, dan pesanan iPaymu tidak bisa diunggahi bukti.
- Bila pembayaran iPaymu yang terlambat membuat jadwal bentrok dengan pesanan QRIS yang menunggu, antrean admin menandainya sebelum disetujui.

## Nominal otomatis

QRIS statis tidak membawa nominal. Sistem membaca isi QR dari gambar yang diunggah admin, lalu untuk tiap pesanan membuat QR baru dengan nominal sebesar total pesanan:

- ubah tag `01` menjadi `12`, isi tag `54` dengan total (rupiah bulat), buang tag tip `55`–`57`, hitung ulang CRC (tag `63`);
- hanya QRIS dengan CRC benar dan mata uang `360` yang diterima;
- nama merchant (tag `59`) ditampilkan ke admin sebelum disimpan.

Pembeli tidak pernah mengetik nominal. Tidak ada cadangan berupa gambar asli: bila gambar yang diunggah tidak bisa dibaca, penyimpanan ditolak.

Ini bukan QRIS dinamis resmi dari penyedia. Bila uji pembayaran dengan QRIS asli gagal, QRIS tidak dinyalakan dan caranya dibahas ulang (misalnya meminta QRIS dinamis ke penyedia).

Halaman bayar menyediakan tombol **Simpan QR**, untuk pembeli yang membayar dari ponsel yang sama.

## Data

Kolom baru di `Booking`, `BookingRental`, `BookingTourGuide`:

- `metode_bayar`: `ipaymu` (bawaan, termasuk pesanan lama) atau `qris`
- `qris`: `status` (`menunggu` / `ditolak`), `bukti_url`, `bukti_hash`, `nama_pengirim`, `diunggah_at`, `batas_unggah_ulang`, `alasan_tolak`, `diputuskan_oleh`, `diputuskan_at`

`status_pembayaran` tidak berubah. "Menunggu verifikasi" adalah `pending` dengan `qris.status = menunggu`.

Koleksi baru, satu dokumen: pengaturan pembayaran (`qris_aktif`, `qris_payload` (isi QR; gambar aslinya tidak perlu disimpan), `qris_merchant`, `diubah_oleh`).

## Tampilan pembeli

- Stepper empat tahap: **Pesan → Bayar → Kirim bukti → Verifikasi**, menempel di halaman pemesanan. Tidak ada halaman bayar terpisah.
- Sesudah memesan, form diganti QR. Nomor pesanan disimpan di alamat halaman (`?pesanan=`), sehingga muat ulang tidak menghilangkannya dan tidak membuat pesanan baru.
- Di Pesanan Saya, stepper yang sama terbuka di dalam kartu pesanan.
- Label "Menunggu verifikasi" dan "Bukti ditolak" di Pesanan Saya.
- Tombol WhatsApp ke admin SabangKarsa (`BUSINESS.whatsappUrl`, bukan nomor mitra), pesannya sudah berisi nomor pesanan.
- Teks dalam bahasa Indonesia dan Inggris, terbaca di mode terang dan gelap.

## Tampilan admin

Menu **Pembayaran** menjadi tiga tab:

- **Verifikasi QRIS**: diurutkan dari tanggal layanan terdekat, berpaginasi. Isi: pesanan, pembeli, total, nama pengirim, waktu unggah, bukti. Tindakan:
  - **Setujui**, dengan konfirmasi "Pastikan Rp … sudah masuk di mutasi";
  - **Tolak** (wajib alasan, pembeli bisa unggah ulang);
  - **Tolak dan batalkan** (untuk bukti palsu, tanggal langsung dilepas).
- **Perlu diperiksa**: daftar pembayaran bermasalah yang sudah ada.
- **Pengaturan**: nyala/mati, unggah gambar QRIS.

Angka di sidebar = antrean verifikasi + pembayaran perlu diperiksa.

Persetujuan hanya berhasil bila pesanan masih `pending` dan menunggu verifikasi. Sesudahnya bentrok jadwal tetap dicek seperti pada iPaymu.

## Keamanan bukti

- Hanya pemilik pesanan yang bisa melihat halaman bayar dan mengunggah.
- Hanya JPG/PNG (isi berkas diperiksa, bukan cuma namanya), paling besar 5 MB.
- Disimpan tertutup di Cloudinary tanpa diperkecil; admin membukanya lewat tautan sementara, seperti dokumen KTP.
- Gambar yang sama persis ditolak bila sudah dipakai pesanan lain. Bukti yang ditolak (bukan dibatalkan) boleh dipakai lagi, misalnya karena salah pesanan.
- Persetujuan dan penolakan hanya oleh admin, dicatat siapa dan kapan.

Batasnya: tangkapan layar palsu tidak bisa dideteksi. Admin wajib mencocokkan dengan mutasi.

## Placeholder QRIS

Untuk pengembangan dibuat gambar QRIS contoh dengan nama merchant `PLACEHOLDER`, diunggah lewat tab Pengaturan. Gambar asli nanti diunggah di tempat yang sama tanpa ubah kode. Di situs produksi, QRIS baru dinyalakan setelah gambar asli terpasang.

## Pendekatan yang dipertimbangkan

| Soal | Pilihan | Dipilih |
|---|---|---|
| Penyimpanan | kolom di data pesanan / koleksi pembayaran terpisah | **kolom di pesanan**: pengecekan ketersediaan membaca data pesanan, jadi cukup satu tempat. Ruginya, riwayat bukti yang ditolak tidak disimpan. |
| Nominal | gambar apa adanya / kode unik / nominal ditanam | **ditanam**: pembeli tidak mengetik dan tidak membayar tambahan. Kode unik tidak diperlukan karena bukti wajib. |

## Bukan bagian pekerjaan ini

- Live chat dan email.
- Pembayaran paket wisata (`booking/paket`).
- Verifikasi otomatis mutasi, pengembalian dana otomatis, pembagian dana ke mitra.

## Sebelum dinyalakan di produksi

- Tanyakan ke penyedia QRIS apakah nominal yang ditanam diperbolehkan.
- Uji satu pembayaran kecil dengan QRIS asli sebelum menerima pembeli.
- Perbarui halaman Syarat & Ketentuan, yang sekarang hanya menyebut payment gateway.
- Urutan rilis: backend dulu, tunggu VPS selesai, baru frontend.

## Diserahkan ke pengerjaan

Nama endpoint, pustaka pembaca dan pembuat QR, susunan komponen, dan isi teks.
