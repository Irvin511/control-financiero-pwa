import { useMemo } from 'react';
import { CalendarRange, Flame } from 'lucide-react';
import type { RecurringExpense } from '../types/finance';
import { fmtMXN } from '../utils/format';
import { Badge, ProgressBar, SectionCard } from './ui/Primitives';
import { BankLogo } from './ui/BankLogo';

interface FixedWeeklySummaryCardProps {
  items: RecurringExpense[];
}

const WEEKS = [
  { id: 1, label: 'Semana 1', range: 'Días 1–7', min: 1, max: 7 },
  { id: 2, label: 'Semana 2', range: 'Días 8–14', min: 8, max: 14 },
  { id: 3, label: 'Semana 3', range: 'Días 15–21', min: 15, max: 21 },
  { id: 4, label: 'Semana 4', range: 'Días 22–31', min: 22, max: 31 },
];

export function FixedWeeklySummaryCard({ items }: FixedWeeklySummaryCardProps) {
  const summary = useMemo(() => {
    const buckets = WEEKS.map((w) => {
      const matched = items.filter((it) => it.diaCobro >= w.min && it.diaCobro <= w.max);
      const total = Math.round(
        matched.reduce((s, it) => s + (it.frecuencia === 'Bimestral' ? it.monto / 2 : it.monto), 0) * 100
      ) / 100;
      const totalBruto = Math.round(matched.reduce((s, it) => s + it.monto, 0) * 100) / 100;
      return { ...w, matched, total, totalBruto };
    });

    const maxTotal = Math.max(1, ...buckets.map((b) => b.totalBruto));
    const heaviest = [...buckets].sort((a, b) => b.totalBruto - a.totalBruto)[0];
    const totalMensual = Math.round(buckets.reduce((s, b) => s + b.total, 0) * 100) / 100;

    return { buckets, maxTotal, heaviest, totalMensual };
  }, [items]);

  if (items.length === 0) return null;

  return (
    <SectionCard
      title="Resumen de Gastos Fijos por Semana (Anticipa semanas pesadas)"
      subtitle="Distribución de tus cobros recurrentes a lo largo del mes para que sepas qué semana pega más fuerte"
      right={
        summary.heaviest && summary.heaviest.totalBruto > 0 ? (
          <Badge variant="warn">
            <Flame className="h-3 w-3" />
            Más pesada: {summary.heaviest.label} ({fmtMXN(summary.heaviest.totalBruto)})
          </Badge>
        ) : (
          <CalendarRange className="h-4 w-4 text-[#635bff]" />
        )
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {summary.buckets.map((b) => {
          const isHeavy = summary.heaviest && b.id === summary.heaviest.id && b.totalBruto > 0;
          return (
            <div
              key={b.id}
              className={`rounded-2xl border p-3 flex flex-col justify-between gap-2.5 ${
                isHeavy
                  ? 'border-amber-300 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/25'
                  : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-extrabold text-[#0a2540] dark:text-white">{b.label}</span>
                  <span className="text-[10.5px] font-semibold text-slate-500">{b.range}</span>
                </div>
                <div className="mt-1 text-base font-extrabold tabular-nums text-[#0a2540] dark:text-white">
                  {fmtMXN(b.totalBruto)}
                </div>
                <div className="mt-1.5">
                  <ProgressBar
                    pct={(b.totalBruto / summary.maxTotal) * 100}
                    heightClass="h-1.5"
                    colorClass={isHeavy ? 'bg-amber-500' : 'bg-gradient-to-r from-[#635bff] to-[#00b4d8]'}
                  />
                </div>
              </div>

              {b.matched.length === 0 ? (
                <div className="text-[11px] text-slate-500">Semana ligera (sin cobros fijos).</div>
              ) : (
                <div className="space-y-1.5 border-t border-slate-200/70 dark:border-slate-800 pt-2">
                  {b.matched.map((it) => (
                    <div key={it.id} className="flex items-center justify-between gap-1.5 text-[11px]">
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        <BankLogo tarjeta={it.tarjeta} size="xs" />
                        <span className="truncate font-semibold text-slate-700 dark:text-slate-200">
                          Día {it.diaCobro} · {it.nombre}
                        </span>
                      </span>
                      <span className="shrink-0 font-bold tabular-nums text-[#0a2540] dark:text-white">
                        {fmtMXN(it.monto)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </SectionCard>
  );
}
