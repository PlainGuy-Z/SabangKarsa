import { ArrowUpRight, Clock, Mail, MapPin, MessageCircle, Phone, User } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { LegalPage } from "@/components/layouts/legal-page";
import { BUSINESS } from "@/data/business";
import "../../i18n/i18n";

const COPY = {
  id: {
    title: "Hubungi",
    accent: "Kami",
    intro: `Hubungi ${BUSINESS.brand} untuk pertanyaan, bantuan pemesanan, keluhan, atau pengajuan refund.`,
    heading: "Ada yang bisa kami bantu?",
    lead: "Pilih cara yang paling nyaman. Pesan di luar jam layanan dijawab pada jam layanan berikutnya.",
    whatsapp: "Chat lewat WhatsApp",
    phone: "Telepon",
    email: "Email",
    visit: "Alamat usaha",
    hours: "Jam layanan",
    owner: "Pemilik usaha",
    ownerNote: "usaha perorangan",
    map: "Buka di Google Maps",
    more: "Mungkin jawabannya sudah ada di",
    faq: "FAQ",
    refund: "Kebijakan Refund",
    and: "atau",
  },
  en: {
    title: "Contact",
    accent: "Us",
    intro: `Contact ${BUSINESS.brand} for questions, booking help, complaints, or refund requests.`,
    heading: "How can we help?",
    lead: "Pick whichever suits you. Messages outside service hours are answered during the next service hours.",
    whatsapp: "Chat on WhatsApp",
    phone: "Phone",
    email: "Email",
    visit: "Business address",
    hours: "Service hours",
    owner: "Business owner",
    ownerNote: "sole proprietorship",
    map: "Open in Google Maps",
    more: "Your answer may already be in the",
    faq: "FAQ",
    refund: "Refund Policy",
    and: "or the",
  },
};

const MAP_URL = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(BUSINESS.address)}`;

export function ContactPage() {
  const { i18n } = useTranslation();
  const copy = COPY[i18n.language.toLowerCase().startsWith("en") ? "en" : "id"];

  const channels = [
    { icon: MessageCircle, label: copy.whatsapp, value: BUSINESS.phone, href: BUSINESS.whatsappUrl, external: true },
    { icon: Phone, label: copy.phone, value: BUSINESS.phone, href: BUSINESS.phoneUrl, external: false },
    { icon: Mail, label: copy.email, value: BUSINESS.email, href: `mailto:${BUSINESS.email}`, external: false },
  ];

  return (
    <LegalPage content={copy}>
      <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
        <div>
          <h2 className="mb-3 font-serif text-3xl font-bold text-foreground md:text-4xl">{copy.heading}</h2>
          <p className="mb-8 leading-relaxed text-muted-foreground">{copy.lead}</p>

          <ul className="space-y-4">
            {channels.map(({ icon: Icon, label, value, href, external }) => (
              <li key={label}>
                <a
                  href={href}
                  target={external ? "_blank" : undefined}
                  rel={external ? "noreferrer" : undefined}
                  className="group flex items-center gap-4 rounded-2xl border border-emerald-900/10 dark:border-white/20 bg-card p-4 shadow-sm transition-shadow hover:shadow-lg md:p-5"
                >
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                    <Icon aria-hidden="true" className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-foreground">{label}</span>
                    <span className="block break-words text-muted-foreground">{value}</span>
                  </span>
                  <ArrowUpRight
                    aria-hidden="true"
                    className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                  />
                </a>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative isolate flex min-h-[520px] flex-col justify-end overflow-hidden rounded-2xl bg-emerald-950 shadow-lg">
          <img
            src="/assets/destinasi/pantaianoiitam.webp"
            alt=""
            loading="lazy"
            className="absolute inset-0 -z-20 h-full w-full object-cover object-[55%_center]"
          />
          <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/90 via-black/55 to-transparent" />

          <dl className="space-y-5 p-6 text-white md:p-8">
            <div className="flex gap-3">
              <MapPin aria-hidden="true" className="mt-1 h-5 w-5 shrink-0 text-emerald-300" />
              <div>
                <dt className="font-serif text-lg font-bold">{copy.visit}</dt>
                <dd className="text-white/90">{BUSINESS.address}</dd>
              </div>
            </div>
            <div className="flex gap-3">
              <Clock aria-hidden="true" className="mt-1 h-5 w-5 shrink-0 text-emerald-300" />
              <div>
                <dt className="font-serif text-lg font-bold">{copy.hours}</dt>
                <dd className="text-white/90">{BUSINESS.hours}</dd>
              </div>
            </div>
            <div className="flex gap-3">
              <User aria-hidden="true" className="mt-1 h-5 w-5 shrink-0 text-emerald-300" />
              <div>
                <dt className="font-serif text-lg font-bold">{copy.owner}</dt>
                <dd className="text-white/90">
                  {BUSINESS.owner}, {copy.ownerNote}
                </dd>
              </div>
            </div>
          </dl>

          <div className="px-6 pb-6 md:px-8 md:pb-8">
            <a
              href={MAP_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-emerald-900 transition-colors hover:bg-emerald-50"
            >
              {copy.map}
              <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
            </a>
          </div>
        </div>
      </div>

      <p className="mt-12 text-center text-muted-foreground">
        {copy.more}{" "}
        <Link to="/faq" className="font-semibold text-foreground underline underline-offset-4">
          {copy.faq}
        </Link>{" "}
        {copy.and}{" "}
        <Link to="/kebijakan-refund" className="font-semibold text-foreground underline underline-offset-4">
          {copy.refund}
        </Link>
        .
      </p>
    </LegalPage>
  );
}
