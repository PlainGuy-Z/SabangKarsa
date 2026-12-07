import { useEffect, type ReactNode } from "react";
import { motion } from "framer-motion";
import { Navbar } from "@/components/layouts/navbar";
import { Footer } from "@/components/layouts/footer";
import "../../pages/explore.css";

export type LegalSection = {
  title: string;
  paragraphs?: string[];
  items?: string[];
};

export type LegalHeading = {
  title: string;
  accent: string;
  intro: string;
};

export type LegalContent = LegalHeading & {
  updated: string;
  sections: LegalSection[];
};

// Hero dan kerangka halaman mengikuti halaman Destinasi dan Agenda.
export function LegalPage({
  content,
  children,
}: {
  content: LegalHeading;
  children: ReactNode;
}) {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="explore-page min-h-screen bg-background">
      <Navbar id="navbar" />

      <section className="relative h-[50vh] min-h-[400px] overflow-hidden">
        <div className="absolute inset-0">
          <img
            src="/assets/destinasi/pantaiiboih.webp"
            alt=""
            className="w-full h-full object-cover scale-110"
          />
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/40 to-black/20" />
        <div className="absolute inset-0 bg-gradient-to-r from-black/30 via-transparent to-black/30" />

        <div className="relative z-10 h-full flex items-center justify-center text-center text-white px-4 pt-16">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
            className="max-w-4xl mx-auto"
          >
            <h1 className="text-4xl md:text-6xl font-serif font-bold mb-6">
              {content.title} <span className="text-emerald-300">{content.accent}</span>
            </h1>
            <p className="text-lg md:text-xl text-white/90 max-w-2xl mx-auto">{content.intro}</p>
          </motion.div>
        </div>
      </section>

      <main className="px-4 py-12 md:py-16">
        <div className="container mx-auto max-w-6xl">{children}</div>
      </main>

      <Footer />
    </div>
  );
}

export function SectionBody({ section }: { section: LegalSection }) {
  return (
    <div className="space-y-3 leading-relaxed text-muted-foreground">
      {section.paragraphs?.map((text) => <p key={text}>{text}</p>)}
      {section.items && (
        <ul className="list-disc space-y-2 pl-5 marker:text-emerald-600">
          {section.items.map((text) => (
            <li key={text} className="break-words">
              {text}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Dokumen panjang: daftar isi di samping (layar lebar) dan isi dalam satu kartu.
export function LegalDocument({
  sections,
  updated,
  tocLabel,
}: {
  sections: LegalSection[];
  updated: string;
  tocLabel: string;
}) {
  return (
    <div className="grid gap-10 lg:grid-cols-[250px_minmax(0,1fr)]">
      <nav aria-label={tocLabel} className="hidden lg:block">
        <div className="sticky top-32">
          <p className="font-serif text-lg font-bold text-foreground mb-3">{tocLabel}</p>
          <ul className="space-y-1 text-sm">
            {sections.map((section, index) => (
              <li key={section.title}>
                <a
                  href={`#bagian-${index + 1}`}
                  className="block rounded-lg px-3 py-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  {section.title}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </nav>

      <article className="rounded-2xl border border-emerald-900/10 dark:border-white/10 bg-card p-6 shadow-lg md:p-10">
        <p className="mb-6 text-sm text-muted-foreground">{updated}</p>
        <div className="divide-y divide-emerald-900/10 dark:divide-white/10">
          {sections.map((section, index) => (
            <section
              key={section.title}
              id={`bagian-${index + 1}`}
              className="scroll-mt-32 py-8 first:pt-0 last:pb-0"
            >
              <h2 className="mb-4 font-serif text-xl font-bold text-foreground md:text-2xl">
                {section.title}
              </h2>
              <SectionBody section={section} />
            </section>
          ))}
        </div>
      </article>
    </div>
  );
}
