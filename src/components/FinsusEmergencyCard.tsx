import { useMemo, useState } from 'react';
import { CheckCircle2, Loader2, PiggyBank, ShieldCheck } from 'lucide-react';
import type { DashboardData, TicketPayload } from '../types/finance';
import { fmtMXN, hoyLocalISO, periodoActualYYYYMM } from '../utils/format';
import { Badge, ProgressBar, SectionCard } from './ui/Primitives';
import { BankLogo } from './ui/BankLogo';

const META_EMERGENCIA = 30000;

interface FinsusEmergencyCardProps {
  data: DashboardData;
  onRegisterTransfer: (payload: TicketPayload) => Promise<{ ok: boolean; message: string }>;
}

export function FinsusEmergencyCard({ data, onRegisterTransfer }: FinsusEmergencyCardProps) {
  const [pctRatchet, setPctRatchet] = useState<number>(50);
  const [saving, setSaving] = useState<boolean>(false);
  const [notice, setNotice] = useState<string | null>(null);

  const stats = useMemo(() => {
    const finsusActual = Number(data.kpis?.finsusTotal) || 0;
    const pctMeta = Math.min(100, (finsusActual / META_EMERGENCIA) * 100);
    const faltante = Math.max(0, META_EMERGENCIA - finsusActual);

    // Calcular flujo MSI que se libera este mes (o próximo mes con liberación)
    const perActual = periodoActualYYYYMM();
    const list = data.bolaDeNieve || [];
    const byMonth = new Map<string, number>();
    list.forEach((item) => {
      const fin = (item.fin || '').trim();
      if (!/^\d{4}-\d{2}$/.test(fin)) return;
      byMonth.set(fin, (byMonth.get(fin) || 0) + (Number(item.pagoMensual) || 0));
    });
    const sorted = Array.from(byMonth.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    const activeEntry = sorted.find(([m]) => m >= perActual) || sorted[0];
    const liberadoMes = activeEntry ? Math.round(activeEntry[1] * 100) / 100 : 1005.33;
    const mesRef = activeEntry ? activeEntry[0] : perActual;
    const aporteSugerido = Math.round(((liberadoMes * pctRatchet) / 100) * 100) / 100;

    return { finsusActual, pctMeta, faltante, liberadoMes, mesRef, aporteSugerido };
  }, [data.bolaDeNieve, data.kpis?.finsusTotal, pctRatchet]);

  const handleRegisterFinsus = async () => {
    if (stats.aporteSugerido <= 0) return;
    setSaving(true);
    setNotice(null);
    try {
      const res = await onRegisterTransfer({
        ambito: 'Personal',
        fecha: hoyLocalISO(),
        tarjeta: 'Efectivo / Débito',
        concepto: `Transferencia Finsus (${pctRatchet}% MSI liberado ${stats.mesRef})`,
        categoria: 'Inversión Finsus (SOFIPO)',
        cajita: 'Futuro y Protección',
        monto: stats.aporteSugerido,
        tipoPago: 'Transferencia',
        plazo: 1,
        notas: 'Efecto Trinquete hacia Fondo de Emergencia ($30,000)',
      });
      setNotice(res.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SectionCard
      title="Fondo de Emergencia + Aportación Finsus"
      subtitle="Meta líquida: 3 meses de gastos fijos sin MSI ($30,000) usando el 50% de lo liberado en MSI"
      right={<BankLogo tarjeta="Finsus" size="sm" />}
    >
      <div className="space-y-4">
        {/* Progreso Fondo de Emergencia */}
        <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/25 p-3.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-900 dark:text-emerald-200">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Avance en Finsus: {fmtMXN(stats.finsusActual)} de {fmtMXN(META_EMERGENCIA)}
            </span>
            <Badge variant={stats.pctMeta >= 100 ? 'ok' : 'info'} className="tabular-nums">
              {stats.pctMeta.toFixed(1)}%
            </Badge>
          </div>
          <ProgressBar
            pct={stats.pctMeta}
            heightClass="h-3"
            colorClass="bg-gradient-to-r from-[#0e9f6e] to-[#00d4ff]"
          />
          <div className="mt-1.5 flex justify-between text-[11px] text-slate-600 dark:text-slate-400">
            <span>
              {stats.faltante > 0
                ? `Te faltan ${fmtMXN(stats.faltante)} para tu colchón de 3 meses`
                : '¡Meta de Fondo de Emergencia alcanzada!'}
            </span>
            <span className="font-semibold">Disponible 24/7 (sin penalización)</span>
          </div>
        </div>

        {/* Efecto Trinquete */}
        <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/50 dark:bg-indigo-950/25 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-extrabold text-[#0a2540] dark:text-white">
                Meta de transferencia del mes ({stats.mesRef})
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400">
                MSI que se liberan: <strong className="tabular-nums">{fmtMXN(stats.liberadoMes)}/mes</strong>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {[30, 50, 70].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPctRatchet(p)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition cursor-pointer ${
                    pctRatchet === p
                      ? 'bg-[#635bff] text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {p}%
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
            <div>
              <div className="text-[11px] text-slate-500">Transferir a Finsus el día de quincena:</div>
              <div className="text-lg font-extrabold tabular-nums text-[#635bff] dark:text-indigo-300">
                {fmtMXN(stats.aporteSugerido)}
              </div>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleRegisterFinsus()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#635bff] to-[#3b82f6] hover:opacity-90 disabled:opacity-50 px-4 py-2.5 text-xs font-extrabold text-white shadow-xs transition cursor-pointer"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <PiggyBank className="h-4 w-4" />}
              {saving ? 'Registrando...' : `Ya transferí ${fmtMXN(stats.aporteSugerido)}`}
            </button>
          </div>

          {notice && (
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}
        </div>
      </div>
    </SectionCard>
  );
}
