import { Clock, Instagram, Mail, MapPin, Phone, User } from "lucide-react";
import { useTranslation } from "react-i18next";
import { LegalPage } from "@/components/layouts/legal-page";
import { BUSINESS } from "@/data/business";
import "../../i18n/i18n";

const COPY = {
  id: {
    title: "Kontak",
    intro: `Hubungi ${BUSINESS.brand} untuk pertanyaan, bantuan pemesanan, keluhan, atau pengajuan refund.`,
    updated: "Terakhir diperbarui: 7 Desember 2026",
    owner: "Pemilik usaha",
    ownerNote: "Usaha perorangan",
    email: "Email",
    phone: "Telepon / WhatsApp",
    address: "Alamat usaha",
    hours: "Jam layanan",
    note: "Pesan yang masuk di luar jam layanan dijawab pada jam layanan berikutnya.",
  },
  en: {
    title: "Contact",
    intro: `Contact ${BUSINESS.brand} for questions, booking help, complaints, or refund requests.`,
    updated: "Last updated: 7 December 2026",
    owner: "Business owner",
    ownerNote: "Sole proprietorship",
    email: "Email",
    phone: "Phone / WhatsApp",
    address: "Business address",
    hours: "Service hours",
    note: "Messages received outside service hours are answered during the next service hours.",
  },
};

export function ContactPage() {
  const { i18n } = useTranslation();
  const copy = COPY[i18n.language.toLowerCase().startsWith("en") ? "en" : "id"];
  const link = "underline underline-offset-4 hover:text-foreground";

  const rows = [
    {
      icon: Mail,
      label: copy.email,
      value: (
        <a className={link} href={`mailto:${BUSINESS.email}`}>
          {BUSINESS.email}
        </a>
      ),
    },
    {
      icon: Phone,
      label: copy.phone,
      value: (
        <>
          <a className={link} href={BUSINESS.phoneUrl}>
            {BUSINESS.phone}
          </a>
          {" · "}
          <a className={link} href={BUSINESS.whatsappUrl} target="_blank" rel="noreferrer">
            WhatsApp
          </a>
        </>
      ),
    },
    {
      icon: Instagram,
      label: "Instagram",
      value: (
        <a className={link} href={BUSINESS.instagramUrl} target="_blank" rel="noreferrer">
          {BUSINESS.instagram}
        </a>
      ),
    },
    { icon: MapPin, label: copy.address, value: BUSINESS.address },
    { icon: Clock, label: copy.hours, value: BUSINESS.hours },
    { icon: User, label: copy.owner, value: `${BUSINESS.owner} (${copy.ownerNote})` },
  ];

  return (
    <LegalPage content={copy}>
      <dl className="divide-y divide-border rounded-2xl border border-border bg-card">
        {rows.map(({ icon: Icon, label, value }) => (
          <div key={label} className="flex gap-4 p-5">
            <Icon aria-hidden="true" className="mt-1 h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-400" />
            <div className="min-w-0">
              <dt className="font-semibold text-foreground">{label}</dt>
              <dd className="break-words text-muted-foreground">{value}</dd>
            </div>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted-foreground">{copy.note}</p>
    </LegalPage>
  );
}
