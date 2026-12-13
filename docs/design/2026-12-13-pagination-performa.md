# Pagination, menu admin, dan performa

Status: disetujui dan sudah dikerjakan
Tanggal: 2026-12-13

## Tujuan

Daftar di dashboard admin, seller, dan pembeli terus bertambah. Saat ini server mengirim seluruhnya sekaligus, dan beranda admin menumpuk kartu statistik, pembayaran yang perlu diperiksa, serta tabel user. Hasil yang diharapkan:

- daftar tetap rapi dan ringan walaupun datanya banyak;
- pekerjaan admin yang butuh tindakan (pembayaran, verifikasi seller) punya tempat sendiri;
- pemuatan halaman lebih ringan.

## Cakupan

| Halaman | Perubahan | Per halaman |
|---|---|---|
| Admin: Dashboard | Kartu statistik + tabel user, cari nama/email, filter role | 10 / 20 / 50 |
| Admin: Verifikasi Seller (menu baru) | Tab Menunggu, Disetujui, Ditolak; setujui/tolak di sini | 10 / 20 / 50 |
| Admin: Pembayaran (menu baru) | Pembayaran yang perlu diperiksa, pindah dari Dashboard | 10 / 20 / 50 |
| Seller: Rental, Penginapan, Tour Guide saya | Hanya milik sendiri | 10 / 20 / 50 |
| Seller: Pesanan masuk | Per tab | 10 / 20 / 50 |
| Pembeli: Pesanan saya | Per tab | 10 / 20 / 50 |
| Katalog penginapan, rental, tour guide | "Muat lebih banyak" (6) diganti nomor halaman; cari, filter, urut di server | 9 |

Nilai bawaan dashboard: 10. Menu Verifikasi dan Pembayaran menampilkan jumlah yang belum ditangani di sidebar.

## Filter di dashboard

Ditambahkan saat pengerjaan atas permintaan pemilik.

| Daftar | Filter |
|---|---|
| Admin: tabel user | cari nama/email, role |
| Admin: Verifikasi Seller | tab status |
| Admin: Pembayaran | jenis pesanan (`kind`) |
| Seller: layanan | cari nama, jenis (rental, penginapan), urutan |
| Pesanan masuk dan pesanan saya | status pembayaran (`status`) |

## Bukan bagian pekerjaan ini

- SSR atau pindah ke Next.js.
- Halaman destinasi, informasi, agenda, dan stroll (data statis di frontend).
- Riwayat seluruh transaksi.
- Perubahan alur pembayaran, pemesanan, dan login.
- `GET /api/auth/users`: tidak dipakai frontend, dibiarkan.

## Yang tidak boleh terjadi

- Pagination hanya di tampilan sementara server tetap mengirim semuanya.
- Seller melihat layanan atau pesanan seller lain; bukan admin membuka data admin.
- Kontak penjual terkirim ke pengunjung yang belum masuk.
- Data akun sebelumnya masih terlihat dari cache setelah keluar atau ganti akun.
- Pengujian menyentuh database, Cloudinary, email, atau iPaymu yang dipakai sungguhan.
- Teks tidak terbaca di mode gelap.

## Pendekatan

| Pilihan | Untung | Rugi | Keputusan |
|---|---|---|---|
| Pagination di browser | Tanpa ubah backend | Data tetap diambil semua | Tidak dipakai |
| **Pagination di server, tetap CSR** | Database, jaringan, dan layar sama-sama hanya memproses satu halaman | Backend dan frontend diubah | **Dipilih** |
| SSR | HTML awal sudah berisi data | Migrasi framework; tidak berguna untuk dashboard di balik login | Tidak dipakai |

| Pengambilan data | Untung | Rugi | Keputusan |
|---|---|---|---|
| Fungsi buatan sendiri | Tanpa library | Cache, pembatalan, dan penyegaran ditulis sendiri | Tidak dipakai |
| **TanStack Query** | Cache, permintaan ganda digabung, kembali ke halaman terasa instan | Satu library tambahan | **Dipilih** |

## Backend

**Bentuk permintaan.** Endpoint daftar menerima `page` dan `limit`, dan menjawab `{ data, page, limit, total, totalPages }`. `limit` dibatasi 1 sampai 50. Urutan tetap: terbaru dulu, dengan `_id` sebagai penentu bila waktunya sama.

**Kompatibilitas.** Tanpa parameter `page`, endpoint lama menjawab seperti sekarang. Ini menjaga web yang sedang tayang tetap jalan, karena backend (VPS) dan frontend (Vercel) dideploy terpisah. Backend dideploy lebih dulu.

**Endpoint.**

| Endpoint | Parameter tambahan |
|---|---|
| `GET /api/admin/users` | `q`, `role` |
| `GET /api/admin/summary` (baru) | jumlah user, seller, admin, verifikasi menunggu, pembayaran belum diperiksa |
| `GET /api/admin/verifikasi` (baru) | `status`; tanpa berkas dokumen; yang menunggu diurutkan dari yang paling lama |
| `GET /api/admin/pembayaran-bermasalah` | gabungan tiga jenis pesanan, dipotong per halaman |
| `GET /api/booking/{rental,penginapan,tour-guide}` milik pembeli | |
| `GET /api/booking/{rental,penginapan,tour-guide}/seller` | |
| `GET /api/{penginapan,rental,tourguides}` | `q`, `type`, `sort`, `mine=1` (wajib masuk) |

**Pencarian.** Masukan di-escape sebelum dipakai sebagai pola dan dibatasi panjangnya. Kolom yang dicari sama seperti sekarang: penginapan (nama), rental (nama, nama penyedia), tour guide (nama, kata-kata, wilayah). Urut nama memakai collation agar huruf besar dan kecil tidak terpisah.

**Indeks** ditambahkan untuk kolom yang dipakai menyaring dan mengurutkan.

## Frontend

- `@tanstack/react-query` dipasang; `package-lock.json` dan `yarn.lock` sama-sama diperbarui.
- Semua pembacaan daftar dan detail memakai `useQuery`. Simpan, hapus, ganti role, verifikasi, dan penutupan catatan memakai `useMutation` lalu menyegarkan daftar terkait. Login, daftar, keluar, cek sesi, dan chatbot tidak diubah.
- `window.location.reload()` setelah simpan atau hapus layanan dihilangkan.
- Cache dikosongkan saat keluar dan saat masuk dengan akun lain.
- Hanya tab pesanan yang sedang dibuka yang mengambil data.
- Kartu jumlah layanan di beranda seller memakai `total` dari endpoint daftar (`limit=1`), tanpa mengambil isinya.
- Satu komponen pagination dipakai semua halaman (nomor halaman, sebelumnya/berikutnya, pilihan jumlah di dashboard).
- Halaman, jumlah, pencarian, dan filter disimpan di alamat URL, sehingga tombol kembali dan muat ulang tidak membuang posisi.
- Pencarian menunggu 300 ms setelah ketikan berhenti, supaya tidak cepat terkena batas 500 permintaan per 15 menit.
- Mengubah pencarian, filter, atau jumlah kembali ke halaman 1. Bila halaman terakhir menjadi kosong setelah dihapus, pindah ke halaman sebelumnya.
- Kolom "verifikasi" di tabel user hanya menampilkan status; tombol setujui/tolak pindah ke menu Verifikasi Seller.
- Teks baru tersedia dalam Bahasa Indonesia dan Inggris.

## Lazy loading

- Kode tiap halaman kecuali beranda dimuat saat dibuka (`React.lazy`).
- Gambar kartu di daftar memakai `loading="lazy"`.
- Bila potongan kode gagal dimuat karena ada deploy baru, halaman dimuat ulang satu kali.
- Ukuran JavaScript sebelum dan sesudah dicatat. Sekarang satu berkas sekitar 1,1 MB sebelum dikompres.

## Pengujian

1. Jalankan semua tes yang ada sebelum mengubah kode, sebagai pembanding.
2. Tes backend per endpoint, ditulis lebih dulu: pembagian halaman, batas `limit`, pencarian, filter, hak akses, kepemilikan seller, kontak tersembunyi, bentuk lama tanpa `page`.
3. Tes dengan MongoDB sungguhan di kontainer lokal sementara (`npm run test:db`).
4. `npm test`, `npm run build`, dan `npm run lint` di frontend.
5. Uji di browser terhadap backend lokal dengan data contoh: setiap halaman di cakupan, sebagai admin, seller, dan pembeli, mode terang dan gelap, dua bahasa.

Backend lokal dijalankan dengan `.env` asli diabaikan.

## Diserahkan ke pelaksana

Nama komponen dan berkas, tampilan rinci komponen pagination (mengikuti gaya yang ada), serta cara menggabungkan tiga koleksi di endpoint pembayaran.
