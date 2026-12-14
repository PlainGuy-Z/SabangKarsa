import { useTranslation } from "react-i18next";
import { LegalDocument, LegalPage, type LegalContent } from "@/components/layouts/legal-page";
import { BUSINESS } from "@/data/business";
import "../../i18n/i18n";

const { brand, website, address, email, phone, hours } = BUSINESS;

const COPY: Record<"id" | "en", LegalContent> = {
  id: {
    title: "Syarat &",
    accent: "Ketentuan",
    intro: `Aturan penggunaan layanan ${brand} di ${website}.`,
    updated: "Terakhir diperbarui: 7 Desember 2026",
    sections: [
      {
        title: "1. Ketentuan Umum",
        paragraphs: [
          `Dengan membuat akun, memesan, atau menggunakan layanan ${brand}, Anda menyatakan sudah membaca dan menyetujui syarat dan ketentuan ini.`,
        ],
      },
      {
        title: "2. Identitas Usaha",
        items: [
          `Nama usaha: ${brand}`,
          "Bentuk usaha: perorangan",
          `Alamat: ${address}`,
          `Email: ${email}`,
          `Telepon / WhatsApp: ${phone}`,
        ],
      },
      {
        title: "3. Layanan",
        paragraphs: [
          `${brand} adalah platform pemesanan layanan wisata di Sabang yang mempertemukan wisatawan dengan mitra penyedia layanan.`,
          "Layanan yang tersedia:",
        ],
        items: [
          "Pemesanan penginapan",
          "Rental kendaraan dan supir",
          "Pemandu wisata lokal",
          "Informasi destinasi, agenda, dan kuliner (gratis)",
        ],
      },
      {
        title: "4. Batasan Layanan",
        items: [
          "Layanan hanya mencakup wilayah Kota Sabang dan sekitarnya.",
          "Ketersediaan, fasilitas, dan harga mengikuti keterangan pada halaman layanan saat pemesanan dibuat.",
          "Layanan di lapangan dilaksanakan oleh mitra penyedia layanan.",
        ],
      },
      {
        title: "5. Hak dan Kewajiban Pengguna",
        items: [
          "Pengguna berhak menerima layanan sesuai rincian pesanan yang sudah dibayar.",
          "Pengguna berhak menyampaikan pertanyaan, keluhan, dan pengajuan refund.",
          "Pengguna wajib memberikan data yang benar dan menjaga kerahasiaan akunnya.",
          "Pengguna wajib mematuhi aturan mitra penyedia layanan serta hukum dan adat yang berlaku di Aceh.",
          "Pengguna dilarang memakai platform untuk penipuan atau kegiatan yang melanggar hukum.",
        ],
      },
      {
        title: "6. Harga dan Pembayaran",
        items: [
          "Semua harga dinyatakan dalam Rupiah (IDR).",
          "Total yang harus dibayar ditampilkan sebelum pembayaran. Biaya tambahan, bila ada, ditampilkan pada saat yang sama.",
          "Pembayaran diproses melalui mitra payment gateway, atau melalui QRIS merchant kami dengan verifikasi manual, sesuai yang tersedia pada halaman pembayaran.",
          "Pembayaran dianggap sah setelah dikonfirmasi oleh payment gateway, atau setelah bukti bayar QRIS diverifikasi admin, dan status pesanan berubah menjadi lunas.",
          "Pesanan yang tidak dibayar sampai batas waktu pembayaran dianggap batal.",
        ],
      },
      {
        title: "7. Pelaksanaan Layanan",
        items: [
          "Layanan ini berupa jasa, sehingga tidak ada pengiriman barang.",
          "Konfirmasi pesanan tersedia di halaman pesanan setelah pembayaran sah.",
          "Layanan diberikan pada tanggal yang dipilih saat pemesanan dan selesai pada akhir periode pemesanan.",
        ],
      },
      {
        title: "8. Pembatalan dan Refund",
        paragraphs: [
          "Pembatalan dan pengembalian dana mengikuti halaman Kebijakan Refund, yang menjadi bagian dari syarat dan ketentuan ini.",
        ],
      },
      {
        title: "9. Hak Kekayaan Intelektual",
        paragraphs: [
          `Nama, logo, tampilan, dan konten buatan ${brand} tidak boleh disalin atau digunakan untuk kepentingan komersial tanpa izin tertulis. Konten milik mitra atau pihak lain tetap menjadi hak pemiliknya.`,
        ],
      },
      {
        title: "10. Batasan Tanggung Jawab",
        paragraphs: [
          `${brand} tidak bertanggung jawab atas kerugian akibat keadaan di luar kendali, seperti cuaca buruk, bencana alam, gangguan penyeberangan, kebijakan pemerintah, atau gangguan jaringan.`,
          `Tanggung jawab ${brand} atas suatu pesanan paling banyak sebesar nilai pembayaran pesanan tersebut, sejauh diizinkan oleh hukum.`,
        ],
      },
      {
        title: "11. Perubahan Ketentuan",
        paragraphs: [
          "Syarat dan ketentuan ini dapat diperbarui sewaktu-waktu. Versi terbaru ditampilkan di halaman ini. Pesanan yang sudah dibayar mengikuti ketentuan yang berlaku saat pesanan dibuat.",
        ],
      },
      {
        title: "12. Keluhan dan Sengketa",
        paragraphs: [
          `Keluhan disampaikan ke ${email} atau WhatsApp ${phone} pada jam layanan ${hours}. Kami menanggapi paling lambat 2 hari kerja.`,
          "Sengketa diselesaikan lebih dulu secara musyawarah. Jika tidak tercapai kesepakatan, sengketa diselesaikan menurut hukum Republik Indonesia.",
        ],
      },
    ],
  },
  en: {
    title: "Terms &",
    accent: "Conditions",
    intro: `Rules for using ${brand} services on ${website}.`,
    updated: "Last updated: 7 December 2026",
    sections: [
      {
        title: "1. General Terms",
        paragraphs: [
          `By creating an account, booking, or using ${brand} services, you confirm that you have read and agreed to these terms.`,
        ],
      },
      {
        title: "2. Business Identity",
        items: [
          `Business name: ${brand}`,
          "Business form: sole proprietorship",
          `Address: ${address}`,
          `Email: ${email}`,
          `Phone / WhatsApp: ${phone}`,
        ],
      },
      {
        title: "3. Services",
        paragraphs: [
          `${brand} is a booking platform for tourism services in Sabang that connects travellers with service partners.`,
          "Available services:",
        ],
        items: [
          "Accommodation booking",
          "Vehicle rental and driver",
          "Local tour guide",
          "Destination, event, and culinary information (free)",
        ],
      },
      {
        title: "4. Service Limits",
        items: [
          "Services only cover Sabang City and its surroundings.",
          "Availability, facilities, and prices follow the details on the service page at the time of booking.",
          "On-site services are carried out by the service partners.",
        ],
      },
      {
        title: "5. User Rights and Obligations",
        items: [
          "Users are entitled to receive the service as described in their paid order.",
          "Users are entitled to ask questions, file complaints, and request refunds.",
          "Users must provide accurate data and keep their account confidential.",
          "Users must follow the service partner's rules and the laws and customs that apply in Aceh.",
          "Users must not use the platform for fraud or unlawful activities.",
        ],
      },
      {
        title: "6. Prices and Payment",
        items: [
          "All prices are in Indonesian Rupiah (IDR).",
          "The total amount due is shown before payment. Any additional fee is shown at the same time.",
          "Payments are processed by a payment gateway partner, or through our merchant QRIS with manual verification, as offered on the payment page.",
          "A payment is valid once the payment gateway confirms it, or once an admin verifies the QRIS payment proof, and the order status changes to paid.",
          "Orders not paid before the payment deadline are considered cancelled.",
        ],
      },
      {
        title: "7. Service Delivery",
        items: [
          "These are services, so no goods are shipped.",
          "Order confirmation is available on the orders page once payment is valid.",
          "The service is provided on the date chosen at booking and ends at the end of the booking period.",
        ],
      },
      {
        title: "8. Cancellation and Refunds",
        paragraphs: [
          "Cancellations and refunds follow the Refund Policy page, which forms part of these terms.",
        ],
      },
      {
        title: "9. Intellectual Property",
        paragraphs: [
          `The ${brand} name, logo, design, and original content may not be copied or used commercially without written permission. Content owned by partners or other parties remains theirs.`,
        ],
      },
      {
        title: "10. Limitation of Liability",
        paragraphs: [
          `${brand} is not liable for losses caused by events beyond its control, such as bad weather, natural disasters, ferry disruption, government policy, or network failure.`,
          `${brand}'s liability for an order is limited to the amount paid for that order, to the extent permitted by law.`,
        ],
      },
      {
        title: "11. Changes to These Terms",
        paragraphs: [
          "These terms may be updated at any time. The latest version is shown on this page. Paid orders follow the terms in force when the order was made.",
        ],
      },
      {
        title: "12. Complaints and Disputes",
        paragraphs: [
          `Send complaints to ${email} or WhatsApp ${phone} during service hours ${hours}. We respond within 2 business days.`,
          "Disputes are first settled through discussion. If no agreement is reached, they are settled under the laws of the Republic of Indonesia.",
        ],
      },
    ],
  },
};

export function TermsPage() {
  const { i18n } = useTranslation();
  const english = i18n.language.toLowerCase().startsWith("en");
  const content = COPY[english ? "en" : "id"];

  return (
    <LegalPage content={content}>
      <LegalDocument
        sections={content.sections}
        updated={content.updated}
        tocLabel={english ? "Contents" : "Daftar isi"}
      />
    </LegalPage>
  );
}
