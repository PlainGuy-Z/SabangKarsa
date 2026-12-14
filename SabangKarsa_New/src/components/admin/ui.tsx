// Bagian kecil yang dipakai bersama oleh semua halaman admin.
import type { ReactNode } from "react";
import { ChevronDown, ListFilter, Search, X } from "lucide-react";

export const tableHead = "px-4 py-3 text-left text-xs font-semibold text-admin-muted";
export const tableRow = "align-top text-admin transition-colors hover:bg-admin";

export function Panel({ title, count, subtitle, toolbar, footer, children }: {
  title: string;
  count?: number;
  subtitle?: string;
  toolbar?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-admin bg-admin-card shadow-sm">
      <div className="space-y-4 border-b border-admin px-5 py-4">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-admin">
            {title}
            {!!count && <span className="rounded-full bg-admin-accent-soft px-2 py-0.5 text-xs font-semibold text-admin-accent">{count}</span>}
          </h2>
          {subtitle && <p className="mt-0.5 text-sm text-admin-muted">{subtitle}</p>}
        </div>
        {toolbar}
      </div>
      {children}
      {footer && <div className="border-t border-admin px-4">{footer}</div>}
    </section>
  );
}

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

const countPill = (on: boolean) =>
  `rounded-full px-1.5 text-xs font-semibold leading-5 ${on ? "bg-black/25 text-white" : "bg-admin-accent-soft text-admin-accent"}`;

// Saringan isi daftar. Di layar lebar semua pilihan terlihat; di ponsel jadi satu kolom bertanda saringan.
export function FilterBar<T extends string>({ label, options, value, onChange }: {
  label: string;
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <>
      <div className="relative flex h-10 w-full items-center gap-2 rounded-lg border border-admin bg-admin pl-3 text-sm sm:hidden">
        <ListFilter aria-hidden className="h-4 w-4 flex-none text-admin-muted" />
        <span aria-hidden className="text-admin-muted">{label}</span>
        <select
          value={value}
          onChange={(e) => onChange(e.target.value as T)}
          aria-label={label}
          className="ring-admin h-full min-w-0 flex-1 appearance-none rounded-lg bg-transparent pr-9 text-right font-semibold text-admin [text-align-last:right]"
        >
          {options.map((option) => (
            <option key={option.value} value={option.value} className="bg-admin-card text-admin">
              {option.count ? `${option.label} (${option.count})` : option.label}
            </option>
          ))}
        </select>
        <ChevronDown aria-hidden className="pointer-events-none absolute right-3 h-4 w-4 text-admin-muted" />
      </div>
      <div role="group" aria-label={label} className="hidden max-w-full flex-wrap gap-1 rounded-lg border border-admin bg-admin p-1 sm:inline-flex">
        {options.map((option) => {
          const on = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(option.value)}
              className={`ring-admin flex h-8 items-center gap-2 rounded-md px-3 text-sm font-medium transition-colors ${
                on ? "bg-admin-accent text-white shadow-sm" : "text-admin-muted hover:bg-admin-card hover:text-admin"
              }`}
            >
              {option.label}
              {!!option.count && <span className={countPill(on)}>{option.count}</span>}
            </button>
          );
        })}
      </div>
    </>
  );
}

// Pindah bagian halaman: bergaris bawah, supaya tidak tertukar dengan saringan.
export function Tabs<T extends string>({ label, options, value, onChange }: {
  label: string;
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex border-b border-admin">
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(option.value)}
            className={`ring-admin -mb-px flex flex-1 items-center justify-center gap-2 border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors sm:flex-none sm:px-4 ${
              on ? "border-current text-admin-accent" : "border-transparent text-admin-muted hover:text-admin"
            }`}
          >
            {option.label}
            {!!option.count && <span className="rounded-full bg-admin-accent-soft px-1.5 text-xs leading-5 text-admin-accent">{option.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function SearchField({ value, onChange, placeholder, clearLabel }: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  clearLabel: string;
}) {
  return (
    <label className="relative block w-full flex-1 sm:w-auto sm:min-w-56">
      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-admin-muted" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="ring-admin h-10 w-full rounded-lg border border-admin bg-admin pl-9 pr-9 text-sm text-admin placeholder:text-admin-muted [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button type="button" onClick={() => onChange("")} aria-label={clearLabel} className="ring-admin absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-admin-muted hover:text-admin">
          <X className="h-4 w-4" />
        </button>
      )}
    </label>
  );
}

const TONES = {
  neutral: "border border-admin bg-admin text-admin-muted",
  accent: "bg-admin-accent-soft text-admin-accent",
  solid: "bg-admin-accent text-white",
  warning: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300",
  danger: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
};

export type Tone = keyof typeof TONES;

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${TONES[tone]}`}>
      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

export function Person({ name, detail }: { name: string; detail?: string }) {
  return (
    <div className="flex items-center gap-3">
      <span aria-hidden className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-admin-accent-soft text-sm font-semibold text-admin-accent">
        {name.trim().charAt(0).toUpperCase() || "?"}
      </span>
      <div className="min-w-0">
        <div className="font-medium text-admin">{name}</div>
        {detail && <div className="text-xs text-admin-muted">{detail}</div>}
      </div>
    </div>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="px-5 py-10 text-center text-sm text-admin-muted">{children}</p>;
}
