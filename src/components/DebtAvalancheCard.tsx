import { useMemo, useState } from 'react';
import { Flame, Mountain, Sparkles } from 'lucide-react';
import type { DashboardData } from '../types/finance';
import { fmtMXN, fmtPeriodoCorto } from '../utils/format';
import { Badge, ProgressBar, SectionCard } from './ui/Primitives';
import { BankLogo } from './ui/BankLogo';

type SortMode = 'avalancha' | 'bola';

function addMonthsYYYYMM(base: string, add: number): string {
  const [y, m] = base.split('-').map(Number);
  if (!y || !m) return base;
  const total = y * 12 + (m - 1) + add;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return `${ny}-${String(nm).padStart(2, '0')}`;
}

export function DebtAvalancheCard({ data }: { data: DashboardData }) {
  const [mode, setMode] = useState<SortMode>('avalancha');
  const [extraMonthly, setExtraMonthly] = useState<number>(0);

  const cardsPlan = useMemo(() => {
    const tarjetas = data.tarjetas || [];
    const bola = data.bolaDeNieve || [];
    const nowPer = data.kpis?.periodoActual || '2026-12';

    const rows = tarjetas
      .filter((t) => (Number(t.msi) || 0) > 0 || (Number(t.total) || 0) > 0)
      .map((t) => {
        const items = bola.filter((b) => b.tarjeta === t.nombre);
        const msiSaldo = Math.max(Number(t.msi) || 0, items.reduce((s, b) => s + (Number(b.saldo) || 0), 0));
        const pagoMes = Math.round(items.reduce((s, b) => s + (Number(b.pagoMensual) || 0), 0) * 100) / 100;
        const maxCuotas = items.reduce((m, b) => Math.max(m, Number(b.cuotas) || 0), 0);
        const finNatural =
          items
            .map((b) => (b.fin || '').trim())
            .filter((f) => /^\d{4}-\d{2}$/.test(f))
            .sort()
            .pop() || (maxCuotas > 0 ? addMonthsYYYYMM(nowPer, maxCuotas) : nowPer);
        const uso = t.limite > 0 ? (t.total / t.limite) * 100 : 0;

        // Simulación con abono extra dirigido (reduce cuotas restantes)
        const baseCuota = pagoMes > 0 ? pagoMes : Math.max(1, msiSaldo);
        const mesesBase = maxCuotas > 0 ? maxCuotas : msiSaldo > 0 ? Math.ceil(msiSaldo / baseCuota) : 0;
        const mesesConExtra =
          extraMonthly > 0 && msiSaldo > 0
            ? Math.max(1, Math.ceil(msiSaldo / (baseCuota + extraMonthly)))
            : mesesBase;
        const mesesAhorrados = Math.max(0, mesesBase - mesesConExtra);
        const finConExtra =
          mesesAhorrados > 0 ? addMonthsYYYYMM(nowPer, mesesConExtra) : finNatural;

        return {
          nombre: t.nombre,
          total: Number(t.total) || 0,
          msiSaldo: Math.round(msiSaldo * 100) / 100,
          pagoMes,
          uso,
          comprasCount: items.length,
          mesesBase,
          mesesConExtra,
          mesesAhorrados,
          finNatural,
          finConExtra,
        };
      });

    const sorted = [...rows].sort((a, b) => {
      if (mode === 'avalancha') {
        // Prioridad Avalancha: mayor % uso / mayor saldo MSI primero (ataca las más pesadas para Buró)
        return b.uso - a.uso || b.msiSaldo - a.msiSaldo;
      }
      // Bola de Nieve: menor saldo primero para victorias rápidas
      return a.msiSaldo - b.msiSaldo || a.mesesBase - b.mesesBase;
    });

    const maxSaldo = Math.max(1, ...sorted.map((r) => r.msiSaldo || r.total));
    return { rows: sorted, maxSaldo };
  }, [data.bolaDeNieve, data.kpis?.periodoActual, data.tarjetas, extraMonthly, mode]);

  return (
    <SectionCard
      title="Proyección de Liquidación por Tarjeta (Avalancha vs. Bola de Nieve)"
      subtitle="Descubre exactamente en qué mes queda en $0 cada tarjeta y simula adelantar un abono extra mensual"
      right={<Mountain className="h-4 w-4 text-[#635bff]" />}
    >
      {/* Controles de estrategia y abono extra */}
      <div className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/50 dark:bg-indigo-950/25 p-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMode('avalancha')}
            className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
              mode === 'avalancha'
                ? 'bg-gradient-to-r from-[#635bff] to-[#3b82f6] text-white shadow-xs'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            Avalancha (mayor impacto)
          </button>
          <button
            type="button"
            onClick={() => setMode('bola')}
            className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
              mode === 'bola'
                ? 'bg-gradient-to-r from-[#635bff] to-[#3b82f6] text-white shadow-xs'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Bola de Nieve (rápidas)
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap">
            Abono extra/mes:
          </span>
          <div className="flex items-center gap-1">
            {[0, 1000, 2000, 3000].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setExtraMonthly(v)}
                className={`rounded-lg px-2 py-1 text-[11px] font-extrabold tabular-nums transition cursor-pointer ${
                  extraMonthly === v
                    ? 'bg-[#635bff] text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {v === 0 ? '$0' : `+$${v / 1000}k`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Lista de tarjetas con mes de liquidación */}
      <div className="space-y-2.5">
        {cardsPlan.rows.map((r, idx) => (
          <div
            key={r.nombre}
            className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-950/40 p-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-[11px] font-extrabold text-[#635bff] dark:text-indigo-300">
                  #{idx + 1}
                </span>
                <BankLogo tarjeta={r.nombre} size="sm" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-extrabold text-[#0a2540] dark:text-white truncate">
                      {r.nombre}
                    </span>
                    <Badge variant={r.uso >= 30 ? 'bad' : r.uso >= 25 ? 'warn' : 'ok'} className="tabular-nums">
                      Uso {r.uso.toFixed(0)}%
                    </Badge>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    MSI {fmtMXN(r.msiSaldo)} · {r.comprasCount} compra(s) · {fmtMXN(r.pagoMes)}/mes
                  </div>
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                  Se liquida en
                </div>
                <div className="flex items-center justify-end gap-1.5">
                  <span className="text-xs sm:text-sm font-extrabold text-[#0a2540] dark:text-white">
                    {r.msiSaldo > 0 ? fmtPeriodoCorto(extraMonthly > 0 ? r.finConExtra : r.finNatural) : 'Sin MSI'}
                  </span>
                  {r.mesesAhorrados > 0 && (
                    <Badge variant="ok">−{r.mesesAhorrados} mes(es)</Badge>
                  )}
                </div>
              </div>
            </div>

            <ProgressBar
              pct={((r.msiSaldo || r.total) / cardsPlan.maxSaldo) * 100}
              heightClass="h-2"
              colorClass={
                r.uso >= 30
                  ? 'bg-gradient-to-r from-[#e02d5f] to-orange-500'
                  : 'bg-gradient-to-r from-[#635bff] to-[#00b4d8]'
              }
            />
          </div>
        ))}
      </div>
    </SectionCard>
  );
}
