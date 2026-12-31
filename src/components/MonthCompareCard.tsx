import { useMemo } from 'react';
import { ArrowDownRight, ArrowUpRight, BarChart3 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { DashboardData } from '../types/finance';
import { fmtMXN, fmtPeriodoCorto } from '../utils/format';
import { Badge, SectionCard } from './ui/Primitives';

function prevPeriodYYYYMM(per: string): string {
  const [y, m] = per.split('-').map(Number);
  if (!y || !m) return per;
  if (m === 1) return `${y - 1}-12`;
  return `${y}-${String(m - 1).padStart(2, '0')}`;
}

export function MonthCompareCard({ data }: { data: DashboardData }) {
  const comparison = useMemo(() => {
    const movs = (data.movimientosContado || []).filter((m) => Number(m.monto) > 0);
    const periods = Array.from(
      new Set(
        movs
          .map((m) => (m.fecha || '').slice(0, 7) || m.periodo || '')
          .filter((p) => /^\d{4}-\d{2}$/.test(p))
      )
    ).sort();

    const currPer = periods[periods.length - 1] || '2026-12';
    const prevPer = periods.length >= 2 ? periods[periods.length - 2] : prevPeriodYYYYMM(currPer);

    const mapCurr: Record<string, number> = {};
    const mapPrev: Record<string, number> = {};
    let totalCurr = 0;
    let totalPrev = 0;

    movs.forEach((m) => {
      const p = (m.fecha || '').slice(0, 7) || m.periodo || '';
      const cat = m.categoria || 'Otros';
      const val = Number(m.monto) || 0;
      if (p === currPer) {
        mapCurr[cat] = (mapCurr[cat] || 0) + val;
        totalCurr += val;
      } else if (p === prevPer) {
        mapPrev[cat] = (mapPrev[cat] || 0) + val;
        totalPrev += val;
      }
    });

    const allCats = Array.from(new Set([...Object.keys(mapCurr), ...Object.keys(mapPrev)]));
    const rows = allCats
      .map((cat) => {
        const actual = Math.round((mapCurr[cat] || 0) * 100) / 100;
        const anterior = Math.round((mapPrev[cat] || 0) * 100) / 100;
        const delta = Math.round((actual - anterior) * 100) / 100;
        return {
          categoria: cat.length > 14 ? `${cat.slice(0, 13)}…` : cat,
          fullName: cat,
          actual,
          anterior,
          delta,
          maxVal: Math.max(actual, anterior),
        };
      })
      .sort((a, b) => b.maxVal - a.maxVal)
      .slice(0, 7);

    const totalDelta = Math.round((totalCurr - totalPrev) * 100) / 100;
    const pctDelta = totalPrev > 0 ? (totalDelta / totalPrev) * 100 : 0;

    return {
      currPer,
      prevPer,
      currLabel: fmtPeriodoCorto(currPer),
      prevLabel: fmtPeriodoCorto(prevPer),
      rows,
      totalCurr,
      totalPrev,
      totalDelta,
      pctDelta,
    };
  }, [data.movimientosContado]);

  const improved = comparison.totalDelta <= 0;

  return (
    <SectionCard
      title={`Comparativo Mes vs. Mes (${comparison.currLabel} vs. ${comparison.prevLabel})`}
      subtitle="Barras lado a lado por categoría para detectar en qué rubros bajaste tu gasto y en cuáles subió"
      right={
        <Badge variant={improved ? 'ok' : 'warn'} className="tabular-nums">
          {improved ? <ArrowDownRight className="h-3.5 w-3.5" /> : <ArrowUpRight className="h-3.5 w-3.5" />}
          {comparison.totalDelta <= 0 ? '−' : '+'}
          {fmtMXN(Math.abs(comparison.totalDelta))}
          {comparison.totalPrev > 0 ? ` (${comparison.pctDelta > 0 ? '+' : ''}${comparison.pctDelta.toFixed(0)}%)` : ''}
        </Badge>
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mb-3">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#635bff]" />
            {comparison.currLabel} ({fmtMXN(comparison.totalCurr)})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-600" />
            {comparison.prevLabel} ({fmtMXN(comparison.totalPrev)})
          </span>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px]">
          <BarChart3 className="h-3.5 w-3.5 text-[#635bff]" />
          Top {comparison.rows.length} categorías
        </span>
      </div>

      {comparison.rows.length === 0 ? (
        <div className="py-8 text-center text-xs text-slate-500">
          Aún no hay suficientes movimientos de contado para comparar dos meses.
        </div>
      ) : (
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={comparison.rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" vertical={false} />
              <XAxis dataKey="categoria" tick={{ fontSize: 10.5, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <YAxis
                tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`}
                tick={{ fontSize: 11, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
                width={42}
              />
              <Tooltip
                formatter={(val, name) => [
                  fmtMXN(Number(val)),
                  name === 'actual' ? comparison.currLabel : comparison.prevLabel,
                ]}
                labelFormatter={(_, payload) =>
                  (payload?.[0]?.payload as { fullName?: string } | undefined)?.fullName || ''
                }
                contentStyle={{ borderRadius: 12, border: '1px solid rgba(148,163,184,0.3)', fontSize: 12 }}
              />
              <Bar dataKey="anterior" fill="#cbd5e1" radius={[6, 6, 0, 0]} maxBarSize={22} />
              <Bar dataKey="actual" fill="#635bff" radius={[6, 6, 0, 0]} maxBarSize={22} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </SectionCard>
  );
}
