import { useMemo, useState } from 'react';
import { Flag, PiggyBank, Sparkles } from 'lucide-react';
import type { DashboardData } from '../types/finance';
import { fmtMXN, fmtPeriodoCorto } from '../utils/format';
import { Badge, SectionCard } from './ui/Primitives';

interface MsiCountdownCardProps {
  data: DashboardData;
}

export function MsiCountdownCard({ data }: MsiCountdownCardProps) {
  const [selectedMonth, setSelectedMonth] = useState<string>('ALL');
  const [savePct, setSavePct] = useState<number>(50);

  const grouped = useMemo(() => {
    const list = data.bolaDeNieve || [];
    const byMonth = new Map<string, typeof list>();
    list.forEach((item) => {
      const fin = (item.fin || '').trim();
      if (!/^\d{4}-\d{2}$/.test(fin)) return;
      const arr = byMonth.get(fin) || [];
      arr.push(item);
      byMonth.set(fin, arr);
    });

    // Tomar los próximos 4 meses con compras MSI que se liquidan (ej. Dic 26, Ene 27, Feb 27, Mar 27)
    const months = Array.from(byMonth.keys())
      .sort()
      .slice(0, 4)
      .map((mes) => {
        const items = (byMonth.get(mes) || []).sort((a, b) => b.pagoMensual - a.pagoMensual);
        const flujoLiberado = Math.round(items.reduce((s, x) => s + (Number(x.pagoMensual) || 0), 0) * 100) / 100;
        return { mes, label: fmtPeriodoCorto(mes), items, flujoLiberado };
      });

    const totalCompras = months.reduce((s, m) => s + m.items.length, 0);
    const totalFlujoMes = Math.round(months.reduce((s, m) => s + m.flujoLiberado, 0) * 100) / 100;

    // Ahorro acumulado proyectado en los siguientes 6 meses (cada mes liberado suma meses restantes del semestre)
    const totalLiberadoSemestre = months.reduce((s, m, idx) => {
      const mesesActivos = Math.max(1, 6 - idx);
      return s + m.flujoLiberado * mesesActivos;
    }, 0);

    return { months, totalCompras, totalFlujoMes, totalLiberadoSemestre };
  }, [data.bolaDeNieve]);

  if (grouped.months.length === 0) return null;

  const ahorroFinsus = Math.round(grouped.totalLiberadoSemestre * (savePct / 100) * 100) / 100;
  const visibleGroups =
    selectedMonth === 'ALL'
      ? grouped.months
      : grouped.months.filter((m) => m.mes === selectedMonth);

  return (
    <SectionCard
      title="Cuenta Regresiva a Marzo 2027 — Calendario de Liberación MSI"
      subtitle="Compras reales que terminan en los próximos 4 cortes y cuánto flujo mensual libre recuperas"
      right={
        <Badge variant="ok">
          <Flag className="h-3 w-3" /> {grouped.totalCompras} compras terminan
        </Badge>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-3">
        <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-900/60 p-3">
          <div className="text-[10.5px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
            Flujo liberado (próx. 4 meses)
          </div>
          <div className="text-base font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5">
            +{fmtMXN(grouped.totalFlujoMes)}/mes
          </div>
        </div>
        <div className="rounded-xl bg-teal-50/70 dark:bg-teal-950/35 border border-teal-200/80 dark:border-teal-900/60 p-3">
          <div className="text-[10.5px] font-bold uppercase text-teal-700 dark:text-teal-300">
            Alivio acumulado (6 meses)
          </div>
          <div className="text-base font-extrabold text-teal-700 dark:text-teal-300 tabular-nums mt-0.5">
            {fmtMXN(grouped.totalLiberadoSemestre)}
          </div>
        </div>
        <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-900/60 p-3">
          <div className="text-[10.5px] font-bold uppercase text-amber-800 dark:text-amber-300 flex items-center gap-1">
            <PiggyBank className="h-3.5 w-3.5" /> Meta Finsus ({savePct}%)
          </div>
          <div className="text-base font-extrabold text-amber-800 dark:text-amber-200 tabular-nums mt-0.5">
            +{fmtMXN(ahorroFinsus)}
          </div>
        </div>
      </div>

      {/* Slider interactivo de ahorro a Finsus */}
      <div className="mb-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <label htmlFor="msi-save-slider" className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-teal-600" />
          <span>¿Qué % del flujo liberado rediriges a Finsus / Emergencia?</span>
        </label>
        <div className="flex items-center gap-2.5">
          <input
            id="msi-save-slider"
            type="range"
            min={0}
            max={100}
            step={10}
            value={savePct}
            onChange={(e) => setSavePct(Number(e.target.value))}
            className="w-28 accent-teal-600 cursor-pointer"
          />
          <span className="font-extrabold text-teal-700 dark:text-teal-300 tabular-nums w-9 text-right">
            {savePct}%
          </span>
        </div>
      </div>

      {/* Filtro por mes */}
      <div className="flex flex-wrap gap-1.5 mb-3">
        <button
          type="button"
          onClick={() => setSelectedMonth('ALL')}
          className={`rounded-xl px-3 py-1 text-[11px] font-bold transition cursor-pointer ${
            selectedMonth === 'ALL'
              ? 'bg-teal-700 text-white'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
          }`}
        >
          Todos ({grouped.totalCompras})
        </button>
        {grouped.months.map((m) => (
          <button
            key={m.mes}
            type="button"
            onClick={() => setSelectedMonth(m.mes)}
            className={`rounded-xl px-3 py-1 text-[11px] font-bold tabular-nums transition cursor-pointer ${
              selectedMonth === m.mes
                ? 'bg-teal-700 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {m.label} (+{fmtMXN(m.flujoLiberado)}/m)
          </button>
        ))}
      </div>

      {/* Lista de compras MSI que terminan */}
      <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto">
        {visibleGroups.flatMap((g) =>
          g.items.map((item, idx) => (
            <div key={`${g.mes}-${item.concepto}-${idx}`} className="py-2 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{item.concepto}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {item.tarjeta} · Última cuota: <strong className="text-teal-700 dark:text-teal-300">{g.label}</strong>
                  {item.cuotas > 0 && ` (${item.cuotas} restante${item.cuotas === 1 ? '' : 's'})`}
                </div>
              </div>
              <span className="text-xs font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400 shrink-0">
                +{fmtMXN(item.pagoMensual)}/mes
              </span>
            </div>
          ))
        )}
      </div>
    </SectionCard>
  );
}
