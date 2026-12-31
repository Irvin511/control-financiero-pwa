import { useMemo } from 'react';
import { AlertTriangle, Flame, ShieldCheck, Sparkles } from 'lucide-react';
import type { DashboardData } from '../types/finance';
import { fmtMXN, periodoActualYYYYMM } from '../utils/format';
import { Badge, ProgressBar, SectionCard } from './ui/Primitives';

const HORMIGA_MAX = 250;

export function BudgetAlertsCard({ data }: { data: DashboardData }) {
  const analysis = useMemo(() => {
    const cajitas = data.cajitas || [];
    const alerts = cajitas
      .filter((c) => Number(c.presupuesto) > 0)
      .map((c) => {
        const pct = (Number(c.gasto) / Number(c.presupuesto)) * 100;
        const restante = Number(c.presupuesto) - Number(c.gasto);
        return { ...c, pct, restante };
      })
      .filter((c) => c.pct >= 80)
      .sort((a, b) => b.pct - a.pct);

    const perActual = periodoActualYYYYMM();
    const movsMes = (data.movimientosContado || []).filter(
      (m) => ((m.fecha || '').slice(0, 7) === perActual || m.periodo === perActual) && m.monto > 0
    );
    const hormigaMovs = movsMes.filter((m) => m.monto <= HORMIGA_MAX);
    const hormigaTotal = Math.round(hormigaMovs.reduce((s, m) => s + (Number(m.monto) || 0), 0) * 100) / 100;
    const totalMes = Math.round(movsMes.reduce((s, m) => s + (Number(m.monto) || 0), 0) * 100) / 100;
    const hormigaPct = totalMes > 0 ? (hormigaTotal / totalMes) * 100 : 0;

    // Top comercio/concepto hormiga
    const byConcept: Record<string, { count: number; total: number }> = {};
    hormigaMovs.forEach((m) => {
      const k = (m.concepto || 'Otros').trim();
      if (!byConcept[k]) byConcept[k] = { count: 0, total: 0 };
      byConcept[k].count++;
      byConcept[k].total += Number(m.monto) || 0;
    });
    const topHormiga = Object.entries(byConcept)
      .map(([concepto, info]) => ({ concepto, ...info }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 3);

    // Top 5 Comercios del Mes (ranking visual con marca/logo)
    const byMerchant: Record<string, { count: number; total: number; categoria: string }> = {};
    movsMes.forEach((m) => {
      const k = (m.concepto || 'Otros').trim();
      if (!byMerchant[k]) byMerchant[k] = { count: 0, total: 0, categoria: m.categoria || 'Otros' };
      byMerchant[k].count++;
      byMerchant[k].total += Number(m.monto) || 0;
    });
    const topMerchants = Object.entries(byMerchant)
      .map(([nombre, info]) => ({ nombre, ...info }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);

    return { alerts, hormigaMovs, hormigaTotal, hormigaPct, topHormiga, topMerchants, perActual };
  }, [data.cajitas, data.movimientosContado]);

  const merchantBadge = (name: string) => {
    const s = name.toLowerCase();
    if (s.includes('starbucks') || s.includes('café') || s.includes('cafe')) return { abbr: 'SB', bg: 'bg-[#00704A] text-white' };
    if (s.includes('amazon')) return { abbr: 'az', bg: 'bg-[#232F3E] text-[#FF9900]' };
    if (s.includes('mercado libre') || s.includes('meli')) return { abbr: 'ML', bg: 'bg-[#FFE600] text-[#2D3277]' };
    if (s.includes('uber')) return { abbr: 'Ub', bg: 'bg-black text-white' };
    if (s.includes('oxxo')) return { abbr: 'OX', bg: 'bg-[#E2231A] text-[#FFD100]' };
    if (s.includes('costco')) return { abbr: 'CO', bg: 'bg-[#E31837] text-white' };
    if (s.includes('walmart') || s.includes('aurrera')) return { abbr: 'WM', bg: 'bg-[#0071CE] text-[#FFC220]' };
    if (s.includes('netflix')) return { abbr: 'N', bg: 'bg-[#E50914] text-white' };
    if (s.includes('spotify')) return { abbr: 'SP', bg: 'bg-[#1DB954] text-black' };
    if (s.includes('google')) return { abbr: 'G', bg: 'bg-[#4285F4] text-white' };
    if (s.includes('movistar')) return { abbr: 'M', bg: 'bg-[#019DF4] text-white' };
    if (s.includes('cine') || s.includes('cinepolis')) return { abbr: 'CP', bg: 'bg-[#0B2D71] text-[#F5C518]' };
    const letters = name.trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '$$';
    return { abbr: letters, bg: 'bg-gradient-to-br from-[#635bff] to-[#00b4d8] text-white' };
  };

  return (
    <SectionCard
      title="Alertas de Presupuesto, Gasto Hormiga y Top Comercios"
      subtitle={`Cajitas ≥ 80%, compras chicas (≤ $${HORMIGA_MAX}) y ranking de comercios en ${analysis.perActual}`}
      right={
        analysis.alerts.length > 0 ? (
          <Badge variant={analysis.alerts.some((a) => a.pct >= 100) ? 'bad' : 'warn'}>
            <AlertTriangle className="h-3 w-3" />
            {analysis.alerts.length} alerta(s)
          </Badge>
        ) : (
          <Badge variant="ok">
            <ShieldCheck className="h-3 w-3" />
            Cajitas en orden
          </Badge>
        )
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {/* Alertas por cajita */}
        <div className="space-y-2.5">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
            Semáforo de Cajitas (alerta desde 80%)
          </div>
          {analysis.alerts.length === 0 ? (
            <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/25 p-3.5 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2.5">
              <Sparkles className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>Ninguna cajita supera el 80% de su tope mensual. ¡Vas con excelente ritmo!</span>
            </div>
          ) : (
            <div className="space-y-2.5">
              {analysis.alerts.slice(0, 4).map((c) => {
                const over = c.pct >= 100;
                return (
                  <div
                    key={c.nombre}
                    className={`rounded-2xl border p-3 ${
                      over
                        ? 'border-rose-200 dark:border-rose-900/70 bg-rose-50/60 dark:bg-rose-950/25'
                        : 'border-amber-200 dark:border-amber-900/70 bg-amber-50/60 dark:bg-amber-950/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs mb-1">
                      <span className="font-extrabold text-[#0a2540] dark:text-white truncate">{c.nombre}</span>
                      <Badge variant={over ? 'bad' : 'warn'} className="tabular-nums">
                        {c.pct.toFixed(0)}%
                      </Badge>
                    </div>
                    <ProgressBar
                      pct={Math.min(100, c.pct)}
                      heightClass="h-2"
                      colorClass={over ? 'bg-rose-500' : 'bg-amber-500'}
                    />
                    <div className="mt-1 flex justify-between text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                      <span>Gastado: {fmtMXN(c.gasto)} / {fmtMXN(c.presupuesto)}</span>
                      <span className={over ? 'text-rose-600 font-bold' : 'text-amber-700 font-semibold'}>
                        {over ? `Excedido ${fmtMXN(Math.abs(c.restante))}` : `Quedan ${fmtMXN(c.restante)}`}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Radar Gasto Hormiga del Mes */}
        <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/45 dark:bg-indigo-950/25 p-3.5 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#635bff] dark:text-indigo-300">
                <Flame className="h-3.5 w-3.5 text-orange-500" />
                Gasto Hormiga del Mes (≤ ${HORMIGA_MAX})
              </span>
              <Badge variant={analysis.hormigaTotal > 1500 ? 'warn' : 'info'} className="tabular-nums">
                {analysis.hormigaMovs.length} compras
              </Badge>
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-xl font-extrabold tabular-nums text-[#0a2540] dark:text-white">
                {fmtMXN(analysis.hormigaTotal)}
              </span>
              <span className="text-xs text-slate-500 tabular-nums">
                ({analysis.hormigaPct.toFixed(0)}% de tu contado del mes)
              </span>
            </div>
          </div>

          {analysis.topHormiga.length > 0 ? (
            <div className="space-y-1 border-t border-indigo-200/60 dark:border-indigo-900/60 pt-2">
              <div className="text-[10.5px] font-bold text-slate-500">Top gastos chicos:</div>
              {analysis.topHormiga.map((item) => (
                <div key={item.concepto} className="flex items-center justify-between text-xs">
                  <span className="truncate font-semibold text-slate-700 dark:text-slate-200">
                    {item.concepto}{' '}
                    <span className="text-[10.5px] font-normal text-slate-500">({item.count}x)</span>
                  </span>
                  <span className="shrink-0 font-bold tabular-nums text-[#0a2540] dark:text-white">
                    {fmtMXN(item.total)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-slate-500">Sin compras hormiga registradas en {analysis.perActual}.</div>
          )}
        </div>
      </div>

      {/* Top 5 Comercios del Mes */}
      {analysis.topMerchants.length > 0 && (
        <div className="mt-3.5 pt-3.5 border-t border-slate-100 dark:border-slate-800">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-2.5">
            Top Comercios de {analysis.perActual}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            {analysis.topMerchants.map((m, i) => {
              const badge = merchantBadge(m.nombre);
              return (
                <div
                  key={m.nombre}
                  className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-950/50 p-2.5"
                >
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold shadow-xs ${badge.bg}`}>
                    {badge.abbr}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[11.5px] font-extrabold text-[#0a2540] dark:text-white truncate">
                      #{i + 1} {m.nombre}
                    </div>
                    <div className="text-[11px] font-bold tabular-nums text-[#635bff] dark:text-indigo-300">
                      {fmtMXN(m.total)}
                    </div>
                    <div className="text-[10px] text-slate-500 truncate">{m.count}x · {m.categoria}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </SectionCard>
  );
}
