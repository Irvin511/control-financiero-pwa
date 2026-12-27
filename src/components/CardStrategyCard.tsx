import { useMemo, useState } from 'react';
import { Award, ShieldAlert, SlidersHorizontal } from 'lucide-react';
import type { DashboardData } from '../types/finance';
import { fmtMXN } from '../utils/format';
import { Badge, SectionCard } from './ui/Primitives';
import { BankLogo } from './ui/BankLogo';

type CardAction = 'usar' | 'guardar' | 'cancelar';

interface CardStrategyEntry {
  action: CardAction;
  anualidad: boolean;
  masAntigua: boolean;
}

const STORAGE_KEY = 'cf_irvin_card_strategy_v1';

function defaultStrategyFor(nombre: string, limite: number): CardStrategyEntry {
  const s = nombre.toLowerCase();
  if (s.includes('hsbc zero') || limite <= 10000) {
    return { action: 'cancelar', anualidad: false, masAntigua: false };
  }
  if (s.includes('rappi') || s.includes('nu ') || s.includes('openbank')) {
    return { action: 'guardar', anualidad: false, masAntigua: false };
  }
  return { action: 'usar', anualidad: s.includes('costco') || s.includes('bbva'), masAntigua: false };
}

function loadStrategies(): Record<string, CardStrategyEntry> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, CardStrategyEntry>) : {};
  } catch {
    return {};
  }
}

function saveStrategies(map: Record<string, CardStrategyEntry>) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignorar
  }
}

export function CardStrategyCard({ data }: { data: DashboardData }) {
  const [savedMap, setSavedMap] = useState<Record<string, CardStrategyEntry>>(() => loadStrategies());

  const getEntry = (nombre: string, limite: number): CardStrategyEntry =>
    savedMap[nombre] || defaultStrategyFor(nombre, limite);

  const updateEntry = (nombre: string, limite: number, patch: Partial<CardStrategyEntry>) => {
    setSavedMap((prev) => {
      const current = prev[nombre] || defaultStrategyFor(nombre, limite);
      const next = { ...prev, [nombre]: { ...current, ...patch } };
      saveStrategies(next);
      return next;
    });
  };

  const sim = useMemo(() => {
    const tarjetas = data.tarjetas || [];
    const totalDeuda = tarjetas.reduce((s, t) => s + (Number(t.total) || 0), 0);
    const totalLimite = tarjetas.reduce((s, t) => s + (Number(t.limite) || 0), 0);
    const usoActual = totalLimite > 0 ? (totalDeuda / totalLimite) * 100 : 0;

    let limiteCancelado = 0;
    let countCancelar = 0;
    let countUsar = 0;
    let countGuardar = 0;
    let alertaAntigua = false;

    tarjetas.forEach((t) => {
      const st = savedMap[t.nombre] || defaultStrategyFor(t.nombre, t.limite);
      if (st.action === 'cancelar') {
        limiteCancelado += Number(t.limite) || 0;
        countCancelar++;
        if (st.masAntigua) alertaAntigua = true;
      } else if (st.action === 'guardar') {
        countGuardar++;
      } else {
        countUsar++;
      }
    });

    const limiteDespues = Math.max(1, totalLimite - limiteCancelado);
    const usoDespues = (totalDeuda / limiteDespues) * 100;

    return {
      usoActual,
      usoDespues,
      limiteCancelado,
      countCancelar,
      countUsar,
      countGuardar,
      alertaAntigua,
    };
  }, [data.tarjetas, savedMap]);

  return (
    <SectionCard
      title="Plan de Tarjetas (Usar / Guardar en $0 / Cancelar) + Simulador Buró"
      subtitle="Clasifica tus tarjetas para quedarte con 2–3 en uso diario sin dañar tu score en Buró"
      right={<SlidersHorizontal className="h-4 w-4 text-[#635bff]" />}
    >
      {/* Simulador de impacto en Buró */}
      <div className="mb-4 rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/25 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
              Simulador Buró si cancelas las {sim.countCancelar} marcadas
            </div>
            <div className="mt-0.5 text-sm font-extrabold text-[#0a2540] dark:text-white tabular-nums">
              Uso global: {sim.usoActual.toFixed(1)}% →{' '}
              <span className={sim.usoDespues >= 30 ? 'text-rose-600' : 'text-emerald-600'}>
                {sim.usoDespues.toFixed(1)}%
              </span>
              <span className="ml-2 text-xs font-medium text-slate-500">
                (−{fmtMXN(sim.limiteCancelado)} de línea)
              </span>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Badge variant="teal">{sim.countUsar} Usar</Badge>
            <Badge variant="info">{sim.countGuardar} Guardar $0</Badge>
            <Badge variant="bad">{sim.countCancelar} Cancelar</Badge>
          </div>
        </div>
        {sim.alertaAntigua && (
          <div className="mt-2 flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-300">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>Ojo: marcaste tu tarjeta más antigua para cancelar. Si no cobra anualidad, mejor déjala en «Guardar $0».</span>
          </div>
        )}
      </div>

      {/* Lista de tarjetas clasificables */}
      <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
        {(data.tarjetas || []).map((t) => {
          const st = getEntry(t.nombre, t.limite);
          const uso = t.limite > 0 ? (t.total / t.limite) * 100 : 0;
          return (
            <div key={t.nombre} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <BankLogo tarjeta={t.nombre} size="sm" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-extrabold text-[#0a2540] dark:text-white truncate">
                      {t.nombre}
                    </span>
                    <Badge variant={uso >= 30 ? 'bad' : uso >= 25 ? 'warn' : 'ok'} className="tabular-nums">
                      {uso.toFixed(1)}%
                    </Badge>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    Límite {fmtMXN(t.limite)} · Saldo {fmtMXN(t.total)}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-900">
                  {(
                    [
                      { id: 'usar', label: 'Usar', cls: 'bg-[#635bff] text-white' },
                      { id: 'guardar', label: 'Guardar $0', cls: 'bg-sky-600 text-white' },
                      { id: 'cancelar', label: 'Cancelar', cls: 'bg-rose-600 text-white' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateEntry(t.nombre, t.limite, { action: opt.id })}
                      className={`rounded-lg px-2 py-1 text-[10.5px] font-bold transition cursor-pointer ${
                        st.action === opt.id ? opt.cls : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => updateEntry(t.nombre, t.limite, { anualidad: !st.anualidad })}
                  title="Marcar si esta tarjeta cobra anualidad"
                  className={`rounded-lg px-2 py-1 text-[10.5px] font-bold border transition cursor-pointer ${
                    st.anualidad
                      ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-400 hover:text-slate-700'
                  }`}
                >
                  Anualidad
                </button>
                <button
                  type="button"
                  onClick={() => updateEntry(t.nombre, t.limite, { masAntigua: !st.masAntigua })}
                  title="Marcar si es tu tarjeta más antigua en Buró"
                  className={`inline-flex items-center gap-0.5 rounded-lg px-2 py-1 text-[10.5px] font-bold border transition cursor-pointer ${
                    st.masAntigua
                      ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-400 hover:text-slate-700'
                  }`}
                >
                  <Award className="h-3 w-3" />
                  Antigua
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </SectionCard>
  );
}
