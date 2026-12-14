import type { LucideIcon } from 'lucide-react';

export interface Stat {
  title: string;
  value: number;
  icon: LucideIcon;
  onClick: () => void;
  active?: boolean;
  attention?: boolean; // ada yang menunggu dikerjakan
}

// Satu baris angka yang juga pintasan: diklik, langsung ke daftar yang dihitungnya.
export function StatStrip({ stats }: { stats: Stat[] }) {
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-admin bg-border shadow-sm lg:grid-cols-4">
      {stats.map(({ title, value, icon: Icon, onClick, active, attention }) => (
        <button
          key={title}
          type="button"
          onClick={onClick}
          aria-pressed={active}
          className={`ring-admin group relative flex flex-col items-start gap-2 p-4 text-left sm:flex-row sm:items-center sm:gap-4 sm:p-5 transition-colors ${active ? "bg-admin-accent-soft" : "bg-admin-card hover:bg-admin"}`}
        >
          <span className={`flex h-11 w-11 flex-none items-center justify-center rounded-lg ${attention && value > 0 ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300" : "bg-admin-accent-soft text-admin-accent"}`}>
            <Icon className="h-5 w-5" />
          </span>
          <span className="min-w-0">
            <span className="block text-2xl font-bold tabular-nums text-admin">{value}</span>
            <span className="block text-sm text-admin-muted">{title}</span>
          </span>
          {active && <span aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 bg-admin-accent" />}
        </button>
      ))}
    </div>
  );
}
