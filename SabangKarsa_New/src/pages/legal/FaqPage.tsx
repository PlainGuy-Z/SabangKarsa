import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { LegalPage, SectionBody, type LegalContent } from "@/components/layouts/legal-page";
import { BUSINESS } from "@/data/business";
import "../../i18n/i18n";

const { brand, address, email, phone, hours } = BUSINESS;

const COPY: Record<"id" | "en", LegalContent> = {
  id: {
    title: "FAQ",
    accent: brand,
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
          `${brand} dijalankan sebagai usaha perorangan, beralamat di ${address}.`,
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
          "Pembayaran dilakukan dalam Rupiah melalui mitra payment gateway atau QRIS, sesuai yang tampil di halaman pembayaran. Selesaikan sebelum batas waktunya. Untuk QRIS, unggah bukti bayar agar diverifikasi admin.",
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
    accent: brand,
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
          `${brand} is run as a sole proprietorship located at ${address}.`,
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
          "Payments are made in Rupiah through a payment gateway partner or QRIS, as shown on the payment page. Finish before the deadline. For QRIS, upload your payment proof so an admin can verify it.",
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
  const english = i18n.language.toLowerCase().startsWith("en");
  const content = COPY[english ? "en" : "id"];
  const reduceMotion = useReducedMotion();
  // Hanya satu jawaban yang terbuka; null berarti semua tertutup.
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <LegalPage content={content}>
      <div className="mx-auto max-w-3xl">
        <div className="space-y-4">
          {content.sections.map((section, index) => {
            const open = openIndex === index;
            return (
              <div
                key={section.title}
                className={`rounded-2xl border border-emerald-900/10 bg-card transition-shadow dark:border-white/10 ${
                  open ? "shadow-lg" : "shadow-sm"
                }`}
              >
                <h2>
                  <button
                    type="button"
                    id={`tanya-${index}`}
                    aria-expanded={open}
                    aria-controls={`jawab-${index}`}
                    onClick={() => setOpenIndex(open ? null : index)}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 rounded-2xl p-5 text-left font-serif text-lg font-bold text-foreground md:px-6 md:text-xl"
                  >
                    {section.title}
                    <ChevronDown
                      aria-hidden="true"
                      className={`h-5 w-5 shrink-0 text-emerald-600 transition-transform duration-300 motion-reduce:transition-none ${
                        open ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                </h2>
                <AnimatePresence initial={false}>
                  {open && (
                    <motion.div
                      id={`jawab-${index}`}
                      role="region"
                      aria-labelledby={`tanya-${index}`}
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: reduceMotion ? 0 : 0.3, ease: "easeInOut" }}
                      className="overflow-hidden"
                    >
                      <div className="px-5 pb-6 md:px-6">
                        <SectionBody section={section} />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>

        <p className="mt-10 text-center text-muted-foreground">
          {english ? "Still have a question? " : "Masih ada pertanyaan? "}
          <Link to="/kontak" className="font-semibold text-foreground underline underline-offset-4">
            {english ? "Contact us" : "Hubungi kami"}
          </Link>
        </p>
        <p className="mt-3 text-center text-sm text-muted-foreground">{content.updated}</p>
      </div>
    </LegalPage>
  );
}
