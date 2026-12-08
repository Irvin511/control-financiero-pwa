import React from 'react';

export type AccentColor = 'teal' | 'sky' | 'amber' | 'coral' | 'emerald' | 'red' | 'slate';

const ACCENT_STYLES: Record<AccentColor, { bar: string; iconBg: string; text: string }> = {
  teal: {
    bar: 'bg-teal-600 dark:bg-teal-500',
    iconBg: 'bg-teal-50 text-teal-700 dark:bg-teal-950/70 dark:text-teal-300',
    text: 'text-teal-700 dark:text-teal-300',
  },
  sky: {
    bar: 'bg-sky-600 dark:bg-sky-500',
    iconBg: 'bg-sky-50 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300',
    text: 'text-sky-700 dark:text-sky-300',
  },
  amber: {
    bar: 'bg-amber-500',
    iconBg: 'bg-amber-50 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300',
    text: 'text-amber-700 dark:text-amber-300',
  },
  coral: {
    bar: 'bg-orange-500',
    iconBg: 'bg-orange-50 text-orange-700 dark:bg-orange-950/70 dark:text-orange-300',
    text: 'text-orange-700 dark:text-orange-300',
  },
  emerald: {
    bar: 'bg-emerald-500',
    iconBg: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
    text: 'text-emerald-700 dark:text-emerald-300',
  },
  red: {
    bar: 'bg-red-600 dark:bg-red-500',
    iconBg: 'bg-red-50 text-red-700 dark:bg-red-950/70 dark:text-red-300',
    text: 'text-red-700 dark:text-red-300',
  },
  slate: {
    bar: 'bg-slate-500',
    iconBg: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    text: 'text-slate-700 dark:text-slate-300',
  },
};

export function KpiCard({
  label,
  value,
  sub,
  accent = 'teal',
  icon,
}: {
  label: string;
  value: string;
  sub?: string;
  accent?: AccentColor;
  icon?: React.ReactNode;
}) {
  const s = ACCENT_STYLES[accent];
  return (
    <div className="relative overflow-hidden rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs transition-shadow hover:shadow-sm">
      <div className={`absolute top-0 left-0 right-0 h-1 ${s.bar}`} />
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {label}
        </span>
        {icon && (
          <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${s.iconBg}`}>
            {icon}
          </div>
        )}
      </div>
      <div className="mt-2 text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white tabular-nums">
        {value}
      </div>
      {sub && (
        <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
          {sub}
        </div>
      )}
    </div>
  );
}

export function SectionCard({
  title,
  subtitle,
  right,
  children,
  className = '',
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 shadow-xs ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2 mb-3.5">
        <div>
          <h2 className="text-[15px] sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {subtitle}
            </p>
          )}
        </div>
        {right && <div className="shrink-0">{right}</div>}
      </div>
      {children}
    </section>
  );
}

export function Badge({
  children,
  variant = 'slate',
  className = '',
}: {
  children: React.ReactNode;
  variant?: 'ok' | 'warn' | 'bad' | 'info' | 'teal' | 'slate';
  className?: string;
}) {
  const styles = {
    ok: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300',
    warn: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300',
    bad: 'bg-red-100 text-red-800 dark:bg-red-950/70 dark:text-red-300',
    info: 'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300',
    teal: 'bg-teal-100 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300',
    slate: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap ${styles[variant]} ${className}`}
    >
      {children}
    </span>
  );
}

export function ProgressBar({
  pct,
  colorClass = 'bg-teal-600',
  heightClass = 'h-2.5',
}: {
  pct: number;
  colorClass?: string;
  heightClass?: string;
}) {
  const safePct = Math.max(0, Math.min(100, pct));
  return (
    <div className={`w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800 ${heightClass}`}>
      <div
        className={`h-full rounded-full transition-all duration-300 ${colorClass}`}
        style={{ width: `${safePct}%` }}
      />
    </div>
  );
}
