import { useTranslation } from "react-i18next";
import { LegalDocument, LegalPage, type LegalContent } from "@/components/layouts/legal-page";
import { BUSINESS } from "@/data/business";
import "../../i18n/i18n";

const { brand, email, phone, hours } = BUSINESS;

const COPY: Record<"id" | "en", LegalContent> = {
  id: {
    title: "Kebijakan",
    accent: "Refund",
    intro: `Prosedur pembatalan pesanan dan pengembalian dana di ${brand}.`,
    updated: "Terakhir diperbarui: 7 Desember 2026",
    sections: [
      {
        title: "1. Cakupan",
        paragraphs: [
          "Kebijakan ini berlaku untuk pesanan penginapan, rental kendaraan dan supir, serta pemandu wisata yang dibayar melalui platform ini.",
        ],
      },
      {
        title: "2. Pembatalan oleh Pembeli",
        paragraphs: ["Waktu pembatalan dihitung dari saat pengajuan kami terima sampai tanggal mulai layanan."],
        items: [
          "3 hari atau lebih sebelum tanggal layanan: dana dikembalikan 50% dari jumlah yang dibayar.",
          "Kurang dari 3 hari sebelum tanggal layanan: dana hangus dan tidak dapat dikembalikan.",
        ],
      },
      {
        title: "3. Pengembalian Dana 100%",
        items: [
          "Pesanan dibatalkan oleh mitra penyedia layanan atau oleh kami.",
          "Pembayaran terpotong dua kali untuk pesanan yang sama (kelebihan bayar dikembalikan penuh).",
        ],
      },
      {
        title: "4. Tidak Dapat Dikembalikan",
        items: [
          "Pembatalan kurang dari 3 hari sebelum tanggal layanan.",
          "Pembeli tidak hadir pada tanggal layanan tanpa pembatalan.",
          "Layanan sudah digunakan atau sudah selesai diberikan.",
        ],
      },
      {
        title: "5. Cara Mengajukan",
        paragraphs: [
          `Kirim pengajuan ke ${email} atau WhatsApp ${phone} (jam layanan ${hours}) dengan menyertakan:`,
        ],
        items: [
          "Nama dan email akun",
          "Nomor atau rincian pesanan",
          "Bukti pembayaran",
          "Alasan pembatalan",
          "Nomor rekening atau e-wallet atas nama pembayar",
        ],
      },
      {
        title: "6. Lama Proses",
        items: [
          "Pengajuan ditinjau paling lambat 2 hari kerja.",
          "Dana dikirim paling lambat 5 hari kerja setelah pengajuan disetujui.",
          "Hari kerja tidak termasuk Sabtu, Minggu, dan hari libur nasional.",
        ],
      },
      {
        title: "7. Metode dan Biaya",
        items: [
          "Dana dikembalikan melalui transfer bank atau e-wallet atas nama pembayar.",
          "Tidak ada biaya admin tambahan di luar potongan yang disebutkan pada kebijakan ini.",
        ],
      },
      {
        title: "8. Bantuan",
        paragraphs: [`Pertanyaan tentang refund dapat disampaikan ke ${email} atau WhatsApp ${phone}.`],
      },
    ],
  },
  en: {
    title: "Refund",
    accent: "Policy",
    intro: `How order cancellations and refunds work at ${brand}.`,
    updated: "Last updated: 7 December 2026",
    sections: [
      {
        title: "1. Scope",
        paragraphs: [
          "This policy applies to accommodation, vehicle rental and driver, and tour guide orders paid through this platform.",
        ],
      },
      {
        title: "2. Cancellation by the Buyer",
        paragraphs: ["The cancellation time is counted from when we receive your request to the service start date."],
        items: [
          "3 days or more before the service date: 50% of the amount paid is refunded.",
          "Less than 3 days before the service date: the payment is forfeited and not refundable.",
        ],
      },
      {
        title: "3. 100% Refund",
        items: [
          "The order is cancelled by the service partner or by us.",
          "You were charged twice for the same order (the excess payment is refunded in full).",
        ],
      },
      {
        title: "4. Non-refundable",
        items: [
          "Cancellation less than 3 days before the service date.",
          "The buyer does not show up on the service date without cancelling.",
          "The service has been used or has already been delivered.",
        ],
      },
      {
        title: "5. How to Request",
        paragraphs: [
          `Send your request to ${email} or WhatsApp ${phone} (service hours ${hours}) and include:`,
        ],
        items: [
          "Account name and email",
          "Order number or order details",
          "Proof of payment",
          "Reason for cancellation",
          "Bank account or e-wallet number in the payer's name",
        ],
      },
      {
        title: "6. Processing Time",
        items: [
          "Requests are reviewed within 2 business days.",
          "Funds are sent within 5 business days after the request is approved.",
          "Business days exclude Saturdays, Sundays, and national holidays.",
        ],
      },
      {
        title: "7. Method and Fees",
        items: [
          "Refunds are sent by bank transfer or e-wallet in the payer's name.",
          "There is no extra admin fee beyond the deductions stated in this policy.",
        ],
      },
      {
        title: "8. Help",
        paragraphs: [`Questions about refunds can be sent to ${email} or WhatsApp ${phone}.`],
      },
    ],
  },
};

export function RefundPage() {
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
