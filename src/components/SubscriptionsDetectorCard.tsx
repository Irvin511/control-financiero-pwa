import { useMemo, useState } from 'react';
import { Radar, TrendingUp, Scissors } from 'lucide-react';
import type { DashboardData, RecurringExpense } from '../types/finance';
import { fmtMXN } from '../utils/format';
import { Badge, SectionCard } from './ui/Primitives';
import { BankLogo } from './ui/BankLogo';

interface DetectedSub {
  id: string;
  nombre: string;
  tarjeta: string;
  montoMensual: number;
  mesesDetectados: number;
  aumento?: number;
  fuente: 'detectado' | 'fijo';
}

const SUB_KEYWORDS = [
  'netflix', 'spotify', 'google', 'movistar', 'meli', 'amazon prime', 'prime',
  'youtube', 'icloud', 'apple', 'disney', 'max', 'hbo', 'chatgpt', 'openai',
  'gym', 'smart fit', 'totalpass', 'izzi', 'telmex', 'totalplay', 'telcel', 'at&t', 'ppr',
];

function cleanKey(s: string): string {
  return (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function SubscriptionsDetectorCard({
  data,
  recurringItems,
}: {
  data: DashboardData;
  recurringItems: RecurringExpense[];
}) {
  const [cancelledIds, setCancelledIds] = useState<Record<string, boolean>>({});

  const subs = useMemo<DetectedSub[]>(() => {
    const movs = (data.movimientosContado || []).filter((m) => Number(m.monto) > 0);
    const groups: Record<
      string,
      { label: string; tarjeta: string; byPeriod: Record<string, number> }
    > = {};

    movs.forEach((m) => {
      const key = cleanKey(m.concepto);
      if (!key) return;
      const per = m.periodo || (m.fecha || '').slice(0, 7);
      if (!per) return;
      if (!groups[key]) {
        groups[key] = { label: (m.concepto || '').trim(), tarjeta: m.tarjeta || 'Sin tarjeta', byPeriod: {} };
      }
      groups[key].byPeriod[per] = (groups[key].byPeriod[per] || 0) + Number(m.monto);
    });

    const detected: DetectedSub[] = [];
    const usedKeys = new Set<string>();

    // 1. Movimientos que aparecen en >= 2 meses O coinciden con palabras clave de suscripción
    Object.entries(groups).forEach(([key, g]) => {
      const periods = Object.keys(g.byPeriod).sort();
      const isSubWord = SUB_KEYWORDS.some((kw) => key.includes(kw));
      if (periods.length >= 2 || isSubWord) {
        const latest = g.byPeriod[periods[periods.length - 1]];
        const prev = periods.length >= 2 ? g.byPeriod[periods[periods.length - 2]] : latest;
        const diff = latest - prev;
        detected.push({
          id: `det-${key}`,
          nombre: g.label,
          tarjeta: g.tarjeta,
          montoMensual: Math.round(latest * 100) / 100,
          mesesDetectados: periods.length,
          aumento: diff > 5 ? Math.round(diff * 100) / 100 : undefined,
          fuente: 'detectado',
        });
        usedKeys.add(key);
      }
    });

    // 2. Complementar con fijos configurados que aún no aparezcan
    (recurringItems || []).forEach((r) => {
      const k = cleanKey(r.nombre);
      const already = Array.from(usedKeys).some((uk) => uk.includes(k) || k.includes(uk) || (r.keywords || []).some((kw) => uk.includes(cleanKey(kw))));
      if (!already && Number(r.monto) > 0) {
        detected.push({
          id: `fij-${r.id}`,
          nombre: r.nombre,
          tarjeta: r.tarjeta,
          montoMensual: Number(r.monto),
          mesesDetectados: 1,
          fuente: 'fijo',
        });
      }
    });

    return detected.sort((a, b) => b.montoMensual - a.montoMensual);
  }, [data.movimientosContado, recurringItems]);

  const totals = useMemo(() => {
    let activeMonthly = 0;
    let savedYearly = 0;
    subs.forEach((s) => {
      if (cancelledIds[s.id]) {
        savedYearly += s.montoMensual * 12;
      } else {
        activeMonthly += s.montoMensual;
      }
    });
    return {
      activeMonthly: Math.round(activeMonthly * 100) / 100,
      activeYearly: Math.round(activeMonthly * 12 * 100) / 100,
      savedYearly: Math.round(savedYearly * 100) / 100,
    };
  }, [subs, cancelledIds]);

  const toggleCancel = (id: string) => {
    setCancelledIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <SectionCard
      title="Detector de Suscripciones y Cargos Recurrentes"
      subtitle="Escanea cargos repetidos en tu historial y calcula su impacto anual (simula bajas para ver cuánto ahorras)"
      right={
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="info" className="tabular-nums">
            <Radar className="h-3 w-3" />
            {fmtMXN(totals.activeMonthly)}/mes
          </Badge>
          <Badge variant="warn" className="tabular-nums">
            {fmtMXN(totals.activeYearly)}/año
          </Badge>
        </div>
      }
    >
      {totals.savedYearly > 0 && (
        <div className="mb-3 rounded-xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 px-3.5 py-2.5 text-xs font-bold text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5">
            <Scissors className="h-3.5 w-3.5" />
            Simulación de ahorro anual si cancelas las marcadas:
          </span>
          <span className="text-sm font-extrabold tabular-nums">{fmtMXN(totals.savedYearly)} / año</span>
        </div>
      )}

      {subs.length === 0 ? (
        <div className="text-xs text-slate-500 py-3">
          Aún no hay suficientes meses repetidos para detectar suscripciones automáticas.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {subs.map((s) => {
            const isOff = !!cancelledIds[s.id];
            return (
              <div
                key={s.id}
                className={`rounded-xl border p-3 flex items-center justify-between gap-2.5 transition ${
                  isOff
                    ? 'border-slate-200/60 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/30 opacity-65'
                    : 'border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-950/50'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <BankLogo tarjeta={s.tarjeta} size="sm" />
                  <div className="min-w-0">
                    <div className={`text-xs font-extrabold text-[#0a2540] dark:text-white truncate ${isOff ? 'line-through' : ''}`}>
                      {s.nombre}
                    </div>
                    <div className="text-[10.5px] text-slate-500 truncate">
                      {s.tarjeta} · {s.mesesDetectados > 1 ? `${s.mesesDetectados} meses` : 'Fijo registrado'}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
                      <span className="font-extrabold text-[#635bff] dark:text-indigo-300">{fmtMXN(s.montoMensual)}/mes</span>
                      <span className="text-slate-400">({fmtMXN(s.montoMensual * 12)}/año)</span>
                      {s.aumento && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-600">
                          <TrendingUp className="h-3 w-3" />+{fmtMXN(s.aumento)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleCancel(s.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer shrink-0 ${
                    isOff
                      ? 'bg-[#635bff] text-white border-[#635bff]'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-rose-300'
                  }`}
                >
                  {isOff ? 'Reactivar' : 'Simular baja'}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
}
