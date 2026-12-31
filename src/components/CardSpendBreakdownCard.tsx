import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, CreditCard, Layers, Receipt } from 'lucide-react';
import type { DashboardData } from '../types/finance';
import { fmtMXN, getEnCurso } from '../utils/format';
import { Badge, SectionCard } from './ui/Primitives';
import { BankLogo } from './ui/BankLogo';

type BreakdownFilter = 'all' | 'saldo' | 'contado' | 'msi';

export function CardSpendBreakdownCard({ data }: { data: DashboardData }) {
  const [filter, setFilter] = useState<BreakdownFilter>('all');
  const [expandedCard, setExpandedCard] = useState<string | null>(null);

  const summary = useMemo(() => {
    const tarjetas = data.tarjetas || [];
    const movs = data.movimientosContado || [];
    const bola = data.bolaDeNieve || [];

    const rows = tarjetas.map((t) => {
      const enCurso = Math.max(0, getEnCurso(t));
      const pagoCorte = Math.max(0, Number(t.pagoCorte) || 0);
      const msi = Math.max(0, Number(t.msi) || 0);
      const total = Math.max(0, Number(t.total) || enCurso + pagoCorte + msi);
      const contadoTotal = Math.round((enCurso + pagoCorte) * 100) / 100;
      const uso = t.limite > 0 ? (total / t.limite) * 100 : 0;

      const cardMovs = movs.filter((m) => m.tarjeta === t.nombre);
      const cardMsiItems = bola.filter((b) => b.tarjeta === t.nombre);
      const cuotaMsiMes = Math.round(cardMsiItems.reduce((s, b) => s + (Number(b.pagoMensual) || 0), 0) * 100) / 100;

      const denom = Math.max(1, enCurso + pagoCorte + msi);
      const pctEnCurso = (enCurso / denom) * 100;
      const pctCorte = (pagoCorte / denom) * 100;
      const pctMsi = (msi / denom) * 100;

      return {
        tarjeta: t,
        enCurso,
        pagoCorte,
        contadoTotal,
        msi,
        total,
        uso,
        cardMovs,
        cardMsiItems,
        cuotaMsiMes,
        pctEnCurso,
        pctCorte,
        pctMsi,
      };
    });

    const sorted = [...rows].sort((a, b) => b.total - a.total);
    const totalContado = Math.round(sorted.reduce((s, r) => s + r.contadoTotal, 0) * 100) / 100;
    const totalEnCurso = Math.round(sorted.reduce((s, r) => s + r.enCurso, 0) * 100) / 100;
    const totalCorte = Math.round(sorted.reduce((s, r) => s + r.pagoCorte, 0) * 100) / 100;
    const totalMsi = Math.round(sorted.reduce((s, r) => s + r.msi, 0) * 100) / 100;
    const totalCuotaMes = Math.round(sorted.reduce((s, r) => s + r.cuotaMsiMes, 0) * 100) / 100;
    const totalDeuda = Math.round(sorted.reduce((s, r) => s + r.total, 0) * 100) / 100;

    return {
      rows: sorted,
      totalContado,
      totalEnCurso,
      totalCorte,
      totalMsi,
      totalCuotaMes,
      totalDeuda,
    };
  }, [data.bolaDeNieve, data.movimientosContado, data.tarjetas]);

  const visibleRows = useMemo(() => {
    if (filter === 'saldo') return summary.rows.filter((r) => r.total > 0);
    if (filter === 'contado') return summary.rows.filter((r) => r.contadoTotal > 0);
    if (filter === 'msi') return summary.rows.filter((r) => r.msi > 0);
    return summary.rows;
  }, [filter, summary.rows]);

  return (
    <SectionCard
      title="Desglose en Vivo por Tarjeta: Contado vs. MSI"
      subtitle="Mira exactamente cuánto llevas de contado (en curso + corte) y cuánto tienes en Meses Sin Intereses en cada tarjeta"
      right={<Layers className="h-4 w-4 text-[#635bff]" />}
    >
      {/* Resumen Global Contado vs MSI */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-4">
        <div className="rounded-2xl border border-sky-200/80 dark:border-sky-900/60 bg-sky-50/60 dark:bg-sky-950/25 p-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
            Total Contado + Corte
          </div>
          <div className="mt-1 text-lg font-extrabold tabular-nums text-[#0a2540] dark:text-white">
            {fmtMXN(summary.totalContado)}
          </div>
          <div className="text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
            En curso {fmtMXN(summary.totalEnCurso)} · Corte {fmtMXN(summary.totalCorte)}
          </div>
        </div>

        <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/25 p-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#635bff] dark:text-indigo-300">
            Total Meses Sin Intereses
          </div>
          <div className="mt-1 text-lg font-extrabold tabular-nums text-[#0a2540] dark:text-white">
            {fmtMXN(summary.totalMsi)}
          </div>
          <div className="text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
            Cuota mensual activa: {fmtMXN(summary.totalCuotaMes)}/mes
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Deuda Consolidada
          </div>
          <div className="mt-1 text-lg font-extrabold tabular-nums text-[#0a2540] dark:text-white">
            {fmtMXN(summary.totalDeuda)}
          </div>
          <div className="text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
            {summary.totalDeuda > 0
              ? `${((summary.totalMsi / summary.totalDeuda) * 100).toFixed(0)}% MSI · ${((summary.totalContado / summary.totalDeuda) * 100).toFixed(0)}% Contado/Corte`
              : 'Sin deuda activa'}
          </div>
        </div>
      </div>

      {/* Filtros + Leyenda */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: `Todas (${summary.rows.length})` },
              { id: 'saldo', label: 'Con saldo' },
              { id: 'contado', label: 'Con Contado' },
              { id: 'msi', label: 'Con MSI' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`rounded-xl px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                filter === f.id
                  ? 'bg-gradient-to-r from-[#635bff] to-[#3b82f6] text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-[#00b4d8]" />
            Contado (en curso)
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            Corte cerrado
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-[#635bff]" />
            MSI
          </span>
        </div>
      </div>

      {/* Lista por tarjeta */}
      <div className="space-y-2.5">
        {visibleRows.map((r) => {
          const isOpen = expandedCard === r.tarjeta.nombre;
          const hasDetails = r.cardMovs.length > 0 || r.cardMsiItems.length > 0;
          return (
            <div
              key={r.tarjeta.nombre}
              className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-950/40 p-3.5 transition hover:border-indigo-300 dark:hover:border-indigo-800"
            >
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <BankLogo tarjeta={r.tarjeta.nombre} size="sm" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs sm:text-sm font-extrabold text-[#0a2540] dark:text-white truncate">
                        {r.tarjeta.nombre}
                      </span>
                      <Badge variant={r.uso >= 30 ? 'bad' : r.uso >= 25 ? 'warn' : 'ok'} className="tabular-nums">
                        {r.uso.toFixed(1)}%
                      </Badge>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Corte día {r.tarjeta.corte} · Límite {fmtMXN(r.tarjeta.limite)}
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-sm sm:text-base font-extrabold tabular-nums text-[#0a2540] dark:text-white">
                    {fmtMXN(r.total)}
                  </div>
                  {hasDetails && (
                    <button
                      type="button"
                      onClick={() => setExpandedCard(isOpen ? null : r.tarjeta.nombre)}
                      className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#635bff] dark:text-indigo-300 hover:underline cursor-pointer"
                    >
                      {isOpen ? 'Ocultar' : 'Ver detalle'}
                      {isOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                    </button>
                  )}
                </div>
              </div>

              {/* Barra apilada Contado vs Corte vs MSI */}
              <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 flex">
                {r.total > 0 ? (
                  <>
                    {r.enCurso > 0 && (
                      <div
                        className="h-full bg-[#00b4d8]"
                        style={{ width: `${r.pctEnCurso}%` }}
                        title={`Contado en curso: ${fmtMXN(r.enCurso)}`}
                      />
                    )}
                    {r.pagoCorte > 0 && (
                      <div
                        className="h-full bg-amber-500"
                        style={{ width: `${r.pctCorte}%` }}
                        title={`Corte cerrado: ${fmtMXN(r.pagoCorte)}`}
                      />
                    )}
                    {r.msi > 0 && (
                      <div
                        className="h-full bg-[#635bff]"
                        style={{ width: `${r.pctMsi}%` }}
                        title={`MSI pendiente: ${fmtMXN(r.msi)}`}
                      />
                    )}
                  </>
                ) : (
                  <div className="h-full w-full bg-emerald-500/20" />
                )}
              </div>

              {/* 3 columnas exactas */}
              <div className="mt-2.5 grid grid-cols-3 gap-2 text-[11px]">
                <div className="rounded-xl bg-sky-50/70 dark:bg-sky-950/30 px-2.5 py-1.5">
                  <div className="text-slate-500 dark:text-slate-400">Contado (en curso)</div>
                  <div className="font-extrabold tabular-nums text-sky-700 dark:text-sky-300">
                    {fmtMXN(r.enCurso)}
                  </div>
                </div>
                <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/30 px-2.5 py-1.5">
                  <div className="text-slate-500 dark:text-slate-400">Corte cerrado</div>
                  <div className="font-extrabold tabular-nums text-amber-700 dark:text-amber-300">
                    {fmtMXN(r.pagoCorte)}
                  </div>
                </div>
                <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 px-2.5 py-1.5">
                  <div className="text-slate-500 dark:text-slate-400">MSI pendiente</div>
                  <div className="font-extrabold tabular-nums text-[#635bff] dark:text-indigo-300">
                    {fmtMXN(r.msi)}
                  </div>
                  {r.cuotaMsiMes > 0 && (
                    <div className="text-[10px] text-slate-500 tabular-nums">{fmtMXN(r.cuotaMsiMes)}/mes</div>
                  )}
                </div>
              </div>

              {/* Detalle expandible de compras Contado y MSI de esa tarjeta */}
              {isOpen && hasDetails && (
                <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-sky-700 dark:text-sky-300 mb-1.5">
                      <Receipt className="h-3.5 w-3.5" />
                      Compras de Contado ({r.cardMovs.length})
                    </div>
                    {r.cardMovs.length === 0 ? (
                      <div className="text-[11px] text-slate-500">Sin compras de contado recientes registradas.</div>
                    ) : (
                      <div className="space-y-1 max-h-44 overflow-y-auto pr-1">
                        {r.cardMovs.slice(0, 12).map((m, idx) => (
                          <div
                            key={m.id || `${m.fecha}-${idx}`}
                            className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-[#0a2540] dark:text-slate-100 truncate">
                                {m.concepto}
                              </div>
                              <div className="text-[10px] text-slate-500">
                                {m.fecha} · {m.categoria}
                              </div>
                            </div>
                            <span
                              className={`shrink-0 font-extrabold tabular-nums ${
                                m.monto < 0 ? 'text-emerald-600' : 'text-[#0a2540] dark:text-white'
                              }`}
                            >
                              {fmtMXN(m.monto)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#635bff] dark:text-indigo-300 mb-1.5">
                      <CreditCard className="h-3.5 w-3.5" />
                      Compras a MSI ({r.cardMsiItems.length})
                    </div>
                    {r.cardMsiItems.length === 0 ? (
                      <div className="text-[11px] text-slate-500">Sin compras activas a MSI en esta tarjeta.</div>
                    ) : (
                      <div className="space-y-1 max-h-44 overflow-y-auto pr-1">
                        {r.cardMsiItems.map((b, idx) => (
                          <div
                            key={`${b.concepto}-${idx}`}
                            className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-[#0a2540] dark:text-slate-100 truncate">
                                {b.concepto}
                              </div>
                              <div className="text-[10px] text-slate-500">
                                Quedan {b.cuotas} de {b.plazoTotal} · {fmtMXN(b.pagoMensual)}/mes · Fin {b.fin}
                              </div>
                            </div>
                            <span className="shrink-0 font-extrabold tabular-nums text-[#635bff] dark:text-indigo-300">
                              {fmtMXN(b.saldo)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </SectionCard>
  );
}
