import { useEffect, type ReactNode } from "react";
import { Navbar } from "@/components/layouts/navbar";
import { Footer } from "@/components/layouts/footer";

export type LegalSection = {
  title: string;
  paragraphs?: string[];
  items?: string[];
};

export type LegalContent = {
  title: string;
  intro: string;
  updated: string;
  sections: LegalSection[];
};

export function LegalPage({
  content,
  children,
}: {
  content: Omit<LegalContent, "sections">;
  children: ReactNode;
}) {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <Navbar id="navbar" />

      <header className="[background:linear-gradient(to_right,oklch(0.4771_0.0777_205.67),oklch(0.5809_0.0963_194.83))] text-white">
        <div className="mx-auto max-w-3xl px-5 pt-36 pb-12">
          <h1 className="text-3xl md:text-5xl font-bold mb-4">{content.title}</h1>
          <p className="text-base md:text-lg leading-relaxed">{content.intro}</p>
          <p className="mt-4 text-sm text-white/80">{content.updated}</p>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 py-12 space-y-10">{children}</main>

      <Footer />
    </div>
  );
}

export function LegalSections({ sections }: { sections: LegalSection[] }) {
  return sections.map((section) => (
    <section key={section.title}>
      <h2 className="text-xl md:text-2xl font-bold text-foreground mb-3">
        {section.title}
      </h2>
      {section.paragraphs?.map((text) => (
        <p key={text} className="mb-3 leading-relaxed text-muted-foreground">
          {text}
        </p>
      ))}
      {section.items && (
        <ul className="list-disc space-y-2 pl-5 leading-relaxed text-muted-foreground">
          {section.items.map((text) => (
            <li key={text} className="break-words">
              {text}
            </li>
          ))}
        </ul>
      )}
    </section>
  ));
}
