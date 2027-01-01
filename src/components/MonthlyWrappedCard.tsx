import { useMemo, useState } from 'react';
import { Award, Sparkles } from 'lucide-react';
import type { DashboardData } from '../types/finance';
import { fmtMXN, periodoActualYYYYMM } from '../utils/format';
import { Badge, SectionCard } from './ui/Primitives';

export function MonthlyWrappedCard({ data }: { data: DashboardData }) {
  const periodos = useMemo(() => {
    const set = new Set<string>();
    const actual = periodoActualYYYYMM();
    set.add(actual);
    (data.movimientosContado || []).forEach((m) => {
      const p = m.periodo || (m.fecha || '').slice(0, 7);
      if (p && /^\d{4}-\d{2}$/.test(p)) set.add(p);
    });
    return Array.from(set).sort().reverse();
  }, [data.movimientosContado]);

  const [selectedPeriod, setSelectedPeriod] = useState<string>(() => periodos[0] || periodoActualYYYYMM());

  const summary = useMemo(() => {
    const movs = (data.movimientosContado || []).filter(
      (m) => (m.periodo === selectedPeriod || (m.fecha || '').slice(0, 7) === selectedPeriod) && Number(m.monto) > 0
    );
    const gastoContado = Math.round(movs.reduce((s, m) => s + Number(m.monto), 0) * 100) / 100;

    // Top comercio del mes
    const byShop: Record<string, number> = {};
    movs.forEach((m) => {
      const raw = (m.concepto || 'Otros').trim();
      const lower = raw.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const key =
        lower.includes('starbucks') || lower.includes('sirena')
          ? 'Starbucks'
          : lower.includes('mcdonald') || lower.includes('arcos dorados')
          ? "McDonald's"
          : raw;
      byShop[key] = (byShop[key] || 0) + Number(m.monto);
    });
    const topShopEntry = Object.entries(byShop).sort((a, b) => b[1] - a[1])[0];

    const msiMes = Number(
      (data.msiMensual || []).find((x) => x.periodo === selectedPeriod)?.monto ?? data.kpis?.cuotasDic ?? 0
    );
    const limiteGlobal = (data.tarjetas || []).reduce((s, t) => s + (Number(t.limite) || 0), 0);
    const deudaTotal = (data.tarjetas || []).reduce((s, t) => s + (Number(t.total) || 0), 0);
    const utilPct = limiteGlobal > 0 ? (deudaTotal / limiteGlobal) * 100 : 0;

    const futuroTotal = (Number(data.kpis?.pprPagado) || 0) + (Number(data.kpis?.finsusTotal) || 0);
    const cajitasOk = (data.cajitas || []).filter((c) => c.presupuesto > 0 && c.gasto <= c.presupuesto).length;
    const cajitasTotal = (data.cajitas || []).filter((c) => c.presupuesto > 0).length;

    // Calificación financiera 0-100
    let score = 70;
    if (utilPct <= 25) score += 12;
    else if (utilPct <= 35) score += 6;
    if (futuroTotal > 0) score += 8;
    if (cajitasTotal > 0 && cajitasOk / cajitasTotal >= 0.75) score += 10;
    else if (cajitasTotal > 0 && cajitasOk / cajitasTotal >= 0.5) score += 5;
    score = Math.min(100, Math.max(40, Math.round(score)));

    const grade =
      score >= 90 ? 'Excelente control' : score >= 80 ? 'Muy buen ritmo' : score >= 70 ? 'Estable' : 'Ajustar fugas';

    const wins: string[] = [];
    if (utilPct <= 30) {
      wins.push(`Utilización global de crédito saludable en ${utilPct.toFixed(1)}% (${fmtMXN(deudaTotal)} / ${fmtMXN(limiteGlobal)}).`);
    }
    if (msiMes > 0) {
      wins.push(`Cuotas MSI del periodo por ${fmtMXN(msiMes)} bajando tu saldo diferido.`);
    }
    if (futuroTotal > 0) {
      wins.push(`Patrimonio acumulado en PPR + Finsus: ${fmtMXN(futuroTotal)}.`);
    }
    if (wins.length === 0) {
      wins.push(`Llevas ${movs.length} movimientos registrados con orden en ${selectedPeriod}.`);
    }

    return {
      gastoContado,
      movCount: movs.length,
      topShop: topShopEntry ? `${topShopEntry[0]} (${fmtMXN(topShopEntry[1])})` : 'Sin compras aún',
      msiMes,
      futuroTotal,
      utilPct,
      score,
      grade,
      wins,
    };
  }, [data, selectedPeriod]);

  return (
    <SectionCard
      title='Resumen Mensual · "Wrapped Financiero"'
      subtitle="Tu fotografía ejecutiva de avances, reducción de deuda y ahorro"
      right={
        <select
          value={selectedPeriod}
          onChange={(e) => setSelectedPeriod(e.target.value)}
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-bold text-[#0a2540] dark:text-white"
        >
          {periodos.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      }
    >
      <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-gradient-to-br from-[#0a2540] via-[#133258] to-[#1d2b64] text-white p-4 sm:p-5 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-3.5">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-cyan-300">
              <Award className="h-3.5 w-3.5" />
              Wrapped Financiero · {selectedPeriod}
            </div>
            <div className="text-lg sm:text-xl font-extrabold mt-0.5">
              {summary.grade}
            </div>
            <div className="text-xs text-slate-300">
              {summary.movCount} compras de contado · Utilización global {summary.utilPct.toFixed(1)}%
            </div>
          </div>
          <div className="flex h-16 w-16 flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-[#635bff] to-[#00d4ff] text-white shadow-md shrink-0">
            <span className="text-2xl font-black leading-none tabular-nums">{summary.score}</span>
            <span className="text-[10px] font-bold uppercase tracking-wider opacity-90">/ 100</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="rounded-xl bg-white/10 backdrop-blur-xs border border-white/10 p-3">
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-300">Gasto Contado Mes</div>
            <div className="text-base font-extrabold tabular-nums mt-0.5">{fmtMXN(summary.gastoContado)}</div>
          </div>
          <div className="rounded-xl bg-white/10 backdrop-blur-xs border border-white/10 p-3">
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-300">Ahorro PPR + Finsus</div>
            <div className="text-base font-extrabold tabular-nums text-emerald-300 mt-0.5">{fmtMXN(summary.futuroTotal)}</div>
          </div>
          <div className="rounded-xl bg-white/10 backdrop-blur-xs border border-white/10 p-3">
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-300">Comercio #1</div>
            <div className="text-xs font-extrabold truncate mt-1 text-cyan-200">{summary.topShop}</div>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-300">
              Logros clave del periodo
            </span>
            <Badge variant="info" className="bg-white/15 text-white border-white/20">
              <Sparkles className="h-3 w-3" />
              2027
            </Badge>
          </div>
          {summary.wins.map((w, idx) => (
            <div key={idx} className="rounded-xl bg-white/8 border border-white/10 px-3 py-2 text-xs text-slate-100">
              ✨ {w}
            </div>
          ))}
        </div>
      </div>
    </SectionCard>
  );
}
