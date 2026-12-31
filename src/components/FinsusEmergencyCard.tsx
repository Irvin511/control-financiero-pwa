import { useMemo, useState } from 'react';
import { CheckCircle2, Loader2, PiggyBank, ShieldCheck } from 'lucide-react';
import type { DashboardData, TicketPayload } from '../types/finance';
import { fmtMXN, hoyLocalISO } from '../utils/format';
import { Badge, ProgressBar, SectionCard } from './ui/Primitives';
import { BankLogo } from './ui/BankLogo';

const META_EMERGENCIA = 30000;
const QUICK_AMOUNTS = [100, 200, 500, 1500];

interface FinsusEmergencyCardProps {
  data: DashboardData;
  onRegisterTransfer: (payload: TicketPayload) => Promise<{ ok: boolean; message: string }>;
}

export function FinsusEmergencyCard({ data, onRegisterTransfer }: FinsusEmergencyCardProps) {
  const [montoAporte, setMontoAporte] = useState<string>('100');
  const [saving, setSaving] = useState<boolean>(false);
  const [notice, setNotice] = useState<string | null>(null);

  const stats = useMemo(() => {
    const finsusActual = Number(data.kpis?.finsusTotal) || 0;
    const pctMeta = Math.min(100, (finsusActual / META_EMERGENCIA) * 100);
    const faltante = Math.max(0, META_EMERGENCIA - finsusActual);
    const parsedMonto = Math.max(0, parseFloat(montoAporte) || 0);
    return { finsusActual, pctMeta, faltante, parsedMonto };
  }, [data.kpis?.finsusTotal, montoAporte]);

  const handleRegisterFinsus = async () => {
    if (stats.parsedMonto <= 0) return;
    setSaving(true);
    setNotice(null);
    try {
      const res = await onRegisterTransfer({
        ambito: 'Personal',
        fecha: hoyLocalISO(),
        tarjeta: 'Efectivo / Débito',
        concepto: `Ahorro Finsus (${fmtMXN(stats.parsedMonto)})`,
        categoria: 'Inversión Finsus (SOFIPO)',
        cajita: 'Futuro y Protección',
        monto: stats.parsedMonto,
        tipoPago: 'Transferencia',
        plazo: 1,
        notas: 'Aportación directa a Finsus / Fondo de Emergencia',
      });
      setNotice(res.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SectionCard
      title="Fondo de Emergencia + Aportación Rápida a Finsus"
      subtitle="Sirve para registrar cada vez que pasas dinero de tu banco a Finsus (ej. $100 diarios o $1,500 por quincena) y ver crecer tu colchón"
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
            <span className="font-semibold">Disponible 24/7</span>
          </div>
        </div>

        {/* Botones rápidos en pesos ($100, $200, $500, $1,500 + monto libre) */}
        <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/50 dark:bg-indigo-950/25 p-3.5 space-y-3">
          <div>
            <div className="text-xs font-extrabold text-[#0a2540] dark:text-white">
              Registrar ahorro enviado a Finsus (en pesos)
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-400">
              Elige un monto rápido o escribe el que transferiste; se descuenta de tu banco y suma directo a Finsus en tu Sheet.
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_AMOUNTS.map((val) => {
              const active = stats.parsedMonto === val;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => setMontoAporte(String(val))}
                  className={`rounded-xl px-3 py-1.5 text-xs font-extrabold tabular-nums transition cursor-pointer ${
                    active
                      ? 'bg-gradient-to-r from-[#635bff] to-[#3b82f6] text-white shadow-xs'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#635bff]'
                  }`}
                >
                  ${val.toLocaleString('es-MX')}
                </button>
              );
            })}
            <div className="flex items-center gap-1 ml-auto">
              <span className="text-xs font-bold text-slate-500">Otro: $</span>
              <input
                type="number"
                inputMode="decimal"
                min={1}
                step={50}
                value={montoAporte}
                onChange={(e) => setMontoAporte(e.target.value)}
                aria-label="Monto personalizado a Finsus"
                className="w-24 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-extrabold tabular-nums text-[#0a2540] dark:text-white focus:border-[#635bff] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
            <div>
              <div className="text-[11px] text-slate-500">Monto a registrar hoy en Finsus:</div>
              <div className="text-lg font-extrabold tabular-nums text-[#635bff] dark:text-indigo-300">
                {fmtMXN(stats.parsedMonto)}
              </div>
            </div>
            <button
              type="button"
              disabled={saving || stats.parsedMonto <= 0}
              onClick={() => void handleRegisterFinsus()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#635bff] to-[#3b82f6] hover:opacity-90 disabled:opacity-50 px-4 py-2.5 text-xs font-extrabold text-white shadow-xs transition cursor-pointer"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <PiggyBank className="h-4 w-4" />}
              {saving ? 'Registrando...' : `Ya transferí ${fmtMXN(stats.parsedMonto)}`}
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
