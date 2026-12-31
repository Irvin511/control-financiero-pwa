import { useMemo, useState } from 'react';
import { Coins, Sparkles, TrendingUp } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { DashboardData } from '../types/finance';
import { fmtMXN } from '../utils/format';
import { Badge, SectionCard } from './ui/Primitives';

const MONTHS_2027 = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const FINSUS_ANNUAL_RATE = 0.105; // 10.5% anual estimado
const PPR_MONTHLY = 3028.65;

export function Savings2027Card({ data }: { data: DashboardData }) {
  const [dailyAmount, setDailyAmount] = useState<number>(100);
  const [withYield, setWithYield] = useState<boolean>(true);
  const [includePpr, setIncludePpr] = useState<boolean>(true);

  const projection = useMemo(() => {
    const startFinsus = Number(data.kpis?.finsusTotal) || 0;
    const startPpr = Number(data.kpis?.pprPagado) || 0;
    const monthlyRate = withYield ? FINSUS_ANNUAL_RATE / 12 : 0;

    let nuevoAhorro = 0;
    let totalFinsus = startFinsus;
    let totalPpr = startPpr;

    const series = MONTHS_2027.map((mes, idx) => {
      const daysInMonth = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][idx];
      const deposit = dailyAmount * daysInMonth;
      nuevoAhorro = (nuevoAhorro + deposit) * (1 + monthlyRate);
      totalFinsus = (totalFinsus + deposit) * (1 + monthlyRate);
      if (includePpr) totalPpr += PPR_MONTHLY;
      return {
        mes: `${mes} 27`,
        ahorroNuevo: Math.round(nuevoAhorro),
        patrimonioTotal: Math.round(totalFinsus + (includePpr ? totalPpr : 0)),
      };
    });

    const aportadoSinRend = dailyAmount * 365;
    const cierreAhorroNuevo = series[11].ahorroNuevo;
    const rendGanado = Math.max(0, cierreAhorroNuevo - aportadoSinRend);
    const cierrePatrimonio = series[11].patrimonioTotal;

    return {
      series,
      aportadoSinRend,
      cierreAhorroNuevo,
      rendGanado,
      cierrePatrimonio,
      quincenal: dailyAmount * 15,
      mensual: dailyAmount * 30,
    };
  }, [dailyAmount, data.kpis?.finsusTotal, data.kpis?.pprPagado, includePpr, withYield]);

  return (
    <SectionCard
      title="Proyección de Ahorro 2027 — Reto Diario"
      subtitle="Simula tu meta diaria en Finsus (por defecto $100/día) y ve cuánto acumulas al cierre de 2027"
      right={
        <Badge variant="teal" className="tabular-nums">
          <Coins className="h-3 w-3" />
          ${dailyAmount}/día
        </Badge>
      }
    >
      {/* Selector de ahorro diario */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {[50, 100, 150, 200].map((val) => (
            <button
              key={val}
              type="button"
              onClick={() => setDailyAmount(val)}
              className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                dailyAmount === val
                  ? 'bg-gradient-to-r from-[#635bff] to-[#3b82f6] text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              ${val}/día
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
          <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold">
            <input
              type="checkbox"
              checked={withYield}
              onChange={(e) => setWithYield(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#635bff]"
            />
            Rendimiento Finsus (~10.5%)
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold">
            <input
              type="checkbox"
              checked={includePpr}
              onChange={(e) => setIncludePpr(e.target.checked)}
              className="h-3.5 w-3.5 accent-emerald-600"
            />
            Sumar PPR ($3,029/mes)
          </label>
        </div>
      </div>

      {/* KPIs de la proyección */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-4">
        <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/55 dark:bg-indigo-950/25 p-3">
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#635bff] dark:text-indigo-300">
            Ahorro Nuevo en 2027
          </div>
          <div className="mt-1 text-lg font-extrabold tabular-nums text-[#0a2540] dark:text-white">
            {fmtMXN(projection.cierreAhorroNuevo)}
          </div>
          <div className="text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
            Base {fmtMXN(projection.aportadoSinRend)} + {fmtMXN(projection.rendGanado)} rend.
          </div>
        </div>

        <div className="rounded-2xl border border-sky-200/80 dark:border-sky-900/60 bg-sky-50/55 dark:bg-sky-950/25 p-3">
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
            Equivalente por Quincena
          </div>
          <div className="mt-1 text-lg font-extrabold tabular-nums text-[#0a2540] dark:text-white">
            {fmtMXN(projection.quincenal)}
          </div>
          <div className="text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
            {fmtMXN(projection.mensual)}/mes · {fmtMXN(dailyAmount * 7)}/sem
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/55 dark:bg-emerald-950/25 p-3">
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
            Patrimonio Est. Dic 2027
          </div>
          <div className="mt-1 text-lg font-extrabold tabular-nums text-[#0a2540] dark:text-white">
            {fmtMXN(projection.cierrePatrimonio)}
          </div>
          <div className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-300 font-semibold">
            <TrendingUp className="h-3 w-3" />
            {includePpr ? 'Finsus + PPR acumulado' : 'Solo Finsus líquido'}
          </div>
        </div>
      </div>

      {/* Gráfica de área 2027 */}
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={projection.series} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="sav27Grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#635bff" stopOpacity={0.35} />
                <stop offset="95%" stopColor="#00d4ff" stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id="pat27Grad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10b981" stopOpacity={0.28} />
                <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" vertical={false} />
            <XAxis dataKey="mes" tick={{ fontSize: 10.5, fill: '#64748b' }} axisLine={false} tickLine={false} />
            <YAxis
              tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`}
              tick={{ fontSize: 11, fill: '#64748b' }}
              axisLine={false}
              tickLine={false}
              width={44}
            />
            <Tooltip
              formatter={(val, name) => [
                fmtMXN(Number(val)),
                name === 'ahorroNuevo' ? 'Ahorro nuevo 2027' : 'Patrimonio total',
              ]}
              contentStyle={{ borderRadius: 12, border: '1px solid rgba(148,163,184,0.3)', fontSize: 12 }}
            />
            <Area
              type="monotone"
              dataKey="patrimonioTotal"
              stroke="#10b981"
              strokeWidth={2.2}
              fill="url(#pat27Grad)"
            />
            <Area
              type="monotone"
              dataKey="ahorroNuevo"
              stroke="#635bff"
              strokeWidth={2.5}
              fill="url(#sav27Grad)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
        <Sparkles className="h-3.5 w-3.5 text-[#635bff] shrink-0" />
        <span>
          Consejo: aparta <strong>{fmtMXN(projection.quincenal)}</strong> el mismo día de cada quincena (15 y 30) para cumplir tus <strong>${dailyAmount}/día</strong> en piloto automático.
        </span>
      </div>
    </SectionCard>
  );
}
