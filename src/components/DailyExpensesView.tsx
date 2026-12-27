import { useEffect, useMemo, useState } from 'react';
import {
  Bug,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Flame,
  Pencil,
  Receipt,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import type { DashboardData, MovimientoContado } from '../types/finance';
import {
  addDaysISO,
  DIA_CORTO,
  DIA_LARGO,
  fmtDiaCorto,
  fmtFechaLargaEs,
  fmtMXN,
  getMondayISO,
  hoyLocalISO,
} from '../utils/format';
import { Badge, KpiCard, ProgressBar, SectionCard } from './ui/Primitives';

interface DailyExpensesViewProps {
  data: DashboardData;
  onEditTicket: (ticket: MovimientoContado) => void;
}

const CAP_STORAGE_KEY = 'cf_irvin_weekly_cap';
const CAT_COLORS = ['#0f766e', '#0284c7', '#f59e0b', '#f97316', '#10b981', '#6366f1'];

export function DailyExpensesView({ data, onEditTicket }: DailyExpensesViewProps) {
  const [ambito, setAmbito] = useState<'Todos' | 'Personal' | 'Negocio - SnackPaws'>('Todos');
  const [diaSelIdx, setDiaSelIdx] = useState<number | null>(null);
  const [heatmapSelISO, setHeatmapSelISO] = useState<string | null>(null);
  const [weeklyCap, setWeeklyCap] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(CAP_STORAGE_KEY));
      return saved >= 500 && saved <= 5000 ? saved : 1200;
    } catch {
      return 1200;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CAP_STORAGE_KEY, String(weeklyCap));
    } catch {
      // Ignorar
    }
  }, [weeklyCap]);

  const semanas = useMemo(() => {
    const set = new Set<string>();
    set.add(getMondayISO(hoyLocalISO()));
    (data.movimientosContado || []).forEach((m) => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(m.fecha)) {
        set.add(getMondayISO(m.fecha));
      }
    });
    const sorted = Array.from(set).sort().slice(-8);
    return sorted.map((id) => {
      const fin = addDaysISO(id, 6);
      return {
        id,
        fin,
        label: `${fmtDiaCorto(id)} – ${fmtDiaCorto(fin)}`,
        short: `${fmtDiaCorto(id)}–${fmtDiaCorto(fin)}`,
      };
    });
  }, [data.movimientosContado]);

  const defaultSemIdx = useMemo(() => {
    if (!semanas.length) return 0;
    for (let i = semanas.length - 1; i >= 0; i--) {
      const s = semanas[i];
      if ((data.movimientosContado || []).some((m) => m.fecha >= s.id && m.fecha <= s.fin)) {
        return i;
      }
    }
    return semanas.length - 1;
  }, [semanas, data.movimientosContado]);

  const [manualSemIdx, setManualSemIdx] = useState<number | null>(null);
  const semIdx =
    manualSemIdx !== null && manualSemIdx >= 0 && manualSemIdx < semanas.length
      ? manualSemIdx
      : defaultSemIdx;

  const activeWeek = semanas[Math.min(semIdx, Math.max(0, semanas.length - 1))];

  const filterWeekTx = (startISO: string) => {
    const endISO = addDaysISO(startISO, 6);
    return (data.movimientosContado || []).filter(
      (m) => m.fecha >= startISO && m.fecha <= endISO && (ambito === 'Todos' || m.ambito === ambito)
    );
  };

  const weekStats = useMemo(() => {
    if (!activeWeek) {
      return {
        tx: [],
        dias: [],
        totalSem: 0,
        promedio: 0,
        pico: { largo: 'Sin gastos', total: 0 },
        deltaVal: null as number | null,
        prevTot: 0,
        hormiga: [],
        hormigaTot: 0,
        hormigaPct: 0,
        topCats: [],
        cardRows: [],
      };
    }

    const tx = filterWeekTx(activeWeek.id);
    const dias = Array.from({ length: 7 }, (_, i) => {
      const fecha = addDaysISO(activeWeek.id, i);
      const list = tx.filter((m) => m.fecha === fecha);
      const total = list.reduce((s, x) => s + (Number(x.monto) || 0), 0);
      return {
        i,
        fecha,
        corto: DIA_CORTO[i],
        largo: `${DIA_LARGO[i]} ${fmtDiaCorto(fecha)}`,
        list,
        total,
      };
    });

    const totalSem = dias.reduce((s, d) => s + d.total, 0);
    const promedio = totalSem / 7;
    const pico = dias.reduce((b, d) => (d.total > b.total ? d : b), { largo: 'Sin gastos', total: 0 });

    let deltaVal: number | null = null;
    let prevTot = 0;
    if (semIdx > 0 && semanas[semIdx - 1]) {
      prevTot = filterWeekTx(semanas[semIdx - 1].id).reduce((s, x) => s + (Number(x.monto) || 0), 0);
      deltaVal = totalSem - prevTot;
    }

    const hormiga = tx.filter((m) => (Number(m.monto) || 0) <= 250);
    const hormigaTot = hormiga.reduce((s, m) => s + (Number(m.monto) || 0), 0);
    const hormigaPct = totalSem > 0 ? (hormigaTot / totalSem) * 100 : 0;

    const catMap: Record<string, number> = {};
    tx.forEach((m) => {
      const key = m.categoria || 'Otros';
      catMap[key] = (catMap[key] || 0) + (Number(m.monto) || 0);
    });
    const topCats = Object.entries(catMap)
      .map(([nombre, valor]) => ({ nombre, valor }))
      .sort((a, b) => b.valor - a.valor)
      .slice(0, 6);

    const metodos = [...(data.tarjetas || []).map((t) => t.nombre), 'Efectivo / Débito', 'Sí Vale (Vales)'];
    const cardRows = metodos.map((nombre) => {
      const list = tx.filter((m) => m.tarjeta === nombre);
      const total = list.reduce((s, x) => s + (Number(x.monto) || 0), 0);
      return {
        nombre,
        movs: list.length,
        total,
        pct: totalSem > 0 ? (total / totalSem) * 100 : 0,
      };
    });

    return {
      tx,
      dias,
      totalSem,
      promedio,
      pico,
      deltaVal,
      prevTot,
      hormiga,
      hormigaTot,
      hormigaPct,
      topCats,
      cardRows,
    };
  }, [activeWeek, ambito, data.movimientosContado, data.tarjetas, semIdx, semanas]); // eslint-disable-line react-hooks/exhaustive-deps

  const termoPct = Math.min(100, (weekStats.totalSem / Math.max(weeklyCap, 1)) * 100);
  const termoDiff = weeklyCap - weekStats.totalSem;
  const maxDayVal = Math.max(...weekStats.dias.map((d) => d.total), 100);
  const shownTx = diaSelIdx !== null && weekStats.dias[diaSelIdx] ? weekStats.dias[diaSelIdx].list : weekStats.tx;

  // Mapa de Calor Diario (últimos 28 días) + Días Sin Gasto ($0)
  const heatmap28 = useMemo(() => {
    const endISO = hoyLocalISO();
    const startISO = addDaysISO(endISO, -27);
    const byDate: Record<string, number> = {};
    const itemsByDate: Record<string, MovimientoContado[]> = {};
    (data.movimientosContado || []).forEach((m) => {
      if (ambito !== 'Todos' && m.ambito !== ambito) return;
      if (m.fecha >= startISO && m.fecha <= endISO) {
        byDate[m.fecha] = (byDate[m.fecha] || 0) + (Number(m.monto) || 0);
        if (!itemsByDate[m.fecha]) itemsByDate[m.fecha] = [];
        itemsByDate[m.fecha].push(m);
      }
    });
    const days = Array.from({ length: 28 }, (_, i) => {
      const iso = addDaysISO(startISO, i);
      const total = Math.round((byDate[iso] || 0) * 100) / 100;
      const items = itemsByDate[iso] || [];
      return { iso, total, items };
    });
    const maxVal = Math.max(...days.map((d) => d.total), 1);
    const noSpendCount = days.filter((d) => d.total === 0).length;
    return { days, maxVal, noSpendCount };
  }, [data.movimientosContado, ambito]);

  const selectedHeatmapDay = useMemo(
    () => (heatmapSelISO ? heatmap28.days.find((d) => d.iso === heatmapSelISO) || null : null),
    [heatmap28.days, heatmapSelISO]
  );

  return (
    <div className="space-y-4">
      {/* Navegador Semanal Lun-Dom */}
      <div className="rounded-2xl bg-gradient-to-br from-teal-700 to-sky-700 text-white p-4 sm:p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold flex items-center gap-2">
              <Calendar className="h-5 w-5 text-teal-200" />
              Gastos Diarios (Lun–Dom)
            </h2>
            <p className="text-xs text-teal-100/90 mt-0.5">
              Control semanal de contado, termómetro configurable y radar de gasto hormiga
            </p>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-1.5 rounded-xl bg-white/15 p-1 backdrop-blur-xs">
            <button
              type="button"
              disabled={semIdx <= 0}
              onClick={() => {
                setManualSemIdx(Math.max(0, semIdx - 1));
                setDiaSelIdx(null);
              }}
              className="rounded-lg p-1.5 hover:bg-white/15 disabled:opacity-35 transition cursor-pointer"
              aria-label="Semana anterior"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-2 text-xs font-bold tabular-nums whitespace-nowrap">
              {activeWeek?.label || '—'}
            </span>
            <button
              type="button"
              disabled={semIdx >= semanas.length - 1}
              onClick={() => {
                setManualSemIdx(Math.min(semanas.length - 1, semIdx + 1));
                setDiaSelIdx(null);
              }}
              className="rounded-lg p-1.5 hover:bg-white/15 disabled:opacity-35 transition cursor-pointer"
              aria-label="Semana siguiente"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mt-3 pt-3 border-t border-white/20 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {semanas.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setManualSemIdx(idx);
                  setDiaSelIdx(null);
                }}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                  idx === semIdx
                    ? 'bg-white text-teal-800 shadow-xs'
                    : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                {s.short}
              </button>
            ))}
          </div>

          <select
            value={ambito}
            onChange={(e) => {
              setAmbito(e.target.value as typeof ambito);
              setDiaSelIdx(null);
            }}
            aria-label="Filtrar ámbito"
            className="rounded-lg border border-white/30 bg-white/15 px-2.5 py-1.5 text-xs font-bold text-white focus:outline-none"
          >
            <option value="Todos" className="text-slate-900">Ámbito: Todos</option>
            <option value="Personal" className="text-slate-900">Solo Personal</option>
            <option value="Negocio - SnackPaws" className="text-slate-900">Solo SnackPaws</option>
          </select>
        </div>
      </div>

      {/* KPIs Semanales */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Total Semana"
          value={fmtMXN(weekStats.totalSem)}
          sub={`${weekStats.tx.length} movimientos contado`}
          accent="teal"
          icon={<Receipt className="h-4 w-4" />}
        />
        <KpiCard
          label="Promedio Diario"
          value={fmtMXN(weekStats.promedio)}
          sub="Entre los 7 días"
          accent="sky"
        />
        <KpiCard
          label="Día Pico"
          value={weekStats.pico.total > 0 ? weekStats.pico.largo : 'Sin gastos'}
          sub={fmtMXN(weekStats.pico.total)}
          accent="amber"
          icon={<Flame className="h-4 w-4" />}
        />
        <KpiCard
          label="vs. Semana Ant."
          value={
            weekStats.deltaVal === null
              ? '—'
              : `${weekStats.deltaVal >= 0 ? '+' : '-'}${fmtMXN(Math.abs(weekStats.deltaVal))}`
          }
          sub={weekStats.deltaVal === null ? 'Sin semana previa' : `Previa: ${fmtMXN(weekStats.prevTot)}`}
          accent={weekStats.deltaVal === null ? 'slate' : weekStats.deltaVal <= 0 ? 'emerald' : 'coral'}
          icon={
            weekStats.deltaVal !== null && weekStats.deltaVal <= 0 ? (
              <TrendingDown className="h-4 w-4" />
            ) : (
              <TrendingUp className="h-4 w-4" />
            )
          }
        />
      </div>

      {/* Termómetro Semanal Configurable */}
      <SectionCard
        title="Termómetro Semanal de Gasto"
        subtitle={
          termoDiff >= 0
            ? `Llevas ${fmtMXN(weekStats.totalSem)} · Te quedan ${fmtMXN(termoDiff)} dentro de tu límite`
            : `Llevas ${fmtMXN(weekStats.totalSem)} · Te pasaste por ${fmtMXN(Math.abs(termoDiff))}`
        }
        right={
          <div className="flex items-center gap-2 rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-1.5">
            <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" />
            <label htmlFor="weekly-cap-range" className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Tope:
            </label>
            <input
              id="weekly-cap-range"
              type="range"
              min={500}
              max={3000}
              step={100}
              value={weeklyCap}
              onChange={(e) => setWeeklyCap(Number(e.target.value))}
              className="w-24 accent-teal-600 cursor-pointer"
            />
            <span className="text-xs font-extrabold text-teal-700 dark:text-teal-300 tabular-nums">
              ${weeklyCap.toLocaleString('es-MX')}
            </span>
          </div>
        }
      >
        <ProgressBar
          pct={termoPct}
          heightClass="h-3.5"
          colorClass={termoDiff < 0 ? 'bg-red-600' : termoPct >= 75 ? 'bg-amber-500' : 'bg-emerald-500'}
        />
        <div className="mt-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          <span>
            Gastado: <strong className="text-slate-900 dark:text-white">{fmtMXN(weekStats.totalSem)}</strong> ({termoPct.toFixed(0)}%)
          </span>
          <span>
            Meta semanal: <strong className="text-slate-900 dark:text-white">{fmtMXN(weeklyCap)}</strong>
          </span>
        </div>
      </SectionCard>

      {/* Barras Diarias Clickeables + Radar Hormiga */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard
          title="Gasto Diario (Lun a Dom)"
          subtitle="Toca cualquier barra para filtrar los movimientos de ese día"
          right={
            diaSelIdx !== null && (
              <button
                type="button"
                onClick={() => setDiaSelIdx(null)}
                className="inline-flex items-center gap-1 rounded-lg bg-teal-100 dark:bg-teal-950/70 px-2.5 py-1 text-xs font-bold text-teal-800 dark:text-teal-300 cursor-pointer"
              >
                Ver semana <X className="h-3.5 w-3.5" />
              </button>
            )
          }
        >
          <div className="grid grid-cols-7 gap-2 items-end h-48 pt-6 pb-2">
            {weekStats.dias.map((d, idx) => {
              const hPct = d.total > 0 ? Math.max(10, (d.total / maxDayVal) * 100) : 3;
              const isSelected = diaSelIdx === idx;
              const isDimmed = diaSelIdx !== null && !isSelected;
              const isPeak = d.total > 0 && d.total === weekStats.pico.total;
              return (
                <button
                  key={d.fecha}
                  type="button"
                  onClick={() => setDiaSelIdx(isSelected ? null : idx)}
                  className="flex flex-col items-center justify-end h-full group cursor-pointer focus:outline-none"
                >
                  <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300 tabular-nums mb-1 h-4">
                    {d.total > 0 ? `$${Math.round(d.total)}` : ''}
                  </span>
                  <div className="w-full flex-1 flex items-end justify-center">
                    <div
                      className={`w-full max-w-[38px] rounded-t-lg transition-all duration-200 ${
                        isDimmed
                          ? 'bg-slate-200 dark:bg-slate-800'
                          : isPeak
                          ? 'bg-amber-500 group-hover:bg-amber-400'
                          : 'bg-teal-600 group-hover:bg-teal-500'
                      } ${isSelected ? 'ring-2 ring-sky-500 ring-offset-2 dark:ring-offset-slate-900' : ''}`}
                      style={{ height: `${hPct}%` }}
                    />
                  </div>
                  <span className="mt-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200">{d.corto}</span>
                  <span className="text-[9.5px] text-slate-400 tabular-nums">{fmtDiaCorto(d.fecha)}</span>
                </button>
              );
            })}
          </div>
        </SectionCard>

        <SectionCard
          title="Radar de Gasto Hormiga y Top Categorías"
          subtitle="Compras de contado menores o iguales a $250 MXN"
        >
          <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 flex items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300">
                <Bug className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[10.5px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                  Gasto Hormiga (≤ $250)
                </div>
                <div className="text-lg font-extrabold text-amber-900 dark:text-amber-100 tabular-nums">
                  {fmtMXN(weekStats.hormigaTot)}{' '}
                  <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                    ({weekStats.hormiga.length} compras)
                  </span>
                </div>
              </div>
            </div>
            <Badge
              variant={
                weekStats.hormigaPct >= 45 ? 'bad' : weekStats.hormigaPct >= 25 ? 'warn' : 'ok'
              }
            >
              {weekStats.hormigaPct.toFixed(1)}%
            </Badge>
          </div>

          {weekStats.topCats.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-4">Sin compras de contado en esta semana.</p>
          ) : (
            <div className="space-y-2.5">
              {weekStats.topCats.map((c, idx) => {
                const maxV = weekStats.topCats[0]?.valor || 1;
                const pct = weekStats.totalSem > 0 ? (c.valor / weekStats.totalSem) * 100 : 0;
                return (
                  <div key={c.nombre}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">{c.nombre}</span>
                      <span className="tabular-nums text-slate-600 dark:text-slate-300">
                        <strong className="text-slate-900 dark:text-white">{fmtMXN(c.valor)}</strong> ({pct.toFixed(0)}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${(c.valor / maxV) * 100}%`,
                          backgroundColor: CAT_COLORS[idx % CAT_COLORS.length],
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>
      </div>

      {/* Tabla 13 Tarjetas + Efectivo + Sí Vale & Movimientos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard
          title="Gasto Semanal por Tarjeta y Método"
          subtitle={`Las ${(data.tarjetas || []).length} tarjetas activas + Efectivo / Débito + Sí Vale (Vales)`}
        >
          <div className="overflow-x-auto -mx-2 px-2">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-2 font-bold">Tarjeta / Método</th>
                  <th className="py-2 px-2 text-right font-bold">Movs</th>
                  <th className="py-2 px-2 text-right font-bold">Total</th>
                  <th className="py-2 pl-2 text-right font-bold">%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {weekStats.cardRows.map((r) => (
                  <tr key={r.nombre} className={r.total === 0 ? 'opacity-50' : ''}>
                    <td className="py-2 pr-2 font-semibold text-slate-800 dark:text-slate-100">{r.nombre}</td>
                    <td className="py-2 px-2 text-right tabular-nums text-slate-600 dark:text-slate-300">{r.movs}</td>
                    <td className="py-2 px-2 text-right font-bold tabular-nums text-slate-900 dark:text-white">
                      {fmtMXN(r.total)}
                    </td>
                    <td className="py-2 pl-2 text-right tabular-nums text-slate-500">{r.pct.toFixed(1)}%</td>
                  </tr>
                ))}
                <tr className="bg-slate-50 dark:bg-slate-800/60 font-extrabold">
                  <td className="py-2.5 pr-2 text-slate-900 dark:text-white">Total Semana</td>
                  <td className="py-2.5 px-2 text-right tabular-nums">{weekStats.tx.length}</td>
                  <td className="py-2.5 px-2 text-right tabular-nums text-teal-700 dark:text-teal-300">
                    {fmtMXN(weekStats.totalSem)}
                  </td>
                  <td className="py-2.5 pl-2 text-right tabular-nums">100%</td>
                </tr>
              </tbody>
            </table>
          </div>
        </SectionCard>

        <SectionCard
          title={
            diaSelIdx !== null && weekStats.dias[diaSelIdx]
              ? `Movimientos del ${weekStats.dias[diaSelIdx].largo}`
              : `Movimientos (${activeWeek?.short || ''})`
          }
          subtitle={`${shownTx.length} movimiento(s) registrados en Tickets`}
        >
          {shownTx.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              Sin movimientos de contado en este rango.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[420px] overflow-y-auto">
              {shownTx.map((m) => (
                <div key={m.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{m.concepto}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>{fmtDiaCorto(m.fecha)}</span>
                      <span>·</span>
                      <span>{m.tarjeta}</span>
                      <span>·</span>
                      <span className="text-teal-700 dark:text-teal-300 font-medium">{m.categoria}</span>
                    </div>
                  </div>
                  <div className="shrink-0 flex items-center gap-2">
                    <div className="text-right">
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white tabular-nums">
                        {fmtMXN(m.monto)}
                      </div>
                      {m.monto <= 250 && (
                        <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">Hormiga</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onEditTicket(m)}
                      title="Editar o eliminar ticket"
                      aria-label={`Editar ${m.concepto}`}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-400 hover:text-teal-700 dark:hover:text-teal-300 hover:border-teal-400 cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      {/* Mapa de Calor Diario (últimos 28 días) */}
      <SectionCard
        title="Mapa de Calor Diario (Últimos 28 días)"
        subtitle="Toca cualquier día para ver el desglose exacto de lo que consumiste"
        right={
          <Badge variant="ok" className="tabular-nums">
            {heatmap28.noSpendCount} días sin gasto ($0)
          </Badge>
        }
      >
        <div className="grid grid-cols-7 gap-2">
          {heatmap28.days.map((d) => {
            const ratio = d.total > 0 ? d.total / heatmap28.maxVal : 0;
            const isSelected = heatmapSelISO === d.iso;
            const bg =
              d.total === 0
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200/80 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                : ratio < 0.25
                ? 'bg-teal-100 dark:bg-teal-950/70 border-teal-200 dark:border-teal-800 text-teal-900 dark:text-teal-200'
                : ratio < 0.6
                ? 'bg-amber-200/80 dark:bg-amber-900/50 border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-100'
                : 'bg-orange-500/85 dark:bg-orange-600/80 border-orange-500 text-white';
            return (
              <button
                key={d.iso}
                type="button"
                onClick={() => setHeatmapSelISO(isSelected ? null : d.iso)}
                title={`${d.iso}: ${fmtMXN(d.total)} (${d.items.length} movs)`}
                aria-pressed={isSelected}
                className={`rounded-xl border p-2 text-center transition cursor-pointer hover:scale-[1.03] focus:outline-none ${bg} ${
                  isSelected
                    ? 'ring-2 ring-sky-500 ring-offset-2 dark:ring-offset-slate-900 scale-[1.04] shadow-sm'
                    : ''
                }`}
              >
                <div className="text-[10px] font-bold opacity-80">{fmtDiaCorto(d.iso)}</div>
                <div className="mt-0.5 text-[11px] font-extrabold tabular-nums">
                  {d.total === 0 ? '$0' : `$${Math.round(d.total)}`}
                </div>
                {d.items.length > 0 && (
                  <div className="text-[9px] font-semibold opacity-75 tabular-nums">
                    {d.items.length} {d.items.length === 1 ? 'mov' : 'movs'}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>
            {selectedHeatmapDay
              ? `Mostrando desglose de ${fmtFechaLargaEs(selectedHeatmapDay.iso)}`
              : 'Tip: toca un cuadro para ver qué compraste ese día'}
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-emerald-200 dark:bg-emerald-900" />$0 (Sin gasto)</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-teal-300 dark:bg-teal-800" />Bajo</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-amber-300 dark:bg-amber-800" />Medio</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-orange-500" />Alto</span>
          </div>
        </div>

        {/* Desglose interactivo del día seleccionado */}
        {selectedHeatmapDay && (
          <div className="mt-4 rounded-2xl border border-sky-200 dark:border-sky-800/80 bg-slate-50/90 dark:bg-slate-950/60 p-3.5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-extrabold text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                  <span>Desglose del {fmtFechaLargaEs(selectedHeatmapDay.iso)}</span>
                  <Badge variant={selectedHeatmapDay.total === 0 ? 'ok' : 'teal'} className="tabular-nums">
                    {fmtMXN(selectedHeatmapDay.total)}
                  </Badge>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {selectedHeatmapDay.items.length === 0
                    ? 'Día sin gasto registrado'
                    : `${selectedHeatmapDay.items.length} consumo(s) registrado(s)`}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHeatmapSelISO(null)}
                aria-label="Cerrar desglose del día"
                className="rounded-lg p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {selectedHeatmapDay.items.length === 0 ? (
              <div className="rounded-xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 px-3 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                ¡Día sin gasto ($0)! No registraste consumos de contado este día.
              </div>
            ) : (
              <>
                {/* Resumen rápido por categoría de ese día */}
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(
                    selectedHeatmapDay.items.reduce<Record<string, number>>((acc, item) => {
                      const k = item.categoria || 'Otros';
                      acc[k] = (acc[k] || 0) + (Number(item.monto) || 0);
                      return acc;
                    }, {})
                  )
                    .sort((a, b) => b[1] - a[1])
                    .map(([cat, val]) => (
                      <span
                        key={cat}
                        className="inline-flex items-center gap-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 tabular-nums"
                      >
                        <span>{cat}:</span>
                        <strong className="text-teal-700 dark:text-teal-300">{fmtMXN(val)}</strong>
                      </span>
                    ))}
                </div>

                {/* Lista detallada de consumos */}
                <div className="divide-y divide-slate-200/70 dark:divide-slate-800">
                  {selectedHeatmapDay.items.map((m) => (
                    <div key={m.id} className="py-2 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{m.concepto}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                          <span>{m.tarjeta}</span>
                          <span>·</span>
                          <span className="text-teal-700 dark:text-teal-300 font-medium">{m.categoria}</span>
                          {m.ambito === 'Negocio - SnackPaws' && <Badge variant="warn">SnackPaws</Badge>}
                        </div>
                      </div>
                      <div className="shrink-0 flex items-center gap-2">
                        <div className="text-right">
                          <div className="text-xs font-extrabold text-slate-900 dark:text-white tabular-nums">
                            {fmtMXN(m.monto)}
                          </div>
                          {m.monto <= 250 && (
                            <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">Hormiga</span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onEditTicket(m)}
                          title="Editar o eliminar ticket"
                          aria-label={`Editar ${m.concepto}`}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1.5 text-slate-400 hover:text-teal-700 dark:hover:text-teal-300 hover:border-teal-400 cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
