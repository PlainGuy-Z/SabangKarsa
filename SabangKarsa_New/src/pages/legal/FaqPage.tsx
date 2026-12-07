import { useTranslation } from "react-i18next";
import { LegalPage, LegalSections, type LegalContent } from "@/components/layouts/legal-page";
import { BUSINESS } from "@/data/business";
import "../../i18n/i18n";

const { brand, owner, address, email, phone, hours } = BUSINESS;

const COPY: Record<"id" | "en", LegalContent> = {
  id: {
    title: "FAQ",
    intro: `Pertanyaan yang sering diajukan tentang ${brand}.`,
    updated: "Terakhir diperbarui: 7 Desember 2026",
    sections: [
      {
        title: `Apa itu ${brand}?`,
        paragraphs: [
          `${brand} adalah platform wisata Sabang. Anda dapat memesan penginapan, rental kendaraan dan supir, serta pemandu wisata lokal, dan membaca informasi destinasi, agenda, serta kuliner.`,
        ],
      },
      {
        title: `Apakah ${brand} usaha resmi?`,
        paragraphs: [
          `${brand} dijalankan sebagai usaha perorangan atas nama ${owner}, beralamat di ${address}.`,
        ],
      },
      {
        title: "Bagaimana cara memesan?",
        items: [
          "Daftar atau masuk ke akun Anda.",
          "Pilih penginapan, rental, atau pemandu wisata.",
          "Isi tanggal dan rincian pesanan, lalu periksa total harganya.",
          "Lanjutkan ke pembayaran.",
          "Pantau status pesanan di menu Pesanan Saya.",
        ],
      },
      {
        title: "Bagaimana cara membayar?",
        paragraphs: [
          "Pembayaran dilakukan dalam Rupiah melalui mitra payment gateway. Pilih salah satu metode yang tersedia pada halaman pembayaran dan selesaikan sebelum batas waktunya.",
        ],
      },
      {
        title: "Bisakah pesanan dibatalkan?",
        paragraphs: [
          "Bisa. Pembatalan 3 hari atau lebih sebelum tanggal layanan mendapat pengembalian 50%. Kurang dari 3 hari, dana hangus. Jika dibatalkan oleh penyedia layanan, dana kembali 100%. Rinciannya ada di halaman Kebijakan Refund.",
        ],
      },
      {
        title: "Berapa lama dana refund diterima?",
        paragraphs: ["Dana dikirim paling lambat 5 hari kerja setelah pengajuan disetujui."],
      },
      {
        title: "Bagaimana data saya dilindungi?",
        items: [
          "Kata sandi disimpan dalam bentuk terenkripsi satu arah (hash), bukan teks asli.",
          "Data pembayaran seperti nomor kartu diisi di halaman payment gateway dan tidak kami simpan.",
          "Data pesanan hanya dibagikan kepada pihak yang diperlukan untuk memprosesnya, yaitu mitra penyedia layanan dan payment gateway.",
        ],
      },
      {
        title: "Bagaimana cara menghubungi kami?",
        paragraphs: [
          `Email ${email} atau telepon / WhatsApp ${phone}, pada jam layanan ${hours}.`,
        ],
      },
    ],
  },
  en: {
    title: "FAQ",
    intro: `Frequently asked questions about ${brand}.`,
    updated: "Last updated: 7 December 2026",
    sections: [
      {
        title: `What is ${brand}?`,
        paragraphs: [
          `${brand} is a tourism platform for Sabang. You can book accommodation, vehicle rental and driver, and local tour guides, and read about destinations, events, and food.`,
        ],
      },
      {
        title: `Is ${brand} a legitimate business?`,
        paragraphs: [
          `${brand} is run as a sole proprietorship owned by ${owner}, located at ${address}.`,
        ],
      },
      {
        title: "How do I book?",
        items: [
          "Register or log in to your account.",
          "Choose an accommodation, rental, or tour guide.",
          "Enter your dates and order details, then check the total price.",
          "Continue to payment.",
          "Follow your order status in the My Orders menu.",
        ],
      },
      {
        title: "How do I pay?",
        paragraphs: [
          "Payments are made in Rupiah through a payment gateway partner. Choose one of the methods on the payment page and finish before the deadline.",
        ],
      },
      {
        title: "Can I cancel an order?",
        paragraphs: [
          "Yes. Cancelling 3 days or more before the service date gets a 50% refund. With less than 3 days, the payment is forfeited. If the service provider cancels, you get a 100% refund. See the Refund Policy page for details.",
        ],
      },
      {
        title: "How long does a refund take?",
        paragraphs: ["Funds are sent within 5 business days after the request is approved."],
      },
      {
        title: "How is my data protected?",
        items: [
          "Passwords are stored as one-way hashes, never as plain text.",
          "Payment details such as card numbers are entered on the payment gateway's page and are not stored by us.",
          "Order data is only shared with those who need it to process the order: the service partner and the payment gateway.",
        ],
      },
      {
        title: "How do I contact you?",
        paragraphs: [`Email ${email} or call / WhatsApp ${phone} during service hours ${hours}.`],
      },
    ],
  },
};

export function FaqPage() {
  const { i18n } = useTranslation();
  const content = COPY[i18n.language.toLowerCase().startsWith("en") ? "en" : "id"];

  return (
    <LegalPage content={content}>
      <LegalSections sections={content.sections} />
    </LegalPage>
  );
}
