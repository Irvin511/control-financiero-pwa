import { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import type { DashboardData } from '../types/finance';
import { fmtMXN } from '../utils/format';
import { Badge, SectionCard } from './ui/Primitives';
import { BankLogo } from './ui/BankLogo';

const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

interface DayEvent {
  tarjeta: string;
  tipo: 'corte' | 'limite';
  monto: number;
}

export function CutCalendarCard({ data }: { data: DashboardData }) {
  const [now] = useState<Date>(() => new Date());
  const [year, setYear] = useState<number>(() => now.getFullYear());
  const [month, setMonth] = useState<number>(() => now.getMonth()); // 0-indexed
  const [selectedDay, setSelectedDay] = useState<number>(() => now.getDate());

  const daysInMonth = useMemo(() => new Date(year, month + 1, 0).getDate(), [year, month]);
  const firstWeekday = useMemo(() => new Date(year, month, 1).getDay(), [year, month]); // 0=Dom

  const eventsByDay = useMemo(() => {
    const map: Record<number, DayEvent[]> = {};
    const add = (day: number, ev: DayEvent) => {
      const clamped = Math.min(Math.max(1, day), daysInMonth);
      if (!map[clamped]) map[clamped] = [];
      // Evitar duplicados misma tarjeta + mismo tipo
      if (!map[clamped].some((x) => x.tarjeta === ev.tarjeta && x.tipo === ev.tipo)) {
        map[clamped].push(ev);
      }
    };

    const recMap = new Map<string, { limiteDay: number; monto: number }>();
    (data.recordatorios || []).forEach((r) => {
      if (r.fechaLimiteISO && r.fechaLimiteISO.length >= 10) {
        const d = Number(r.fechaLimiteISO.slice(8, 10));
        if (Number.isFinite(d) && d >= 1 && d <= 31) {
          recMap.set(r.tarjeta, { limiteDay: d, monto: Number(r.montoCorte) || 0 });
        }
      }
    });

    (data.tarjetas || []).forEach((t) => {
      const corte = Number(t.corte);
      if (Number.isFinite(corte) && corte >= 1 && corte <= 31) {
        add(corte, { tarjeta: t.nombre, tipo: 'corte', monto: Number(t.total) || 0 });
      }
      const rec = recMap.get(t.nombre);
      if (rec) {
        add(rec.limiteDay, { tarjeta: t.nombre, tipo: 'limite', monto: rec.monto || Number(t.pagoCorte) || 0 });
      } else if (Number.isFinite(corte) && corte >= 1) {
        const approxLim = ((corte + 19) % 30) + 1;
        add(approxLim, { tarjeta: t.nombre, tipo: 'limite', monto: Number(t.pagoCorte) || 0 });
      }
    });

    return map;
  }, [data.tarjetas, data.recordatorios, daysInMonth]);

  const activeDay = Math.min(selectedDay, daysInMonth);
  const selectedEvents = eventsByDay[activeDay] || [];
  const selectedLimites = selectedEvents.filter((e) => e.tipo === 'limite');
  const selectedCortes = selectedEvents.filter((e) => e.tipo === 'corte');

  const changeMonth = (delta: number) => {
    const d = new Date(year, month + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
    setSelectedDay(1);
  };

  const isCurrentMonth = year === now.getFullYear() && month === now.getMonth();

  return (
    <SectionCard
      title="Calendario Visual de Cortes y Fechas Límite"
      subtitle="Toca cualquier día para ver qué tarjetas cortan o vencen"
      right={
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => changeMonth(-1)}
            aria-label="Mes anterior"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="text-xs font-extrabold text-[#0a2540] dark:text-white min-w-[105px] text-center">
            {MONTH_NAMES[month]} {year}
          </span>
          <button
            type="button"
            onClick={() => changeMonth(1)}
            aria-label="Mes siguiente"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      }
    >
      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 mb-3">
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <span className="h-2.5 w-2.5 rounded-full bg-[#635bff]" /> Día de corte
        </span>
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Fecha límite de pago
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
        {/* Cuadrícula mensual */}
        <div className="lg:col-span-2">
          <div className="grid grid-cols-7 gap-1 text-center text-[10.5px] font-extrabold text-slate-400 mb-1.5">
            <div>Dom</div>
            <div>Lun</div>
            <div>Mar</div>
            <div>Mié</div>
            <div>Jue</div>
            <div>Vie</div>
            <div>Sáb</div>
          </div>
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: firstWeekday }).map((_, idx) => (
              <div key={`pad-${idx}`} className="h-11 sm:h-12" />
            ))}
            {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => {
              const evs = eventsByDay[d] || [];
              const hasCorte = evs.some((e) => e.tipo === 'corte');
              const hasLimite = evs.some((e) => e.tipo === 'limite');
              const isSelected = d === activeDay;
              const isToday = isCurrentMonth && d === now.getDate();

              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setSelectedDay(d)}
                  className={`h-11 sm:h-12 rounded-xl border p-1.5 flex flex-col justify-between items-start transition cursor-pointer ${
                    isSelected
                      ? 'border-[#635bff] bg-indigo-50/70 dark:bg-indigo-950/50 ring-2 ring-[#635bff]/30'
                      : isToday
                      ? 'border-cyan-400/80 bg-cyan-50/40 dark:bg-cyan-950/25'
                      : 'border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-950/40 hover:bg-slate-50 dark:hover:bg-slate-900'
                  }`}
                >
                  <span className={`text-[11px] font-extrabold tabular-nums ${isToday ? 'text-cyan-700 dark:text-cyan-300' : 'text-[#0a2540] dark:text-slate-100'}`}>
                    {d}
                  </span>
                  <div className="flex items-center gap-1">
                    {hasCorte && <span className="h-2 w-2 rounded-full bg-[#635bff]" />}
                    {hasLimite && <span className="h-2 w-2 rounded-full bg-rose-500" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Panel detalle del día seleccionado */}
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-slate-800 pb-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0a2540] dark:text-white">
              <CalendarDays className="h-3.5 w-3.5 text-[#635bff]" />
              {activeDay} de {MONTH_NAMES[month]}
            </span>
            <Badge variant={selectedLimites.length > 0 ? 'bad' : selectedCortes.length > 0 ? 'info' : 'slate'}>
              {selectedEvents.length} evento(s)
            </Badge>
          </div>

          {selectedLimites.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                Fecha límite de pago
              </div>
              {selectedLimites.map((ev) => (
                <div
                  key={`lim-${ev.tarjeta}`}
                  className="rounded-xl border border-rose-200/70 dark:border-rose-900/50 bg-white dark:bg-slate-900 px-2.5 py-2 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <BankLogo tarjeta={ev.tarjeta} size="sm" />
                    <span className="text-xs font-bold text-[#0a2540] dark:text-white truncate">{ev.tarjeta}</span>
                  </div>
                  <span className="text-xs font-extrabold tabular-nums text-rose-600 dark:text-rose-400 shrink-0">
                    {fmtMXN(ev.monto)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {selectedCortes.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#635bff] dark:text-indigo-300">
                Día de corte
              </div>
              {selectedCortes.map((ev) => (
                <div
                  key={`cor-${ev.tarjeta}`}
                  className="rounded-xl border border-indigo-200/70 dark:border-indigo-900/50 bg-white dark:bg-slate-900 px-2.5 py-2 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <BankLogo tarjeta={ev.tarjeta} size="sm" />
                    <span className="text-xs font-bold text-[#0a2540] dark:text-white truncate">{ev.tarjeta}</span>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-500 shrink-0">Cierra ciclo</span>
                </div>
              ))}
            </div>
          )}

          {selectedEvents.length === 0 && (
            <div className="py-4 text-xs text-slate-500 text-center">
              Sin cortes ni vencimientos este día.
            </div>
          )}
        </div>
      </div>
    </SectionCard>
  );
}
