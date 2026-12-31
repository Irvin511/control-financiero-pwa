import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CreditCard,
  RotateCcw,
  TrendingDown,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DashboardData, PrefillPago, RecordatorioPago } from '../types/finance';
import {
  addDaysISO,
  dateToISO,
  fmtDiaCorto,
  fmtFechaLargaEs,
  fmtMXN,
  hoyLocalISO,
  NOMINA_PROMEDIO_MENSUAL,
  parseISO,
} from '../utils/format';
import { Badge, KpiCard, SectionCard } from './ui/Primitives';
import { BankLogo } from './ui/BankLogo';

interface CashFlow35ViewProps {
  data: DashboardData;
  recordatorios: RecordatorioPago[];
  onQuickPay: (prefill: PrefillPago) => void;
}

interface CashFlowEvent {
  id: string;
  dateISO: string;
  label: string;
  type: 'in' | 'tdc' | 'weekly' | 'msi_est';
  amount: number;
  tarjeta?: string;
  periodo?: string;
  validado?: boolean;
}

const WEEKLY_CAP_KEY = 'cf_irvin_weekly_cap';

function readWeeklyCap(): number {
  try {
    const saved = Number(localStorage.getItem(WEEKLY_CAP_KEY));
    return saved >= 500 && saved <= 5000 ? saved : 1200;
  } catch {
    return 1200;
  }
}

export function CashFlow35View({ data, recordatorios, onQuickPay }: CashFlow35ViewProps) {
  const realBank = Math.round((Number(data.kpis?.disponibleBanco) || 0) * 100) / 100;
  const [horizonDays, setHorizonDays] = useState<30 | 60 | 90>(30);
  const [customStart, setCustomStart] = useState<string>('');
  const [disabledIds, setDisabledIds] = useState<Record<string, boolean>>({});
  const [includeWeeklyBudget, setIncludeWeeklyBudget] = useState<boolean>(true);
  const [includeFutureMsi, setIncludeFutureMsi] = useState<boolean>(true);

  const startBalance = useMemo(() => {
    if (customStart.trim() === '') return realBank;
    const n = parseFloat(customStart);
    return Number.isNaN(n) ? realBank : n;
  }, [customStart, realBank]);

  const baseEvents = useMemo<CashFlowEvent[]>(() => {
    const hoyISO = hoyLocalISO();
    const endISO = addDaysISO(hoyISO, horizonDays);
    const hoyDt = parseISO(hoyISO);
    const endDt = parseISO(endISO);
    const quincenaAmt = Math.round((NOMINA_PROMEDIO_MENSUAL / 2) * 100) / 100;
    const weeklyCap = readWeeklyCap();
    const list: CashFlowEvent[] = [];

    // 1. Quincenas dentro del horizonte elegido (días 15 y 30 / último día de febrero)
    const cursor = new Date(hoyDt.getFullYear(), hoyDt.getMonth(), 1);
    for (let mOffset = 0; mOffset < 5; mOffset++) {
      const y = cursor.getFullYear();
      const m = cursor.getMonth() + mOffset;
      const lastDayOfMonth = new Date(y, m + 1, 0).getDate();
      const payDays = [15, Math.min(30, lastDayOfMonth)];
      payDays.forEach((day, idx) => {
        const dt = new Date(y, m, day);
        if (dt.getTime() >= hoyDt.getTime() && dt.getTime() <= endDt.getTime()) {
          const iso = dateToISO(dt);
          list.push({
            id: `qna-${iso}`,
            dateISO: iso,
            label: `Quincena ${idx === 0 ? '1' : '2'} — Nómina Neta`,
            type: 'in',
            amount: quincenaAmt,
          });
        }
      });
    }

    // 2. Pagos reales de tarjetas con vencimiento dentro del horizonte (o vencidos hoy)
    let latestRealTdcISO = hoyISO;
    recordatorios.forEach((rec) => {
      if (!(rec.montoCorte > 0)) return;
      const effDate = rec.fechaLimiteISO && rec.fechaLimiteISO >= hoyISO ? rec.fechaLimiteISO : hoyISO;
      if (effDate > latestRealTdcISO) latestRealTdcISO = effDate;
      if (effDate <= endISO) {
        list.push({
          id: `tdc-${rec.tarjeta}-${effDate}`,
          dateISO: effDate,
          label: `${rec.tarjeta} — Límite de pago`,
          type: 'tdc',
          amount: rec.montoCorte,
          tarjeta: rec.tarjeta,
          periodo: rec.periodoCorte,
          validado: rec.validadoEstadoCuenta,
        });
      }
    });

    // 3. Estimación de cuotas MSI de ciclos futuros (visible en 60d y 90d)
    if (horizonDays >= 60 && Array.isArray(data.msiMensual)) {
      const minEstISO = addDaysISO(hoyISO, 28);
      data.msiMensual.slice(0, 5).forEach((m) => {
        if (!/^\d{4}-\d{2}$/.test(m.periodo) || !(Number(m.monto) > 0)) return;
        const [yy, mm] = m.periodo.split('-').map(Number);
        // Fecha estimada de cobro del bloque principal: día 4 del mes siguiente al corte
        const dueDt = new Date(yy, mm, 4);
        const dueISO = dateToISO(dueDt);
        if (dueISO >= minEstISO && dueISO <= endISO && dueISO > latestRealTdcISO) {
          list.push({
            id: `msi-est-${m.periodo}`,
            dateISO: dueISO,
            label: `Cuotas MSI estimadas ciclo ${m.mes}`,
            type: 'msi_est',
            amount: Math.round(Number(m.monto) * 100) / 100,
          });
        }
      });
    }

    // 4. Presupuesto semanal estimado (cada 7 días)
    const maxWeeks = Math.ceil(horizonDays / 7);
    for (let w = 1; w <= maxWeeks; w++) {
      const iso = addDaysISO(hoyISO, w * 7);
      if (iso <= endISO) {
        list.push({
          id: `wk-${w}`,
          dateISO: iso,
          label: `Presupuesto gasto semanal (Sem ${w})`,
          type: 'weekly',
          amount: weeklyCap,
        });
      }
    }

    return list.sort((a, b) => {
      if (a.dateISO !== b.dateISO) return a.dateISO.localeCompare(b.dateISO);
      const rank = { in: 0, tdc: 1, msi_est: 2, weekly: 3 };
      return rank[a.type] - rank[b.type];
    });
  }, [data.msiMensual, horizonDays, recordatorios]);

  const simulation = useMemo(() => {
    const hoyISO = hoyLocalISO();
    let running = startBalance;
    let totalTdc = 0;
    let tdcCount = 0;
    let totalIn = 0;
    let minPoint = { dateISO: hoyISO, label: 'Hoy', balance: startBalance };

    const chartPoints: Array<{ fecha: string; dateISO: string; saldo: number; evento: string }> = [
      { fecha: 'Hoy', dateISO: hoyISO, saldo: Math.round(startBalance), evento: 'Saldo inicial en banco' },
    ];

    const rows = baseEvents
      .filter((ev) => (includeWeeklyBudget || ev.type !== 'weekly') && (includeFutureMsi || ev.type !== 'msi_est'))
      .map((ev) => {
        const active = !disabledIds[ev.id];
        if (active) {
          running = Math.round((running + (ev.type === 'in' ? ev.amount : -ev.amount)) * 100) / 100;
          if (ev.type === 'tdc' || ev.type === 'msi_est') {
            totalTdc += ev.amount;
            tdcCount++;
          } else if (ev.type === 'in') {
            totalIn += ev.amount;
          }
          if (running < minPoint.balance) {
            minPoint = { dateISO: ev.dateISO, label: ev.label, balance: running };
          }
          chartPoints.push({
            fecha: fmtDiaCorto(ev.dateISO),
            dateISO: ev.dateISO,
            saldo: Math.round(running),
            evento: ev.label,
          });
        }
        return { ...ev, active, balanceAfter: running };
      });

    return {
      rows,
      chartPoints,
      totalTdc: Math.round(totalTdc * 100) / 100,
      tdcCount,
      totalIn: Math.round(totalIn * 100) / 100,
      minPoint,
      endBalance: running,
    };
  }, [baseEvents, disabledIds, includeFutureMsi, includeWeeklyBudget, startBalance]);

  const minAccent =
    simulation.minPoint.balance < 0
      ? 'red'
      : simulation.minPoint.balance < 5000
      ? 'amber'
      : 'emerald';

  return (
    <div className="space-y-4">
      {/* Selector de horizonte dinámico 30 / 60 / 90 días */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/95 dark:bg-slate-900/90 border border-[#0a2540]/8 dark:border-slate-800 p-2.5 shadow-xs">
        <span className="text-xs font-extrabold text-[#0a2540] dark:text-white px-1.5">
          Horizonte de proyección:
        </span>
        <div className="flex items-center gap-1.5">
          {([30, 60, 90] as const).map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setHorizonDays(days)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                horizonDays === days
                  ? 'bg-gradient-to-r from-[#635bff] to-[#3b82f6] text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {days} días
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <KpiCard
          label={`Pagos TDC (próx. ${horizonDays} días)`}
          value={fmtMXN(simulation.totalTdc)}
          sub={`${simulation.tdcCount} pago(s) / ciclo(s) en ventana`}
          accent="coral"
          icon={<CreditCard className="h-4 w-4" />}
        />
        <KpiCard
          label="Punto Más Bajo en Banco"
          value={fmtMXN(simulation.minPoint.balance)}
          sub={`Día crítico: ${fmtFechaLargaEs(simulation.minPoint.dateISO)}`}
          accent={minAccent}
          icon={simulation.minPoint.balance < 5000 ? <AlertTriangle className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
        />
        <KpiCard
          label={`Saldo Estimado (+${horizonDays} días)`}
          value={fmtMXN(simulation.endBalance)}
          sub={`+${fmtMXN(simulation.totalIn)} en quincenas`}
          accent={simulation.endBalance >= 0 ? 'emerald' : 'red'}
          icon={<Wallet className="h-4 w-4" />}
        />
      </div>

      <SectionCard
        title={`Flujo de Caja Día por Día (Próximos ${horizonDays} días)`}
        subtitle="Cruza tu disponible real en banco, tus quincenas y los vencimientos validados de tus tarjetas"
        right={
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
              <span>Saldo inicial:</span>
              <input
                type="number"
                step={500}
                value={customStart === '' ? String(realBank) : customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="w-26 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs font-extrabold tabular-nums text-slate-900 dark:text-white"
              />
            </label>
            {(customStart !== '' || Object.values(disabledIds).some(Boolean)) && (
              <button
                type="button"
                onClick={() => {
                  setCustomStart('');
                  setDisabledIds({});
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:border-[#635bff] cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Restablecer
              </button>
            )}
          </div>
        }
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={includeWeeklyBudget}
                onChange={(e) => setIncludeWeeklyBudget(e.target.checked)}
                className="h-4 w-4 accent-[#635bff]"
              />
              <span>Gasto semanal (${readWeeklyCap().toLocaleString('es-MX')}/sem)</span>
            </label>
            {horizonDays >= 60 && (
              <label className="inline-flex items-center gap-2 font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeFutureMsi}
                  onChange={(e) => setIncludeFutureMsi(e.target.checked)}
                  className="h-4 w-4 accent-[#635bff]"
                />
                <span>Estimar cuotas MSI futuros ciclos</span>
              </label>
            )}
          </div>
          <Badge variant={simulation.minPoint.balance < 0 ? 'bad' : simulation.minPoint.balance < 5000 ? 'warn' : 'ok'}>
            {simulation.minPoint.balance < 0
              ? `Alerta: déficit proyectado el ${fmtDiaCorto(simulation.minPoint.dateISO)}`
              : simulation.minPoint.balance < 5000
              ? `Colchón ajustado el ${fmtDiaCorto(simulation.minPoint.dateISO)}`
              : 'Liquidez holgada todo el periodo'}
          </Badge>
        </div>

        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={simulation.chartPoints} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="cfGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#635bff" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#00d4ff" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" vertical={false} />
              <XAxis dataKey="fecha" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <YAxis
                tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`}
                tick={{ fontSize: 11, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
                width={46}
              />
              <Tooltip
                formatter={(val) => [fmtMXN(Number(val)), 'Saldo proyectado']}
                labelFormatter={(_, payload) => {
                  const p = payload?.[0]?.payload as { dateISO?: string; evento?: string } | undefined;
                  return p ? `${fmtFechaLargaEs(p.dateISO || '')} · ${p.evento || ''}` : '';
                }}
                contentStyle={{ borderRadius: 12, border: '1px solid rgba(148,163,184,0.3)', fontSize: 12 }}
              />
              <ReferenceLine y={0} stroke="#e02d5f" strokeDasharray="4 4" strokeWidth={1.5} />
              <ReferenceLine y={3000} stroke="#f59e0b" strokeDasharray="3 3" strokeWidth={1.2} />
              <Area
                type="monotone"
                dataKey="saldo"
                stroke="#635bff"
                strokeWidth={2.5}
                fill="url(#cfGrad)"
                dot={{ r: 3, fill: '#635bff' }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#0a2540] dark:text-slate-100 mb-2">
            <CalendarClock className="h-4 w-4 text-[#635bff]" />
            <span>Calendario de movimientos (desmarca cualquiera para simular)</span>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {simulation.rows.map((row) => {
              const isIn = row.type === 'in';
              return (
                <div
                  key={row.id}
                  className={`py-2.5 flex items-center justify-between gap-2.5 ${row.active ? '' : 'opacity-45'}`}
                >
                  <label className="flex items-center gap-2.5 min-w-0 cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={row.active}
                      onChange={() =>
                        setDisabledIds((prev) => ({ ...prev, [row.id]: !prev[row.id] }))
                      }
                      className="h-4 w-4 accent-[#635bff] shrink-0 cursor-pointer"
                    />
                    {row.type === 'tdc' && row.tarjeta && (
                      <BankLogo tarjeta={row.tarjeta} size="sm" />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold text-[#0a2540] dark:text-white truncate">
                          {row.label}
                        </span>
                        {row.validado && <Badge variant="ok">Validado</Badge>}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                        {fmtFechaLargaEs(row.dateISO)}
                        {row.active && (
                          <>
                            {' '}· Saldo tras mov:{' '}
                            <strong
                              className={
                                row.balanceAfter < 0
                                  ? 'text-red-600 dark:text-red-400'
                                  : row.balanceAfter < 5000
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-slate-700 dark:text-slate-200'
                              }
                            >
                              {fmtMXN(row.balanceAfter)}
                            </strong>
                          </>
                        )}
                      </div>
                    </div>
                  </label>

                  <div className="shrink-0 flex items-center gap-2">
                    <span
                      className={`text-xs font-extrabold tabular-nums ${
                        isIn ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {isIn ? '+' : '−'}
                      {fmtMXN(row.amount)}
                    </span>
                    {row.type === 'tdc' && row.tarjeta && (
                      <button
                        type="button"
                        onClick={() =>
                          onQuickPay({
                            tarjeta: row.tarjeta || '',
                            monto: row.amount,
                            periodo: row.periodo || row.dateISO.slice(0, 7),
                          })
                        }
                        className="rounded-lg bg-teal-700 hover:bg-teal-600 px-2 py-1 text-[10.5px] font-bold text-white cursor-pointer"
                      >
                        Pagar
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
