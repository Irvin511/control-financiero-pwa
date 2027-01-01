import { useMemo, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import type { DashboardData } from '../types/finance';
import { fmtMXN } from '../utils/format';
import { SectionCard } from './ui/Primitives';

const DAYS_ES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const ORDER_MON_SUN = [1, 2, 3, 4, 5, 6, 0];

export function WeekdayQuincenaCard({ data }: { data: DashboardData }) {
  const [mode, setMode] = useState<'week' | 'quincena'>('week');

  const stats = useMemo(() => {
    const movs = (data.movimientosContado || []).filter(
      (m) => Number(m.monto) > 0 && m.fecha && m.fecha.length >= 10
    );

    // 1. Por día de la semana (promedio por día activo)
    const byDow: Record<number, { total: number; dates: Set<string>; count: number }> = {};
    for (let i = 0; i < 7; i++) byDow[i] = { total: 0, dates: new Set<string>(), count: 0 };

    // 2. Por bloque de quincena: días 1-3 post-pago (1-3 y 15-18), 4-10 (4-10 y 19-25), cierre (11-14 y 26-31)
    const quincenaBuckets = [
      { key: 'post', label: 'Días 1–3 post-quincena', total: 0, count: 0 },
      { key: 'mid', label: 'Mitad de quincena', total: 0, count: 0 },
      { key: 'end', label: 'Cierre de quincena', total: 0, count: 0 },
    ];

    movs.forEach((m) => {
      const parts = m.fecha.slice(0, 10).split('-').map(Number);
      if (parts.length !== 3 || parts.some(isNaN)) return;
      const d = new Date(parts[0], parts[1] - 1, parts[2]);
      const dow = d.getDay();
      const amt = Number(m.monto) || 0;
      byDow[dow].total += amt;
      byDow[dow].dates.add(m.fecha.slice(0, 10));
      byDow[dow].count++;

      const dom = parts[2];
      if ((dom >= 1 && dom <= 3) || (dom >= 15 && dom <= 18)) {
        quincenaBuckets[0].total += amt;
        quincenaBuckets[0].count++;
      } else if ((dom >= 4 && dom <= 10) || (dom >= 19 && dom <= 25)) {
        quincenaBuckets[1].total += amt;
        quincenaBuckets[1].count++;
      } else {
        quincenaBuckets[2].total += amt;
        quincenaBuckets[2].count++;
      }
    });

    const weekRows = ORDER_MON_SUN.map((dow) => {
      const b = byDow[dow];
      const activeDays = Math.max(b.dates.size, 1);
      const avg = Math.round((b.total / activeDays) * 100) / 100;
      return {
        label: DAYS_ES[dow],
        total: Math.round(b.total * 100) / 100,
        avg,
        count: b.count,
      };
    });

    const totalAll = quincenaBuckets.reduce((s, b) => s + b.total, 0) || 1;
    const quincenaRows = quincenaBuckets.map((b) => ({
      label: b.label,
      total: Math.round(b.total * 100) / 100,
      avg: b.count > 0 ? Math.round((b.total / b.count) * 100) / 100 : 0,
      pct: Math.round((b.total / totalAll) * 100),
      count: b.count,
    }));

    const peakDay = [...weekRows].sort((a, b) => b.avg - a.avg)[0];
    const weekendTotal = (byDow[5].total + byDow[6].total + byDow[0].total);
    const weekendPct = Math.round((weekendTotal / totalAll) * 100);

    return { weekRows, quincenaRows, peakDay, weekendPct, totalCount: movs.length };
  }, [data.movimientosContado]);

  if (stats.totalCount === 0) return null;

  const activeRows = mode === 'week' ? stats.weekRows : stats.quincenaRows;
  const maxVal = Math.max(...activeRows.map((r) => (mode === 'week' ? r.avg : r.total)), 1);

  return (
    <SectionCard
      title="Patrones de Gasto: Día de la Semana y Efecto Quincena"
      subtitle="Detecta en qué días ocurren tus fugas de contado"
      right={
        <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 p-0.5 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setMode('week')}
            className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
              mode === 'week'
                ? 'bg-[#635bff] text-white shadow-2xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Lun – Dom
          </button>
          <button
            type="button"
            onClick={() => setMode('quincena')}
            className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
              mode === 'quincena'
                ? 'bg-[#635bff] text-white shadow-2xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Quincena
          </button>
        </div>
      }
    >
      <div className="space-y-2.5">
        {activeRows.map((r) => {
          const val = mode === 'week' ? r.avg : r.total;
          const pct = Math.min(100, Math.round((val / maxVal) * 100));
          const isPeak = pct >= 85;
          return (
            <div key={r.label} className="space-y-1 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-extrabold text-[#0a2540] dark:text-white">
                  {r.label}{' '}
                  <span className="text-[10.5px] font-normal text-slate-500">({r.count} movs)</span>
                </span>
                <span className="font-bold tabular-nums text-[#0a2540] dark:text-slate-100">
                  {mode === 'week'
                    ? `${fmtMXN(r.avg)}/día`
                    : `${fmtMXN(r.total)} (${'pct' in r ? r.pct : 0}%)`}
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    isPeak
                      ? 'bg-gradient-to-r from-amber-500 to-rose-500'
                      : 'bg-gradient-to-r from-[#635bff] to-[#00b4d8]'
                  }`}
                  style={{ width: `${Math.max(4, pct)}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-3.5 rounded-xl border border-indigo-200/70 dark:border-indigo-900/60 bg-indigo-50/50 dark:bg-indigo-950/25 px-3 py-2.5 text-[11.5px] text-slate-700 dark:text-slate-200 flex items-start gap-2">
        <BarChart3 className="h-4 w-4 text-[#635bff] shrink-0 mt-0.5" />
        <div>
          {mode === 'week' ? (
            <>
              Tu día con gasto promedio más alto es <strong>{stats.peakDay?.label}</strong> ({fmtMXN(stats.peakDay?.avg || 0)}/día).
              Los fines de semana (Vie–Dom) concentran el <strong>{stats.weekendPct}%</strong> de tu gasto variable.
            </>
          ) : (
            <>
              En los primeros 3 días tras cobrar quincena se concentra el <strong>{stats.quincenaRows[0]?.pct || 0}%</strong> de tu gasto.
              Separar tus sobres y depósito a Finsus el mismo día 15/30 frena esta fuga.
            </>
          )}
        </div>
      </div>
    </SectionCard>
  );
}
