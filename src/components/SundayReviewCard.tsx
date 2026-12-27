import { useMemo, useState } from 'react';
import { CalendarCheck, CheckCircle2, ChevronDown, ChevronUp, ShieldCheck } from 'lucide-react';
import type { DashboardData, RecordatorioPago } from '../types/finance';
import { fmtMXN } from '../utils/format';
import { Badge, SectionCard } from './ui/Primitives';

function getMondayOfWeek(d: Date): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = copy.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

const WEEKLY_CAP_DEFAULT = 1200;

interface SundayReviewCardProps {
  data: DashboardData;
  recordatorios: RecordatorioPago[];
  onGoToReminders: () => void;
}

export function SundayReviewCard({ data, recordatorios, onGoToReminders }: SundayReviewCardProps) {
  const [today] = useState<Date>(() => new Date());
  const isSunday = today.getDay() === 0;
  const [expanded, setExpanded] = useState<boolean>(isSunday);

  const summary = useMemo(() => {
    let cap = WEEKLY_CAP_DEFAULT;
    try {
      const saved = parseFloat(localStorage.getItem('cf_irvin_weekly_cap') || '');
      if (saved > 0) cap = saved;
    } catch {
      // Ignorar
    }

    const mon = getMondayOfWeek(today);
    const monISO = `${mon.getFullYear()}-${String(mon.getMonth() + 1).padStart(2, '0')}-${String(mon.getDate()).padStart(2, '0')}`;
    const gastoSemana = (data.movimientosContado || [])
      .filter((m) => (m.fecha || '') >= monISO && m.ambito !== 'Negocio - SnackPaws')
      .reduce((s, m) => s + (Number(m.monto) || 0), 0);

    const pagosProximos = recordatorios.filter((r) => r.montoCorte > 0 && r.diasRestantes <= 10);
    const montoProximos = pagosProximos.reduce((s, r) => s + r.montoCorte, 0);

    const finsus = Number(data.kpis?.finsusTotal) || 0;
    const pctEmergencia = Math.min(100, (finsus / 30000) * 100);

    return { cap, gastoSemana, pagosProximos, montoProximos, finsus, pctEmergencia };
  }, [data.kpis?.finsusTotal, data.movimientosContado, recordatorios, today]);

  const withinCap = summary.gastoSemana <= summary.cap;

  return (
    <SectionCard
      title="Revisión Dominical (5 minutos)"
      subtitle={
        isSunday
          ? 'Hoy es domingo: revisa tu semana, los pagos que vienen y tu avance en Finsus'
          : 'Resumen rápido de tu semana financiera (se abre automáticamente cada domingo)'
      }
      right={
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 px-2.5 py-1 text-xs font-bold text-[#635bff] dark:text-indigo-300 cursor-pointer"
        >
          <CalendarCheck className="h-3.5 w-3.5" />
          {expanded ? 'Ocultar' : 'Ver resumen'}
          {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      }
    >
      {expanded && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3">
            <div className="flex items-center justify-between gap-1 text-[11px] font-bold text-slate-500">
              <span>Gasto de la semana</span>
              <Badge variant={withinCap ? 'ok' : 'warn'}>{withinCap ? 'Dentro' : 'Arriba'}</Badge>
            </div>
            <div className="mt-1 text-base font-extrabold tabular-nums text-[#0a2540] dark:text-white">
              {fmtMXN(summary.gastoSemana)}
            </div>
            <div className="text-[11px] text-slate-500">Tope semanal: {fmtMXN(summary.cap)}</div>
          </div>

          <button
            type="button"
            onClick={onGoToReminders}
            className="text-left rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 hover:border-[#635bff] p-3 transition cursor-pointer"
          >
            <div className="flex items-center justify-between gap-1 text-[11px] font-bold text-slate-500">
              <span>Pagos próx. 10 días</span>
              <Badge variant={summary.pagosProximos.length > 0 ? 'bad' : 'ok'}>
                {summary.pagosProximos.length}
              </Badge>
            </div>
            <div className="mt-1 text-base font-extrabold tabular-nums text-[#0a2540] dark:text-white">
              {fmtMXN(summary.montoProximos)}
            </div>
            <div className="text-[11px] text-[#635bff] dark:text-indigo-300 font-semibold">
              Tocar para ver Sobres →
            </div>
          </button>

          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3">
            <div className="flex items-center justify-between gap-1 text-[11px] font-bold text-slate-500">
              <span>Fondo Emergencia</span>
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            </div>
            <div className="mt-1 text-base font-extrabold tabular-nums text-[#0a2540] dark:text-white">
              {fmtMXN(summary.finsus)}{' '}
              <span className="text-xs font-bold text-emerald-600">({summary.pctEmergencia.toFixed(0)}%)</span>
            </div>
            <div className="inline-flex items-center gap-1 text-[11px] text-slate-500">
              <CheckCircle2 className="h-3 w-3 text-emerald-600" />
              Meta líquida: $30,000
            </div>
          </div>
        </div>
      )}
    </SectionCard>
  );
}
