import { useMemo, useState } from 'react';
import { CheckCircle2, Flame, Loader2, Plus } from 'lucide-react';
import type { DashboardData, TicketPayload } from '../types/finance';
import { fmtMXN, hoyLocalISO, periodoActualYYYYMM } from '../utils/format';
import { Badge, ProgressBar, SectionCard } from './ui/Primitives';
import { BankLogo } from './ui/BankLogo';

interface FinsusStreakCardProps {
  data: DashboardData;
  onQuickFinsus: (payload: TicketPayload) => Promise<{ ok: boolean; message: string }>;
}

const DAILY_GOAL = 100;

export function FinsusStreakCard({ data, onQuickFinsus }: FinsusStreakCardProps) {
  const [now] = useState<Date>(() => new Date());
  const [savingAmt, setSavingAmt] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const streak = useMemo(() => {
    const periodo = periodoActualYYYYMM();
    const year = now.getFullYear();
    const month = now.getMonth();
    const todayDay = now.getDate();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const metaMes = daysInMonth * DAILY_GOAL;

    const finsusMovs = (data.movimientosContado || []).filter((m) => {
      const sameMonth = (m.fecha || '').slice(0, 7) === periodo || m.periodo === periodo;
      if (!sameMonth || Number(m.monto) <= 0) return false;
      const cat = (m.categoria || '').toLowerCase();
      const con = (m.concepto || '').toLowerCase();
      return cat.includes('finsus') || con.includes('finsus');
    });

    const totalMes = Math.round(finsusMovs.reduce((s, m) => s + Number(m.monto), 0) * 100) / 100;
    const diasCubiertos = Math.min(daysInMonth, Math.floor(totalMes / DAILY_GOAL));
    const pctMes = Math.min(100, (totalMes / metaMes) * 100);
    const metaAlDiaHoy = todayDay * DAILY_GOAL;
    const alCorriente = totalMes >= metaAlDiaHoy;

    const depositedDays = new Set<number>();
    finsusMovs.forEach((m) => {
      const d = Number((m.fecha || '').slice(8, 10));
      if (Number.isFinite(d) && d >= 1 && d <= daysInMonth) depositedDays.add(d);
    });

    return {
      periodo,
      todayDay,
      daysInMonth,
      metaMes,
      totalMes,
      diasCubiertos,
      pctMes,
      metaAlDiaHoy,
      alCorriente,
      depositedDays,
      finsusTotal: Number(data.kpis?.finsusTotal) || totalMes,
    };
  }, [now, data.movimientosContado, data.kpis?.finsusTotal]);

  const registerAmount = async (monto: number) => {
    setSavingAmt(monto);
    setNotice(null);
    try {
      const res = await onQuickFinsus({
        ambito: 'Personal',
        fecha: hoyLocalISO(),
        tarjeta: 'Efectivo / Débito',
        concepto: `Ahorro Finsus (${fmtMXN(monto)})`,
        categoria: 'Inversión Finsus (SOFIPO)',
        cajita: 'Futuro y Protección',
        monto,
        tipoPago: 'Transferencia',
        plazo: 1,
        notas: 'Racha diaria Finsus $100/día desde Dashboard',
      });
      setNotice(res.message);
    } finally {
      setSavingAmt(null);
    }
  };

  return (
    <SectionCard
      title="Racha Diaria Finsus · Meta $100/día"
      subtitle={`Avance de ${streak.periodo} directo desde el Dashboard (1 toque actualiza tu Sheet)`}
      right={
        <div className="flex items-center gap-1.5">
          <BankLogo tarjeta="Finsus" size="sm" />
          <Badge variant={streak.alCorriente ? 'ok' : 'info'} className="tabular-nums">
            <Flame className="h-3 w-3" />
            {streak.diasCubiertos}/{streak.daysInMonth}d
          </Badge>
        </div>
      }
    >
      <div className="space-y-3">
        {/* Resumen + botón 1 toque */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/50 dark:bg-indigo-950/25 p-3.5">
          <div className="min-w-0">
            <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#635bff] dark:text-indigo-300">
              Acumulado en {streak.periodo}
            </div>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-xl font-black tabular-nums text-[#0a2540] dark:text-white">
                {fmtMXN(streak.totalMes)}
              </span>
              <span className="text-xs text-slate-500 tabular-nums">
                de {fmtMXN(streak.metaMes)} ({streak.pctMes.toFixed(0)}%)
              </span>
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
              {streak.alCorriente
                ? '¡Vas al corriente con tu meta diaria!'
                : `Para ir al día hoy (${streak.todayDay}) te faltan ${fmtMXN(Math.max(0, streak.metaAlDiaHoy - streak.totalMes))}.`}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={savingAmt !== null}
              onClick={() => void registerAmount(100)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#635bff] hover:bg-[#534bf0] disabled:opacity-60 px-3.5 py-2 text-xs font-extrabold text-white shadow-xs transition cursor-pointer"
            >
              {savingAmt === 100 ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              Deposité $100
            </button>
            {[200, 500].map((amt) => (
              <button
                key={amt}
                type="button"
                disabled={savingAmt !== null}
                onClick={() => void registerAmount(amt)}
                className="inline-flex items-center gap-1 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 disabled:opacity-60 px-2.5 py-2 text-xs font-bold text-[#635bff] dark:text-indigo-300 transition cursor-pointer"
              >
                {savingAmt === amt ? <Loader2 className="h-3 w-3 animate-spin" /> : `+$${amt}`}
              </button>
            ))}
          </div>
        </div>

        <ProgressBar
          pct={streak.pctMes}
          heightClass="h-2.5"
          colorClass="bg-gradient-to-r from-[#635bff] to-[#00d4ff]"
        />

        {/* Cuadritos de racha del mes */}
        <div className="grid grid-cols-11 sm:grid-cols-16 gap-1">
          {Array.from({ length: streak.daysInMonth }, (_, i) => i + 1).map((d) => {
            const covered = d <= streak.diasCubiertos || streak.depositedDays.has(d);
            const isToday = d === streak.todayDay;
            return (
              <div
                key={d}
                title={`Día ${d}${covered ? ' · Cubierto' : ''}`}
                className={`h-6 rounded-md flex items-center justify-center text-[10px] font-extrabold tabular-nums border ${
                  covered
                    ? 'bg-emerald-500 text-white border-emerald-500'
                    : isToday
                    ? 'bg-indigo-50 dark:bg-indigo-950/50 text-[#635bff] dark:text-indigo-300 border-[#635bff]'
                    : 'bg-slate-100/80 dark:bg-slate-900 text-slate-400 border-slate-200/70 dark:border-slate-800'
                }`}
              >
                {d}
              </div>
            );
          })}
        </div>

        {notice && (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 px-3 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>{notice}</span>
          </div>
        )}
      </div>
    </SectionCard>
  );
}
