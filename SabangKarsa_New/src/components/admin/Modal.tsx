// Satu bentuk rincian untuk semua daftar admin: ikon mata, lalu modal.
import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Eye, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import "../../i18n/i18n";

export function DetailButton({ label, onClick }: { label: string; onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      title={t("ad-detail")}
      aria-label={`${t("ad-detail")}: ${label}`}
      onClick={(event) => {
        event.stopPropagation(); // baris juga bisa diklik
        onClick();
      }}
      className="ring-admin flex h-9 w-9 items-center justify-center rounded-lg border border-admin text-admin-muted transition-colors hover:bg-admin-accent-soft hover:text-admin"
    >
      <Eye className="h-4 w-4" />
    </button>
  );
}

export function Modal({ title, subtitle, onClose, footer, children }: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const titleId = useId();
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  // Fokus masuk ke modal, Esc menutupnya, lalu fokus kembali ke tombol yang membukanya.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close.current();
      if (event.key !== "Tab" || !box.current) return;
      const items = box.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), textarea, input, select");
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === box.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      before?.focus();
    };
  }, []);

  // Ditaruh di body agar berada di atas menu samping dan tombol melayang.
  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-end justify-center bg-black/60 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="flex max-h-[92vh] w-full max-w-xl flex-col rounded-t-2xl border border-admin bg-admin-card shadow-xl outline-none sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-admin px-5 py-4">
          <div>
            <h2 id={titleId} className="text-base font-semibold text-admin">{title}</h2>
            {subtitle && <p className="text-sm text-admin-muted">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label={t("ad-close")} className="ring-admin rounded-lg p-2 text-admin-muted hover:bg-admin hover:text-admin">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="space-y-5 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="border-t border-admin px-5 py-4">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

export function Details({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
      {items.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-admin-muted">{label}</dt>
          <dd className="break-words font-medium text-admin">{value || "-"}</dd>
        </div>
      ))}
    </dl>
  );
}
