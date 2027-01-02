import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CreditCard,
  Landmark,
  Loader2,
  Percent,
  Shield,
  Sparkles,
  TrendingDown,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DashboardData, FinancialCoachResult, PrefillPago, RecordatorioPago, TicketPayload } from '../types/finance';
import {
  fmtCompactMXN,
  fmtFechaLargaEs,
  fmtHoraSync,
  fmtMXN,
  getEnCurso,
  NOMINA_PROMEDIO_MENSUAL,
} from '../utils/format';
import { Badge, KpiCard, ProgressBar, SectionCard } from './ui/Primitives';
import { SundayReviewCard } from './SundayReviewCard';
import { BudgetAlertsCard } from './BudgetAlertsCard';
import { MonthCompareCard } from './MonthCompareCard';
import { WeekdayQuincenaCard } from './WeekdayQuincenaCard';
import { MonthlyWrappedCard } from './MonthlyWrappedCard';
import { SafeToSpendTodayCard } from './SafeToSpendTodayCard';
import { FinsusStreakCard } from './FinsusStreakCard';

const DASHBOARD_MODE_KEY = 'cf_irvin_dashboard_mode_v1';

interface DashboardViewProps {
  data: DashboardData;
  recordatorios: RecordatorioPago[];
  coachResult: FinancialCoachResult | null;
  coachLoading: boolean;
  coachError: string | null;
  onRunCoach: () => Promise<void>;
  onGoToReminders: () => void;
  onQuickPay: (prefill: PrefillPago) => void;
  onQuickFinsus: (payload: TicketPayload) => Promise<{ ok: boolean; message: string }>;
}

const DONUT_PALETTE = ['#635bff', '#00b4d8', '#0e9f6e', '#f59e0b', '#f97316', '#ec4899', '#3b82f6', '#64748b'];

export function DashboardView({
  data,
  recordatorios,
  coachResult,
  coachLoading,
  coachError,
  onRunCoach,
  onGoToReminders,
  onQuickPay,
  onQuickFinsus,
}: DashboardViewProps) {
  const [selectedMsiPeriod, setSelectedMsiPeriod] = useState<string | null>(null);
  const [dashboardMode, setDashboardMode] = useState<'hoy' | 'completo'>(() => {
    try {
      const saved = localStorage.getItem(DASHBOARD_MODE_KEY);
      return saved === 'completo' ? 'completo' : 'hoy';
    } catch {
      return 'hoy';
    }
  });

  const changeDashboardMode = (mode: 'hoy' | 'completo') => {
    setDashboardMode(mode);
    try {
      localStorage.setItem(DASHBOARD_MODE_KEY, mode);
    } catch {
      // ignore
    }
  };

  const metrics = useMemo(() => {
    const tarjetas = data.tarjetas || [];
    const totalDeuda = tarjetas.reduce((s, t) => s + (Number(t.total) || 0), 0);
    const totalMSI = tarjetas.reduce((s, t) => s + (Number(t.msi) || 0), 0);
    const totalLimite = tarjetas.reduce((s, t) => s + (Number(t.limite) || 0), 0);
    const pagoCorteTot = tarjetas.reduce((s, t) => s + (Number(t.pagoCorte) || 0), 0);
    const enCursoTot = tarjetas.reduce((s, t) => s + getEnCurso(t), 0);
    const utilizacion = totalLimite > 0 ? (totalDeuda / totalLimite) * 100 : 0;

    const dispBanco = Number(data.kpis?.disponibleBanco) || 0;
    const pagosPendientesMes = recordatorios
      .filter((r) => r.montoCorte > 0)
      .reduce((s, r) => s + r.montoCorte, 0);
    const libreMes = dispBanco + NOMINA_PROMEDIO_MENSUAL - pagosPendientesMes;

    // Cascada de Flujo Mensual (Waterfall)
    const pprCuotaMensual = 3028.65;
    const contadoMes = Number(data.totalContado) || 0;
    const waterfallData = [
      { name: 'Banco Hoy', base: 0, delta: Math.max(0, Math.round(dispBanco)), fill: '#0284c7', valorReal: dispBanco },
      {
        name: '+Quincenas',
        base: Math.max(0, Math.round(dispBanco)),
        delta: Math.round(NOMINA_PROMEDIO_MENSUAL),
        fill: '#10b981',
        valorReal: NOMINA_PROMEDIO_MENSUAL,
      },
      {
        name: '−Pagos TDC',
        base: Math.max(0, Math.round(dispBanco + NOMINA_PROMEDIO_MENSUAL - pagosPendientesMes)),
        delta: Math.round(pagosPendientesMes),
        fill: '#f59e0b',
        valorReal: -pagosPendientesMes,
      },
      {
        name: '−PPR / Cont.',
        base: Math.max(
          0,
          Math.round(dispBanco + NOMINA_PROMEDIO_MENSUAL - pagosPendientesMes - pprCuotaMensual - Math.min(contadoMes, 4000))
        ),
        delta: Math.round(pprCuotaMensual + Math.min(contadoMes, 4000)),
        fill: '#f97316',
        valorReal: -(pprCuotaMensual + Math.min(contadoMes, 4000)),
      },
      {
        name: '=Libre Est.',
        base: 0,
        delta: Math.max(
          0,
          Math.round(dispBanco + NOMINA_PROMEDIO_MENSUAL - pagosPendientesMes - pprCuotaMensual - Math.min(contadoMes, 4000))
        ),
        fill: '#0f766e',
        valorReal: dispBanco + NOMINA_PROMEDIO_MENSUAL - pagosPendientesMes - pprCuotaMensual - Math.min(contadoMes, 4000),
      },
    ];

    const pprMetaAnual = 36343.7;
    const pprPagado = Number(data.kpis?.pprPagado) || 0;
    const pprPct = Math.min(100, (pprPagado / pprMetaAnual) * 100);
    const pprCuotasPagadas = Math.min(12, Math.round(pprPagado / 3028.65));

    return {
      totalDeuda,
      totalMSI,
      totalLimite,
      pagoCorteTot,
      enCursoTot,
      utilizacion,
      dispBanco,
      pagosPendientesMes,
      libreMes,
      waterfallData,
      pprMetaAnual,
      pprPagado,
      pprPct,
      pprCuotasPagadas,
    };
  }, [data, recordatorios]);

  // Alertas urgentes (<= 5 días o vencidas)
  const urgentes = useMemo(
    () => recordatorios.filter((r) => r.diasRestantes <= 5),
    [recordatorios]
  );

  // Categorías Inteligentes (Donut)
  const smartCategories = useMemo(() => {
    const movs = data.movimientosContado || [];
    const map: Record<string, number> = {};
    let total = 0;
    movs.forEach((m) => {
      const cat = m.categoria || 'Otros';
      const val = Number(m.monto) || 0;
      map[cat] = (map[cat] || 0) + val;
      total += val;
    });
    const list = Object.entries(map)
      .map(([nombre, valor]) => ({ nombre, valor }))
      .sort((a, b) => b.valor - a.valor);
    return { list, total, count: movs.length };
  }, [data.movimientosContado]);

  // Proyección MSI 12 meses con saldo restante acumulado
  const msiSeries = useMemo(() => {
    let rem = metrics.totalMSI;
    return (data.msiMensual || []).slice(0, 12).map((d) => {
      rem = Math.max(0, Math.round((rem - (Number(d.monto) || 0)) * 100) / 100);
      const esEquilibrio = d.periodo === '2027-03';
      return {
        ...d,
        restante: rem,
        bajoNomina: d.monto <= NOMINA_PROMEDIO_MENSUAL,
        esEquilibrio,
      };
    });
  }, [data.msiMensual, metrics.totalMSI]);

  // Foto mensual de baja de deuda (próximos 6 meses sin nuevos MSI)
  const fotoDeudaSeries = useMemo(() => {
    let running = metrics.totalDeuda;
    const pts = [{ mes: 'Hoy', deuda: Math.round(running) }];
    (data.msiMensual || []).slice(0, 6).forEach((m) => {
      running = Math.max(0, running - (Number(m.monto) || 0));
      pts.push({ mes: m.mes, deuda: Math.round(running) });
    });
    return pts;
  }, [data.msiMensual, metrics.totalDeuda]);

  // Tarjetas ordenadas por deuda total (para barra apilada de 3 segmentos)
  const sortedCards = useMemo(
    () => [...(data.tarjetas || [])].sort((a, b) => (b.total || 0) - (a.total || 0)),
    [data.tarjetas]
  );
  const maxCardDebt = Math.max(...sortedCards.map((t) => Math.max(t.total || 0, (t.pagoCorte || 0) + (t.msi || 0) + getEnCurso(t))), 1);

  // Radiografía de Deudas
  const totalRadio = Math.max(metrics.pagoCorteTot + metrics.enCursoTot + metrics.totalMSI, 1);
  const pctUrg = (metrics.pagoCorteTot / totalRadio) * 100;
  const pctCurso = (metrics.enCursoTot / totalRadio) * 100;
  const pctMsi = (metrics.totalMSI / totalRadio) * 100;

  // Libre del mes bar
  const totalEntradasMes = Math.max(metrics.dispBanco + NOMINA_PROMEDIO_MENSUAL, 1);
  const pctPagosMes = Math.min(100, (metrics.pagosPendientesMes / totalEntradasMes) * 100);
  const pctLibreMes = Math.max(0, 100 - pctPagosMes);

  const selectedMsiObj = msiSeries.find((x) => x.periodo === selectedMsiPeriod) || msiSeries[0];

  return (
    <div className="space-y-4">
      {/* Selector Modo Hoy (limpio) vs Análisis Completo */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 px-3.5 py-2 shadow-2xs">
        <span className="text-xs font-extrabold text-[#0a2540] dark:text-white">
          {dashboardMode === 'hoy' ? 'Vista Rápida · Lo esencial de hoy' : 'Análisis Completo · Todas las gráficas'}
        </span>
        <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800 p-0.5 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => changeDashboardMode('hoy')}
            className={`px-3 py-1 rounded-lg transition cursor-pointer ${
              dashboardMode === 'hoy'
                ? 'bg-[#635bff] text-white shadow-2xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Modo Hoy
          </button>
          <button
            type="button"
            onClick={() => changeDashboardMode('completo')}
            className={`px-3 py-1 rounded-lg transition cursor-pointer ${
              dashboardMode === 'completo'
                ? 'bg-[#635bff] text-white shadow-2xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Completo
          </button>
        </div>
      </div>

      {/* Banner superior cuando existen tarjetas con vencimiento <= 5 días */}
      {urgentes.length > 0 && (
        <div className="rounded-2xl border border-amber-300/80 dark:border-amber-800/70 bg-gradient-to-r from-amber-50 via-orange-50/70 to-white dark:from-amber-950/50 dark:via-orange-950/30 dark:to-slate-900 p-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {urgentes.length === 1
                      ? '1 tarjeta requiere atención en ≤ 5 días'
                      : `${urgentes.length} tarjetas vencen en ≤ 5 días o ya vencieron`}
                  </h3>
                  <Badge variant="bad">
                    {fmtMXN(urgentes.reduce((s, r) => s + r.montoCorte, 0))}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  {urgentes
                    .slice(0, 3)
                    .map(
                      (u) =>
                        `${u.tarjeta} (${fmtMXN(u.montoCorte)} · ${
                          u.diasRestantes < 0
                            ? `hace ${Math.abs(u.diasRestantes)}d`
                            : u.diasRestantes === 0
                            ? 'hoy'
                            : `en ${u.diasRestantes}d`
                        })`
                    )
                    .join(' · ')}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {urgentes[0] && (
                <button
                  type="button"
                  onClick={() =>
                    onQuickPay({
                      tarjeta: urgentes[0].tarjeta,
                      monto: urgentes[0].montoCorte,
                      periodo: urgentes[0].periodoCorte,
                    })
                  }
                  className="rounded-xl bg-amber-600 hover:bg-amber-500 px-3 py-2 text-xs font-bold text-white transition cursor-pointer"
                >
                  Registrar Pago
                </button>
              )}
              <button
                type="button"
                onClick={onGoToReminders}
                className="inline-flex items-center gap-1 rounded-xl border border-amber-300 dark:border-amber-700 bg-white/80 dark:bg-slate-800 px-3 py-2 text-xs font-bold text-amber-800 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-slate-700 transition cursor-pointer"
              >
                Ver todos
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tarjeta Visual Hero — Formato 7 · Stripe Ocean */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#635bff] via-[#3b82f6] to-[#00d4ff] p-5 sm:p-6 text-white shadow-[0_14px_34px_rgba(99,91,255,0.28)]">
        <div className="pointer-events-none absolute -right-14 -top-14 h-48 w-48 rounded-full bg-white/15 blur-xs" />
        <div className="pointer-events-none absolute -left-10 -bottom-16 h-40 w-40 rounded-full bg-cyan-300/20 blur-md" />
        <div className="relative flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-white/80">
              Deuda Total · {data.tarjetas.length} Tarjetas Activas
            </div>
            <div className="mt-1 text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums">
              {fmtMXN(metrics.totalDeuda)}
            </div>
            <div className="mt-1 text-xs text-white/85">
              Uso global <strong className="tabular-nums">{metrics.utilizacion.toFixed(1)}%</strong> de{' '}
              <span className="tabular-nums">{fmtMXN(metrics.totalLimite)}</span> · Disponible banco:{' '}
              <strong className="tabular-nums">{fmtMXN(metrics.dispBanco)}</strong>
            </div>
          </div>
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 px-3.5 py-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-white/80">Pagar este corte</div>
              <div className="text-sm sm:text-base font-extrabold tabular-nums">{fmtMXN(metrics.pagoCorteTot)}</div>
            </div>
            <div className="rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 px-3.5 py-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-white/80">Saldo MSI</div>
              <div className="text-sm sm:text-base font-extrabold tabular-nums">{fmtMXN(metrics.totalMSI)}</div>
            </div>
            <div
              aria-hidden="true"
              className="hidden sm:block h-7 w-10 rounded-md bg-gradient-to-br from-amber-200 via-yellow-300 to-amber-500 border border-white/40 shadow-xs shrink-0"
            />
          </div>
        </div>
      </div>

      <SafeToSpendTodayCard data={data} recordatorios={recordatorios} />

      <FinsusStreakCard data={data} onQuickFinsus={onQuickFinsus} />

      <BudgetAlertsCard data={data} />

      {dashboardMode === 'completo' ? (
        <>
          <SundayReviewCard
            data={data}
            recordatorios={recordatorios}
            onGoToReminders={onGoToReminders}
          />

          <MonthCompareCard data={data} />

          <WeekdayQuincenaCard data={data} />

          <MonthlyWrappedCard data={data} />

      {/* 6 KPIs Ejecutivos */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <KpiCard
          label="Deuda Total al Corte"
          value={fmtMXN(metrics.totalDeuda)}
          sub={`${data.tarjetas.length} tarjetas activas`}
          accent="sky"
          icon={<CreditCard className="h-4 w-4" />}
        />
        <KpiCard
          label="Saldo MSI Pendiente"
          value={fmtMXN(metrics.totalMSI)}
          sub={`${data.kpis?.comprasMSIActivas || 0} compras activas`}
          accent="coral"
          icon={<TrendingDown className="h-4 w-4" />}
        />
        <KpiCard
          label="Cuotas MSI del Mes"
          value={fmtMXN(data.kpis?.cuotasDic)}
          sub={`Periodo ${data.kpis?.periodoActual || 'actual'}`}
          accent="amber"
          icon={<CalendarClock className="h-4 w-4" />}
        />
        <KpiCard
          label="% Utilización Global"
          value={`${metrics.utilizacion.toFixed(1)}%`}
          sub={`Límite: ${fmtMXN(metrics.totalLimite)}`}
          accent="teal"
          icon={<Percent className="h-4 w-4" />}
        />
        <KpiCard
          label="Disponible Real Banco"
          value={fmtMXN(metrics.dispBanco)}
          sub={`Pagos TDC: ${fmtMXN(data.kpis?.pagosTDCTotal)}`}
          accent={metrics.dispBanco >= 0 ? 'emerald' : 'red'}
          icon={<Landmark className="h-4 w-4" />}
        />
        <KpiCard
          label="Futuro y Protección"
          value={fmtMXN(data.kpis?.futuroProteccion)}
          sub={`PPR ${fmtCompactMXN(data.kpis?.pprPagado)} + Finsus ${fmtCompactMXN(data.kpis?.finsusTotal)}`}
          accent="emerald"
          icon={<Shield className="h-4 w-4" />}
        />
      </div>

      {/* Medidor "¿Cuánto me queda libre este mes?" */}
      <SectionCard
        title="¿Cuánto me queda libre este mes?"
        subtitle={`Disponible en Banco (${fmtMXN(metrics.dispBanco)}) + Quincenas (${fmtMXN(NOMINA_PROMEDIO_MENSUAL)}/mes) − Pagos pendientes (${fmtMXN(metrics.pagosPendientesMes)})`}
        right={
          <Badge variant={metrics.libreMes >= 5000 ? 'ok' : metrics.libreMes >= 0 ? 'warn' : 'bad'} className="text-xs px-3 py-1 tabular-nums">
            {metrics.libreMes >= 0 ? `Libre: ${fmtMXN(metrics.libreMes)}` : `Déficit: ${fmtMXN(Math.abs(metrics.libreMes))}`}
          </Badge>
        }
      >
        <div className="h-3.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800 flex">
          <div
            className="h-full bg-amber-500 transition-all duration-300"
            style={{ width: `${pctPagosMes}%` }}
            title={`Pagos pendientes: ${fmtMXN(metrics.pagosPendientesMes)}`}
          />
          <div
            className="h-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${pctLibreMes}%` }}
            title={`Libre: ${fmtMXN(metrics.libreMes)}`}
          />
        </div>
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            Comprometido en cortes pendientes: <strong className="tabular-nums text-slate-900 dark:text-white">{fmtMXN(metrics.pagosPendientesMes)}</strong> ({pctPagosMes.toFixed(0)}%)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            Margen libre para gastos/ahorro: <strong className="tabular-nums text-teal-700 dark:text-teal-300">{fmtMXN(metrics.libreMes)}</strong>
          </span>
        </div>
      </SectionCard>

      {/* Coach Financiero del Mes con Gemini (Diagnóstico en 1 toque) */}
      <SectionCard
        title="Coach Financiero con Gemini (Diagnóstico en 1 toque)"
        subtitle={
          coachResult
            ? `Último análisis (${coachResult.modelo}) · ${fmtHoraSync(coachResult.generatedAt)}`
            : 'Analiza tus KPIs, tarjetas >30% Buró, gasto hormiga y ruta a marzo 2027 para darte 3 acciones concretas esta semana'
        }
        right={
          <button
            type="button"
            disabled={coachLoading}
            onClick={() => void onRunCoach()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-teal-700 to-sky-600 hover:from-teal-600 hover:to-sky-500 disabled:opacity-60 px-3.5 py-2 text-xs font-extrabold text-white shadow-xs transition cursor-pointer"
          >
            {coachLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            {coachLoading ? 'Analizando...' : coachResult ? 'Actualizar diagnóstico' : 'Generar diagnóstico'}
          </button>
        }
      >
        {coachError && (
          <div className="mb-3 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-3 text-xs font-semibold text-red-700 dark:text-red-300">
            {coachError}
          </div>
        )}

        {!coachResult ? (
          <div className="rounded-xl bg-teal-50/50 dark:bg-teal-950/25 border border-teal-200/70 dark:border-teal-900/50 p-3.5 text-xs text-slate-600 dark:text-slate-300">
            Pulsa <strong>Generar diagnóstico</strong> para recibir un puntaje de salud financiera (0–100) y <strong>3 acciones prioritarias</strong> calculadas con tus números reales del mes.
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 p-3.5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant={
                      coachResult.puntajeSalud >= 75
                        ? 'ok'
                        : coachResult.puntajeSalud >= 55
                        ? 'warn'
                        : 'bad'
                    }
                    className="tabular-nums text-xs"
                  >
                    Salud: {coachResult.puntajeSalud}/100
                  </Badge>
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                    {coachResult.estadoGeneral}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {coachResult.resumenEjecutivo}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {(coachResult.accionesSemana || []).map((acc, idx) => (
                <div
                  key={`${acc.titulo}-${idx}`}
                  className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950/50 p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge
                      variant={
                        acc.prioridad === 'alta'
                          ? 'bad'
                          : acc.prioridad === 'media'
                          ? 'warn'
                          : 'ok'
                      }
                    >
                      {acc.prioridad === 'alta'
                        ? 'Prioridad Alta'
                        : acc.prioridad === 'media'
                        ? 'Prioridad Media'
                        : 'Oportunidad'}
                    </Badge>
                  </div>
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white leading-snug">
                    {acc.titulo}
                  </div>
                  <p className="text-[11.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    {acc.detalle}
                  </p>
                  {acc.impactoEstimado && (
                    <div className="pt-1 text-[11px] font-bold text-teal-700 dark:text-teal-300">
                      Impacto: {acc.impactoEstimado}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {(coachResult.alertaBuro || coachResult.consejoMsi) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11.5px]">
                {coachResult.alertaBuro && (
                  <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/60 p-2.5 text-amber-900 dark:text-amber-200">
                    <strong>Buró (30%):</strong> {coachResult.alertaBuro}
                  </div>
                )}
                {coachResult.consejoMsi && (
                  <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/60 p-2.5 text-emerald-900 dark:text-emerald-200">
                    <strong>Plan Mar 2027:</strong> {coachResult.consejoMsi}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </SectionCard>

      {/* Cascada de Flujo Mensual (Waterfall) + Progreso PPR GNP y Sí Vale */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <SectionCard
          title="Cascada de Flujo Mensual (Waterfall)"
          subtitle="Cómo se transforma tu liquidez del mes desde Banco + Quincenas hasta tu libre neto"
          className="lg:col-span-3"
        >
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.waterfallData} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  width={42}
                />
                <Tooltip
                  formatter={(_val, name, props) => {
                    if (name === 'base') return [null, null];
                    const real = (props?.payload as { valorReal?: number })?.valorReal ?? 0;
                    return [fmtMXN(real), 'Flujo'];
                  }}
                  contentStyle={{ borderRadius: 12, border: '1px solid rgba(148,163,184,0.3)', fontSize: 12 }}
                />
                <Bar dataKey="base" stackId="wf" fill="transparent" isAnimationActive={false} />
                <Bar dataKey="delta" stackId="wf" radius={[6, 6, 6, 6]} maxBarSize={42}>
                  {metrics.waterfallData.map((entry) => (
                    <Cell key={entry.name} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          title="Avance PPR GNP & Monedero Sí Vale"
          subtitle="Ahorro patrimonial blindado y saldo exclusivo de despensa (ROL-002 / ROL-005)"
          className="lg:col-span-2"
        >
          <div className="space-y-4">
            <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/60 p-3.5">
              <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                <span className="font-extrabold text-emerald-900 dark:text-emerald-200">
                  PPR GNP Proyecta (12 pagos/año)
                </span>
                <Badge variant="ok" className="tabular-nums">
                  {metrics.pprCuotasPagadas}/12 pagados · {metrics.pprPct.toFixed(0)}%
                </Badge>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <div className="text-[10.5px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                    Pago mensual
                  </div>
                  <div className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">
                    $3,028.65<span className="text-xs font-semibold text-slate-500">/mes</span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
                    Acumulado ({metrics.pprCuotasPagadas} pagos)
                  </div>
                  <div className="text-sm font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                    {fmtMXN(metrics.pprPagado)}
                  </div>
                </div>
              </div>
              <div className="mt-2">
                <ProgressBar pct={metrics.pprPct} heightClass="h-2.5" colorClass="bg-emerald-500" />
              </div>
              <div className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                Meta anual: <strong>{fmtMXN(metrics.pprMetaAnual)}</strong> · Faltan {12 - metrics.pprCuotasPagadas} pagos ({fmtMXN(Math.max(0, metrics.pprMetaAnual - metrics.pprPagado))})
              </div>
            </div>

            <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/60 p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                  Monedero Sí Vale (ROL-005)
                </div>
                <div className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {fmtMXN(data.kpis?.saldoSiVale)}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                  Apartado exclusivo comida/súper · No se mezcla con banco
                </div>
              </div>
              <Badge variant="warn">Vales</Badge>
            </div>
          </div>
        </SectionCard>
      </div>

      {/* Categorías Inteligentes (Donut) + Radiografía de Deudas */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard
          title="Categorías Inteligentes"
          subtitle={`${smartCategories.count} compras de contado y directas · Total ${fmtMXN(smartCategories.total)}`}
        >
          {smartCategories.total <= 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">Sin movimientos de contado registrados.</p>
          ) : (
            <div className="flex flex-col sm:flex-row items-center gap-5">
              {/* SVG Donut responsivo y nítido */}
              <div className="relative shrink-0">
                <svg viewBox="0 0 160 160" className="h-36 w-36">
                  {(() => {
                    let acc = 0;
                    const r = 56;
                    const cx = 80;
                    const cy = 80;
                    const circ = 2 * Math.PI * r;
                    return smartCategories.list.slice(0, 7).map((item, idx) => {
                      const frac = item.valor / smartCategories.total;
                      const dash = frac * circ;
                      const offset = -acc * circ;
                      acc += frac;
                      return (
                        <circle
                          key={item.nombre}
                          cx={cx}
                          cy={cy}
                          r={r}
                          fill="none"
                          stroke={DONUT_PALETTE[idx % DONUT_PALETTE.length]}
                          strokeWidth="22"
                          strokeDasharray={`${dash.toFixed(2)} ${circ.toFixed(2)}`}
                          strokeDashoffset={offset.toFixed(2)}
                          transform={`rotate(-90 ${cx} ${cy})`}
                        />
                      );
                    });
                  })()}
                  <text x="80" y="75" textAnchor="middle" className="fill-slate-400 text-[9px] font-bold uppercase tracking-wider">
                    Contado
                  </text>
                  <text x="80" y="92" textAnchor="middle" className="fill-slate-900 dark:fill-white text-[14px] font-extrabold tabular-nums">
                    {fmtCompactMXN(smartCategories.total)}
                  </text>
                </svg>
              </div>
              <div className="w-full flex-1 space-y-2">
                {smartCategories.list.slice(0, 6).map((item, idx) => {
                  const pct = (item.valor / smartCategories.total) * 100;
                  const maxVal = smartCategories.list[0]?.valor || 1;
                  return (
                    <div key={item.nombre}>
                      <div className="flex items-center justify-between text-xs mb-1 gap-2">
                        <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200 truncate">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: DONUT_PALETTE[idx % DONUT_PALETTE.length] }}
                          />
                          <span className="truncate">{item.nombre}</span>
                        </span>
                        <span className="shrink-0 tabular-nums text-slate-600 dark:text-slate-300">
                          <strong className="text-slate-900 dark:text-white">{fmtMXN(item.valor)}</strong> ({pct.toFixed(0)}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${(item.valor / maxVal) * 100}%`,
                            backgroundColor: DONUT_PALETTE[idx % DONUT_PALETTE.length],
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Radiografía de Deudas"
          subtitle="Corte cerrado (exigible ya) vs. En curso (este mes) vs. Diferido MSI"
        >
          <div className="h-4 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800 flex mb-4">
            <div className="h-full bg-amber-500" style={{ width: `${pctUrg}%` }} />
            <div className="h-full bg-sky-500" style={{ width: `${pctCurso}%` }} />
            <div className="h-full bg-teal-600" style={{ width: `${pctMsi}%` }} />
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200">
                <span className="h-3 w-3 rounded-sm bg-amber-500" />
                Corte cerrado (exigible ya)
              </span>
              <span className="tabular-nums">
                <strong className="text-slate-900 dark:text-white">{fmtMXN(metrics.pagoCorteTot)}</strong>{' '}
                <span className="text-slate-500">({pctUrg.toFixed(1)}%)</span>
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200">
                <span className="h-3 w-3 rounded-sm bg-sky-500" />
                Cargos en curso (este mes)
              </span>
              <span className="tabular-nums">
                <strong className="text-slate-900 dark:text-white">{fmtMXN(metrics.enCursoTot)}</strong>{' '}
                <span className="text-slate-500">({pctCurso.toFixed(1)}%)</span>
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200">
                <span className="h-3 w-3 rounded-sm bg-teal-600" />
                Saldo a Meses Sin Intereses (MSI)
              </span>
              <span className="tabular-nums">
                <strong className="text-slate-900 dark:text-white">{fmtMXN(metrics.totalMSI)}</strong>{' '}
                <span className="text-slate-500">({pctMsi.toFixed(1)}%)</span>
              </span>
            </div>
          </div>

          <div className="mt-4 rounded-xl bg-teal-50/80 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-900/60 p-3 text-xs text-teal-800 dark:text-teal-200">
            De tu deuda consolidada (<strong className="tabular-nums">{fmtMXN(metrics.totalDeuda)}</strong>), solo{' '}
            <strong className="tabular-nums">{pctUrg.toFixed(1)}%</strong> requiere pago inmediato al corte; el resto está diferido a 0% o pasa al siguiente ciclo.
          </div>
        </SectionCard>
      </div>

      {/* Proyección Mensual MSI (12 meses) con línea de nómina $19,094.26 y punto de equilibrio Mar 2027 */}
      <SectionCard
        title="Proyección Mensual MSI (12 meses)"
        subtitle="Línea azul = nómina promedio ($19,094.26/mes). Desde marzo 2027 tus cuotas MSI ya quedan por debajo de tu sueldo."
        right={
          <Badge variant="ok" className="tabular-nums">
            Equilibrio: Mar 2027
          </Badge>
        }
      >
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={msiSeries}
              margin={{ top: 16, right: 12, left: 0, bottom: 4 }}
              onClick={(state) => {
                if (state && state.activeLabel) {
                  const found = msiSeries.find((m) => m.mes === String(state.activeLabel));
                  if (found) setSelectedMsiPeriod(found.periodo);
                }
              }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" vertical={false} />
              <XAxis dataKey="mes" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <YAxis
                tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`}
                tick={{ fontSize: 11, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
                width={42}
              />
              <Tooltip
                formatter={(val) => [fmtMXN(Number(val)), 'Cuotas MSI']}
                labelFormatter={(lbl) => `Periodo 20${lbl}`}
                contentStyle={{
                  borderRadius: 12,
                  border: '1px solid rgba(148,163,184,0.3)',
                  fontSize: 12,
                }}
              />
              <ReferenceLine
                y={NOMINA_PROMEDIO_MENSUAL}
                stroke="#0284c7"
                strokeWidth={2}
                strokeDasharray="5 4"
                label={{
                  value: 'Nómina $19,094',
                  position: 'insideTopRight',
                  fill: '#0284c7',
                  fontSize: 11,
                  fontWeight: 700,
                }}
              />
              <Bar dataKey="monto" radius={[6, 6, 0, 0]} maxBarSize={34}>
                {msiSeries.map((entry) => (
                  <Cell
                    key={entry.periodo}
                    fill={
                      entry.esEquilibrio
                        ? '#0f766e'
                        : entry.bajoNomina
                        ? '#10b981'
                        : '#f97316'
                    }
                    stroke={entry.esEquilibrio ? '#0284c7' : 'none'}
                    strokeWidth={entry.esEquilibrio ? 2 : 0}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-xs text-slate-600 dark:text-slate-300">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-orange-500" />
              Arriba de nómina
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-teal-700" />
              Equilibrio Mar 2027
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
              Debajo de nómina
            </span>
          </div>
          {selectedMsiObj && (
            <span className="tabular-nums font-medium">
              <strong>{selectedMsiObj.periodo}:</strong> {fmtMXN(selectedMsiObj.monto)} · Restante MSI: <strong>{fmtMXN(selectedMsiObj.restante)}</strong>
            </span>
          )}
        </div>
      </SectionCard>

      {/* Dinero en Banco vs. Cuotas MSI (12 Meses) + Banco y Patrimonio vs. Deudas Totales */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard
          title="Dinero en Banco vs. Cuotas MSI (12 Meses)"
          subtitle={`Línea azul = tu disponible real en banco (${fmtMXN(metrics.dispBanco)}) frente a cada mensualidad MSI`}
          right={
            <Badge variant={metrics.dispBanco >= (msiSeries[0]?.monto || 0) ? 'ok' : 'warn'} className="tabular-nums">
              Banco: {fmtMXN(metrics.dispBanco)}
            </Badge>
          }
        >
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={msiSeries} margin={{ top: 16, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" vertical={false} />
                <XAxis dataKey="mes" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  width={42}
                  domain={[0, (dataMax: number) => Math.max(dataMax, Math.max(0, metrics.dispBanco)) * 1.1]}
                />
                <Tooltip
                  formatter={(val) => [fmtMXN(Number(val)), 'Cuota MSI']}
                  labelFormatter={(lbl) => `Periodo 20${lbl}`}
                  contentStyle={{
                    borderRadius: 12,
                    border: '1px solid rgba(148,163,184,0.3)',
                    fontSize: 12,
                  }}
                />
                <ReferenceLine
                  y={Math.max(0, metrics.dispBanco)}
                  stroke="#0284c7"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  label={{
                    value: `Banco ${fmtCompactMXN(metrics.dispBanco)}`,
                    position: 'insideTopRight',
                    fill: '#0284c7',
                    fontSize: 10.5,
                    fontWeight: 700,
                  }}
                />
                <Bar dataKey="monto" radius={[5, 5, 0, 0]} maxBarSize={28}>
                  {msiSeries.map((entry) => (
                    <Cell
                      key={`bm-${entry.periodo}`}
                      fill={entry.monto > metrics.dispBanco ? '#f97316' : '#10b981'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Tabla detallada Banco vs. Cuotas MSI */}
          <div className="mt-3 overflow-x-auto max-h-56 overflow-y-auto border border-slate-200/80 dark:border-slate-800 rounded-xl">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800/90">
                <tr className="border-b border-slate-200 dark:border-slate-700 text-left text-[10.5px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-2 px-3 font-bold">Mes</th>
                  <th className="py-2 px-2 text-right font-bold">Cuota MSI</th>
                  <th className="py-2 px-2 text-right font-bold">Diferencia vs. Banco</th>
                  <th className="py-2 px-3 text-right font-bold">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {msiSeries.map((m) => {
                  const diff = metrics.dispBanco - m.monto;
                  const cubierto = diff >= 0;
                  return (
                    <tr key={`tbl-${m.periodo}`}>
                      <td className="py-1.5 px-3 font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                        {m.periodo}
                      </td>
                      <td className="py-1.5 px-2 text-right font-semibold tabular-nums text-slate-900 dark:text-white">
                        {fmtMXN(m.monto)}
                      </td>
                      <td
                        className={`py-1.5 px-2 text-right font-bold tabular-nums ${
                          cubierto ? 'text-emerald-700 dark:text-emerald-300' : 'text-orange-600 dark:text-orange-400'
                        }`}
                      >
                        {cubierto ? `+${fmtMXN(diff)}` : fmtMXN(diff)}
                      </td>
                      <td className="py-1.5 px-3 text-right">
                        <Badge variant={cubierto ? 'ok' : 'warn'}>
                          {cubierto ? 'Cubierto' : 'Con nómina'}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SectionCard>

        <SectionCard
          title="Banco y Patrimonio vs. Deudas Totales"
          subtitle="Comparativo directo entre tu liquidez/respaldo y tus pasivos consolidados"
        >
          {(() => {
            const compRows = [
              { label: 'Disponible Real en Banco', val: Math.max(0, metrics.dispBanco), color: 'bg-sky-600' },
              { label: 'Futuro y Protección (PPR + Finsus)', val: Number(data.kpis?.futuroProteccion) || 0, color: 'bg-emerald-500' },
              { label: 'Saldo Sí Vale (Vales)', val: Number(data.kpis?.saldoSiVale) || 0, color: 'bg-teal-600' },
              { label: 'Pago Exigible al Corte (Contado)', val: metrics.pagoCorteTot, color: 'bg-amber-500' },
              { label: 'Deuda Total Consolidada TDC', val: metrics.totalDeuda, color: 'bg-orange-500' },
            ];
            const maxComp = Math.max(...compRows.map((r) => r.val), 1);
            const respaldoTotal =
              Math.max(0, metrics.dispBanco) +
              (Number(data.kpis?.futuroProteccion) || 0) +
              (Number(data.kpis?.saldoSiVale) || 0);
            const coberturaGlobal = metrics.totalDeuda > 0 ? (respaldoTotal / metrics.totalDeuda) * 100 : 100;

            return (
              <div className="space-y-3.5">
                {compRows.map((row) => (
                  <div key={row.label}>
                    <div className="flex items-center justify-between gap-2 text-xs mb-1">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">{row.label}</span>
                      <span className="font-extrabold text-slate-900 dark:text-white tabular-nums">
                        {fmtMXN(row.val)}
                      </span>
                    </div>
                    <ProgressBar pct={(row.val / maxComp) * 100} heightClass="h-2.5" colorClass={row.color} />
                  </div>
                ))}

                <div className="mt-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 p-3.5 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-700 dark:text-slate-200">Activos totales (Banco + Patrimonio + Vales)</span>
                    <span className="font-extrabold text-teal-700 dark:text-teal-300 tabular-nums">
                      {fmtMXN(respaldoTotal)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                    <span>Cobertura de activos sobre deuda total</span>
                    <strong className="tabular-nums text-slate-900 dark:text-white">{coberturaGlobal.toFixed(1)}%</strong>
                  </div>
                </div>
              </div>
            );
          })()}
        </SectionCard>
      </div>

      {/* Deuda Total Apilada por Tarjeta (3 segmentos) + Foto Mensual de Baja de Deuda */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SectionCard
          title="Deuda Total Apilada por Tarjeta"
          subtitle="Desglose en 3 segmentos: Corte cerrado, En curso y MSI"
        >
          <div className="flex flex-wrap gap-3 text-[11px] text-slate-500 dark:text-slate-400 mb-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
              Corte cerrado
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
              En curso
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-teal-600" />
              Saldo MSI
            </span>
          </div>
          <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
            {sortedCards.map((t) => {
              const pCorte = Math.max(0, Number(t.pagoCorte) || 0);
              const pCurso = getEnCurso(t);
              const pMsi = Math.max(0, Number(t.msi) || 0);
              const tot = Math.max(Number(t.total) || 0, pCorte + pCurso + pMsi);
              return (
                <div key={t.nombre}>
                  <div className="flex items-baseline justify-between gap-2 text-xs mb-1">
                    <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">{t.nombre}</span>
                    <span className="shrink-0 font-bold text-slate-900 dark:text-white tabular-nums">
                      {fmtMXN(tot)}
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 flex">
                    <div className="h-full bg-amber-500" style={{ width: `${(pCorte / maxCardDebt) * 100}%` }} />
                    <div className="h-full bg-sky-500" style={{ width: `${(pCurso / maxCardDebt) * 100}%` }} />
                    <div className="h-full bg-teal-600" style={{ width: `${(pMsi / maxCardDebt) * 100}%` }} />
                  </div>
                  {tot > 0 && (
                    <div className="mt-0.5 flex flex-wrap gap-x-2.5 text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {pCorte > 0 && <span>Corte: {fmtMXN(pCorte)}</span>}
                      {pCurso > 0 && <span>En curso: {fmtMXN(pCurso)}</span>}
                      {pMsi > 0 && <span>MSI: {fmtMXN(pMsi)}</span>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </SectionCard>

        <div className="space-y-4">
          <SectionCard
            title="Foto Mensual de Baja de Deuda"
            subtitle="Trayectoria estimada de tu deuda consolidada sin agregar nuevos MSI"
            right={<Badge variant="teal">Meta Mar 2027</Badge>}
          >
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={fotoDeudaSeries} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="debtGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0284c7" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#0284c7" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" vertical={false} />
                  <XAxis dataKey="mes" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis
                    tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                    width={44}
                  />
                  <Tooltip
                    formatter={(val) => [fmtMXN(Number(val)), 'Deuda estimada']}
                    contentStyle={{
                      borderRadius: 12,
                      border: '1px solid rgba(148,163,184,0.3)',
                      fontSize: 12,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="deuda"
                    stroke="#0284c7"
                    strokeWidth={2.5}
                    fill="url(#debtGrad)"
                    dot={{ r: 4, fill: '#0284c7', strokeWidth: 0 }}
                    activeDot={{ r: 6, fill: '#0f766e' }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>

          <SectionCard
            title="Cajitas de Presupuesto"
            subtitle="Gasto acumulado por apartado personal"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(data.cajitas || []).map((c) => {
                const pct = c.presupuesto > 0 ? Math.min(100, (c.gasto / c.presupuesto) * 100) : c.gasto > 0 ? 100 : 0;
                const over = c.presupuesto > 0 && c.gasto > c.presupuesto;
                return (
                  <div
                    key={c.nombre}
                    className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 p-3"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                      <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">{c.nombre}</span>
                      <Wallet className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    </div>
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums">
                      {fmtMXN(c.gasto)}
                      {c.presupuesto > 0 && (
                        <span className="text-[11px] font-medium text-slate-400"> / {fmtMXN(c.presupuesto)}</span>
                      )}
                    </div>
                    <div className="mt-2">
                      <ProgressBar
                        pct={pct}
                        heightClass="h-1.5"
                        colorClass={over ? 'bg-orange-500' : 'bg-sky-600'}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </SectionCard>
        </div>
      </div>

      {/* Próximos Pagos mini resumen */}
      {recordatorios.length > 0 && (
        <SectionCard
          title="Próximos Vencimientos al Corte"
          subtitle="Resumen rápido · Toca cualquier tarjeta para pagar o agendar recordatorio"
          right={
            <button
              type="button"
              onClick={onGoToReminders}
              className="text-xs font-bold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
            >
              Ir a Pagos y PDFs →
            </button>
          }
        >
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {recordatorios.slice(0, 4).map((r) => (
              <div key={r.tarjeta} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{r.tarjeta}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Límite: {fmtFechaLargaEs(r.fechaLimiteISO)}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white tabular-nums">
                    {fmtMXN(r.montoCorte)}
                  </span>
                  <Badge
                    variant={
                      r.semaforo === 'vencido'
                        ? 'bad'
                        : r.semaforo === 'urgente'
                        ? 'warn'
                        : r.semaforo === 'proximo'
                        ? 'info'
                        : 'ok'
                    }
                  >
                    {r.diasRestantes < 0
                      ? `Hace ${Math.abs(r.diasRestantes)}d`
                      : r.diasRestantes === 0
                      ? 'Hoy'
                      : `${r.diasRestantes}d`}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      )}
        </>
      ) : (
        <button
          type="button"
          onClick={() => changeDashboardMode('completo')}
          className="w-full rounded-2xl border border-dashed border-indigo-300 dark:border-indigo-800 bg-indigo-50/40 dark:bg-indigo-950/20 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 px-4 py-3 text-xs font-extrabold text-[#635bff] dark:text-indigo-300 transition cursor-pointer"
        >
          Ver análisis completo (gráficas MSI, Wrapped mensual, patrones y mapa de calor) ↓
        </button>
      )}
    </div>
  );
}
