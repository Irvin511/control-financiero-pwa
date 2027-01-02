import { useMemo, useState } from 'react';
import { CalendarCheck2, ShieldCheck, Wallet } from 'lucide-react';
import type { DashboardData, RecordatorioPago } from '../types/finance';
import { fmtMXN } from '../utils/format';
import { Badge, SectionCard } from './ui/Primitives';

interface SafeToSpendTodayCardProps {
  data: DashboardData;
  recordatorios: RecordatorioPago[];
}

export function SafeToSpendTodayCard({ data, recordatorios }: SafeToSpendTodayCardProps) {
  const [now] = useState<Date>(() => new Date());
  const [reserveFinsus, setReserveFinsus] = useState<boolean>(true);

  const calc = useMemo(() => {
    const year = now.getFullYear();
    const month = now.getMonth();
    const day = now.getDate();
    const lastDayOfMonth = new Date(year, month + 1, 0).getDate();

    let nextPaydayDay = 15;
    let nextPaydayLabel = `15 de ${now.toLocaleDateString('es-MX', { month: 'short' })}`;
    if (day >= 15) {
      nextPaydayDay = lastDayOfMonth;
      nextPaydayLabel = `${lastDayOfMonth} de ${now.toLocaleDateString('es-MX', { month: 'short' })}`;
    }
    const daysToPayday = Math.max(1, nextPaydayDay - day);

    const dispBanco = Number(data.kpis?.disponibleBanco) || 0;
    const pagosAntesQuincena = (recordatorios || [])
      .filter((r) => Number(r.montoCorte) > 0 && Number(r.diasRestantes) <= daysToPayday)
      .reduce((s, r) => s + Number(r.montoCorte), 0);

    const metaFinsus = reserveFinsus ? daysToPayday * 100 : 0;
    const libreTotal = Math.round((dispBanco - pagosAntesQuincena - metaFinsus) * 100) / 100;
    const libreDiario = Math.round((libreTotal / daysToPayday) * 100) / 100;

    return {
      daysToPayday,
      nextPaydayLabel,
      dispBanco,
      pagosAntesQuincena: Math.round(pagosAntesQuincena * 100) / 100,
      metaFinsus,
      libreTotal,
      libreDiario,
    };
  }, [now, data.kpis?.disponibleBanco, recordatorios, reserveFinsus]);

  const statusVariant = calc.libreDiario >= 300 ? 'ok' : calc.libreDiario > 0 ? 'warn' : 'bad';
  const amountColor =
    calc.libreDiario >= 300
      ? 'text-emerald-600 dark:text-emerald-400'
      : calc.libreDiario > 0
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-rose-600 dark:text-rose-400';

  return (
    <SectionCard
      title="Libre Real por Día (hasta tu próxima quincena)"
      subtitle={`Faltan ${calc.daysToPayday} ${calc.daysToPayday === 1 ? 'día' : 'días'} para tu pago del ${calc.nextPaydayLabel}`}
      right={
        <Badge variant={statusVariant} className="tabular-nums">
          <Wallet className="h-3 w-3" />
          {calc.libreTotal >= 0 ? `${fmtMXN(calc.libreTotal)} libres` : 'Ajustar gasto'}
        </Badge>
      }
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5">
          <div>
            <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500">
              Puedes gastar hoy sin descuadrar tu quincena
            </div>
            <div className={`text-2xl sm:text-3xl font-black tabular-nums mt-0.5 ${amountColor}`}>
              {calc.libreDiario > 0 ? `${fmtMXN(calc.libreDiario)} / día` : '$0.00 / día'}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {calc.libreTotal >= 0
                ? `Ya descontando tus pagos TDC próximos${reserveFinsus ? ' y tus $100 diarios de Finsus' : ''}.`
                : `Te faltan ${fmtMXN(Math.abs(calc.libreTotal))} para cubrir tus compromisos antes del ${calc.nextPaydayLabel}.`}
            </p>
          </div>

          <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={reserveFinsus}
              onChange={(e) => setReserveFinsus(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#635bff]"
            />
            Apartar $100/día Finsus
          </label>
        </div>

        <div className="grid grid-cols-3 gap-2 text-xs">
          <div className="rounded-xl border border-slate-200/70 dark:border-slate-800 bg-white/80 dark:bg-slate-950/40 p-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-500">En banco hoy</div>
            <div className="font-extrabold tabular-nums text-[#0a2540] dark:text-white mt-0.5">
              {fmtMXN(calc.dispBanco)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200/70 dark:border-slate-800 bg-white/80 dark:bg-slate-950/40 p-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1">
              <CalendarCheck2 className="h-3 w-3 text-rose-500" />
              Pagos TDC ≤{calc.daysToPayday}d
            </div>
            <div className="font-extrabold tabular-nums text-rose-600 dark:text-rose-400 mt-0.5">
              −{fmtMXN(calc.pagosAntesQuincena)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200/70 dark:border-slate-800 bg-white/80 dark:bg-slate-950/40 p-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1">
              <ShieldCheck className="h-3 w-3 text-[#635bff]" />
              Meta Finsus
            </div>
            <div className="font-extrabold tabular-nums text-[#635bff] dark:text-indigo-300 mt-0.5">
              −{fmtMXN(calc.metaFinsus)}
            </div>
          </div>
        </div>
      </div>
    </SectionCard>
  );
}
