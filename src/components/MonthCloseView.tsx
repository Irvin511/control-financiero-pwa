import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarCheck2,
  CheckCircle2,
  ExternalLink,
  FolderPlus,
  History,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import type { CloseMonthPayload, CloseMonthResult, DashboardData, MonthCloseSnapshot } from '../types/finance';
import { fmtMXN, fmtPeriodoCorto, periodoActualYYYYMM } from '../utils/format';
import { Badge, KpiCard, SectionCard } from './ui/Primitives';

interface MonthCloseViewProps {
  data: DashboardData;
  closingHistory: MonthCloseSnapshot[];
  onExecuteCloseMonth: (payload: CloseMonthPayload) => Promise<CloseMonthResult>;
}

function nextPeriodYYYYMM(per: string): string {
  if (!/^\d{4}-\d{2}$/.test(per)) return periodoActualYYYYMM();
  const [y, m] = per.split('-').map(Number);
  if (m === 12) return `${y + 1}-01`;
  return `${y}-${String(m + 1).padStart(2, '0')}`;
}

export function MonthCloseView({
  data,
  closingHistory,
  onExecuteCloseMonth,
}: MonthCloseViewProps) {
  const defaultClose = data.periodoCortesActivo || periodoActualYYYYMM();
  const [periodoCierre, setPeriodoCierre] = useState<string>(defaultClose);
  const [periodoSiguiente, setPeriodoSiguiente] = useState<string>(() => nextPeriodYYYYMM(defaultClose));
  const [actualizarPeriodo, setActualizarPeriodo] = useState<boolean>(true);
  const [crearCarpetaDrive, setCrearCarpetaDrive] = useState<boolean>(true);
  const [confirmOpen, setConfirmOpen] = useState<boolean>(false);
  const [running, setRunning] = useState<boolean>(false);
  const [resultMsg, setResultMsg] = useState<{ ok: boolean; text: string; folderUrl?: string } | null>(null);

  const metrics = useMemo(() => {
    const tarjetas = data.tarjetas || [];
    const deudaTotal = tarjetas.reduce((s, t) => s + (Number(t.total) || 0), 0);
    const saldoMSI = tarjetas.reduce((s, t) => s + (Number(t.msi) || 0), 0);
    const limiteTotal = tarjetas.reduce((s, t) => s + (Number(t.limite) || 0), 0);
    const utilizacionPct = limiteTotal > 0 ? Math.round((deudaTotal / limiteTotal) * 1000) / 10 : 0;

    // Top 3 categorías de contado en el periodo que cierra
    const catMap: Record<string, number> = {};
    (data.movimientosContado || []).forEach((m) => {
      const mPer = (m.fecha || '').slice(0, 7);
      if (mPer === periodoCierre || m.periodo === periodoCierre) {
        const key = m.categoria || 'Otros';
        catMap[key] = (catMap[key] || 0) + (Number(m.monto) || 0);
      }
    });
    const topCats = Object.entries(catMap)
      .map(([nombre, monto]) => ({ nombre, monto }))
      .sort((a, b) => b.monto - a.monto)
      .slice(0, 4);

    return {
      tarjetasActivas: tarjetas.length,
      deudaTotal,
      saldoMSI,
      limiteTotal,
      utilizacionPct,
      topCats,
    };
  }, [data.tarjetas, data.movimientosContado, periodoCierre]);

  const mergedHistory = useMemo(() => {
    const map = new Map<string, MonthCloseSnapshot>();
    [...closingHistory, ...(data.historialCierres || [])].forEach((h) => {
      if (h && h.periodo) map.set(h.periodo, h);
    });
    return Array.from(map.values()).sort((a, b) => b.periodo.localeCompare(a.periodo));
  }, [closingHistory, data.historialCierres]);

  const handleConfirmClose = async () => {
    setRunning(true);
    setResultMsg(null);
    try {
      const res = await onExecuteCloseMonth({
        periodoCierre,
        periodoSiguiente,
        actualizarPeriodo,
        crearCarpetaDrive,
      });
      setResultMsg({
        ok: res.ok,
        text: res.message || res.error || 'Proceso finalizado.',
        folderUrl: res.carpetaUrl,
      });
      if (res.ok) {
        setConfirmOpen(false);
        setPeriodoCierre(periodoSiguiente);
        setPeriodoSiguiente(nextPeriodYYYYMM(periodoSiguiente));
      }
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Tarjetas Activas"
          value={String(metrics.tarjetasActivas)}
          sub={`Límite ${fmtMXN(metrics.limiteTotal)}`}
          accent="teal"
        />
        <KpiCard
          label="Deuda Total Actual"
          value={fmtMXN(metrics.deudaTotal)}
          sub={`Utilización ${metrics.utilizacionPct}%`}
          accent="coral"
        />
        <KpiCard
          label="Futuro y Protección"
          value={fmtMXN(data.kpis?.futuroProteccion)}
          sub={`PPR ${fmtMXN(data.kpis?.pprPagado)} + Finsus`}
          accent="emerald"
        />
        <KpiCard
          label="Disponible + Sí Vale"
          value={fmtMXN((data.kpis?.disponibleBanco || 0) + (data.kpis?.saldoSiVale || 0))}
          sub={`Banco ${fmtMXN(data.kpis?.disponibleBanco)}`}
          accent="sky"
        />
      </div>

      <SectionCard
        title="Asistente de Cierre de Mes (1 toque)"
        subtitle="Guarda tu foto histórica mensual, avanza Calculos_Cortes!$B$2 al nuevo mes y crea la carpeta en Google Drive sin tocar fórmulas"
        right={
          <Badge variant="teal">
            <CalendarCheck2 className="h-3 w-3" /> Periodo activo: {data.periodoCortesActivo || periodoCierre}
          </Badge>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
              Mes que cierra (YYYY-MM)
            </label>
            <input
              type="month"
              value={periodoCierre}
              onChange={(e) => {
                const v = e.target.value;
                setPeriodoCierre(v);
                if (/^\d{4}-\d{2}$/.test(v)) setPeriodoSiguiente(nextPeriodYYYYMM(v));
              }}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-bold tabular-nums text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
              Mes nuevo a abrir (YYYY-MM)
            </label>
            <input
              type="month"
              value={periodoSiguiente}
              onChange={(e) => setPeriodoSiguiente(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-bold tabular-nums text-slate-900 dark:text-white"
            />
          </div>
        </div>

        {metrics.topCats.length > 0 && (
          <div className="mb-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
              Top categorías de contado en {fmtPeriodoCorto(periodoCierre)}
            </div>
            <div className="flex flex-wrap gap-2">
              {metrics.topCats.map((c) => (
                <span
                  key={c.nombre}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums"
                >
                  <span>{c.nombre}:</span>
                  <strong className="text-teal-700 dark:text-teal-300">{fmtMXN(c.monto)}</strong>
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-2.5 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 text-xs mb-4">
          <div className="flex items-center gap-1.5 font-extrabold text-slate-800 dark:text-slate-100">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <span>Acciones seguras que ejecutará el cierre:</span>
          </div>
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={actualizarPeriodo}
              onChange={(e) => setActualizarPeriodo(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-teal-600"
            />
            <span className="text-slate-700 dark:text-slate-200">
              Actualizar <code className="font-mono text-[11px]">Calculos_Cortes!$B$2</code> de{' '}
              <strong>{periodoCierre}</strong> a <strong>{periodoSiguiente}</strong> (preserva todas las fórmulas{' '}
              <code className="font-mono text-[11px]">SUMIFS</code>).
            </span>
          </label>
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={crearCarpetaDrive}
              onChange={(e) => setCrearCarpetaDrive(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-teal-600"
            />
            <span className="text-slate-700 dark:text-slate-200 inline-flex items-center gap-1">
              <FolderPlus className="h-3.5 w-3.5 text-sky-600 shrink-0" />
              Crear carpeta <strong>Estados de Cuenta / {periodoSiguiente}</strong> en Google Drive (sin tocar meses previos).
            </span>
          </label>
        </div>

        {resultMsg && (
          <div
            className={`mb-4 rounded-xl border p-3 text-xs font-semibold flex flex-wrap items-center justify-between gap-2 ${
              resultMsg.ok
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
                : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {resultMsg.text}
            </span>
            {resultMsg.folderUrl && (
              <a
                href={resultMsg.folderUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 underline font-bold"
              >
                Abrir carpeta en Drive <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        )}

        {!confirmOpen ? (
          <button
            type="button"
            disabled={running}
            onClick={() => setConfirmOpen(true)}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-700 to-sky-600 hover:from-teal-600 hover:to-sky-500 disabled:opacity-50 py-3 px-4 text-sm font-extrabold text-white shadow-sm cursor-pointer"
          >
            <CalendarCheck2 className="h-4 w-4" />
            <span>
              Cerrar {periodoCierre} <ArrowRight className="inline h-4 w-4 mx-0.5" /> Abrir {periodoSiguiente}
            </span>
          </button>
        ) : (
          <div className="rounded-xl border border-teal-300 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/40 p-3.5 space-y-2.5 text-xs">
            <p className="font-bold text-teal-900 dark:text-teal-100">
              ¿Confirmas guardar la foto de cierre de <strong>{periodoCierre}</strong> y pasar el periodo activo a{' '}
              <strong>{periodoSiguiente}</strong>?
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={running}
                onClick={() => void handleConfirmClose()}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-teal-700 hover:bg-teal-600 disabled:opacity-50 py-2 font-extrabold text-white cursor-pointer"
              >
                {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                {running ? 'Ejecutando cierre...' : 'Sí, ejecutar cierre'}
              </button>
              <button
                type="button"
                disabled={running}
                onClick={() => setConfirmOpen(false)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 py-2 font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="Historial de Cierres Mensuales"
        subtitle="Compara mes a mes cómo baja tu deuda total y cómo crece tu patrimonio"
        right={<History className="h-4 w-4 text-teal-600" />}
      >
        {mergedHistory.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500">
            Aún no hay cierres guardados. Cuando ejecutes el cierre de <strong>{periodoCierre}</strong> aparecerá aquí tu primer registro histórico.
          </div>
        ) : (
          <div className="overflow-x-auto -mx-2 px-2">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-2 pr-2 font-bold">Mes</th>
                  <th className="py-2 px-2 text-right font-bold">Tarjetas</th>
                  <th className="py-2 px-2 text-right font-bold">Deuda Total</th>
                  <th className="py-2 px-2 text-right font-bold">Saldo MSI</th>
                  <th className="py-2 px-2 text-right font-bold">Uso %</th>
                  <th className="py-2 pl-2 text-right font-bold">PPR + Finsus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {mergedHistory.map((h, idx) => {
                  const prev = mergedHistory[idx + 1];
                  const delta = prev ? h.deudaTotal - prev.deudaTotal : null;
                  return (
                    <tr key={h.periodo}>
                      <td className="py-2 pr-2 font-extrabold text-slate-900 dark:text-white whitespace-nowrap">
                        {fmtPeriodoCorto(h.periodo)} ({h.periodo})
                      </td>
                      <td className="py-2 px-2 text-right tabular-nums text-slate-600 dark:text-slate-300">
                        {h.tarjetasActivas}
                      </td>
                      <td className="py-2 px-2 text-right font-bold tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                        {fmtMXN(h.deudaTotal)}
                        {delta !== null && (
                          <span
                            className={`ml-1.5 text-[10.5px] font-extrabold ${
                              delta <= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'
                            }`}
                          >
                            ({delta <= 0 ? '−' : '+'}
                            {fmtMXN(Math.abs(delta))})
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-2 text-right tabular-nums text-orange-600 dark:text-orange-400">
                        {fmtMXN(h.saldoMSI)}
                      </td>
                      <td className="py-2 px-2 text-right tabular-nums text-slate-600 dark:text-slate-300">
                        {h.utilizacionPct}%
                      </td>
                      <td className="py-2 pl-2 text-right font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                        {fmtMXN(h.futuroProteccion)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
