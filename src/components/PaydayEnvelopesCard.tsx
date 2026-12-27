import { useMemo, useState } from 'react';
import { CheckCircle2, Coins, CreditCard, Wallet } from 'lucide-react';
import type { PrefillPago, RecordatorioPago } from '../types/finance';
import { fmtFechaLargaEs, fmtMXN } from '../utils/format';
import { Badge, SectionCard } from './ui/Primitives';
import { BankLogo } from './ui/BankLogo';

const STORAGE_KEY = 'cf_irvin_envelopes_v1';

function loadSetAside(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function saveSetAside(map: Record<string, boolean>) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignorar cuota llena
  }
}

function nextQuincenaLabel(offset: 0 | 1): string {
  const now = new Date();
  const d = now.getDate();
  const y = now.getFullYear();
  const m = now.getMonth();
  const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  if (offset === 0) {
    if (d <= 15) return `Quincena 15-${months[m]}`;
    const lastDay = new Date(y, m + 1, 0).getDate();
    return `Quincena ${Math.min(30, lastDay)}-${months[m]}`;
  }
  if (d <= 15) {
    const lastDay = new Date(y, m + 1, 0).getDate();
    return `Quincena ${Math.min(30, lastDay)}-${months[m]}`;
  }
  const nextM = (m + 1) % 12;
  return `Quincena 15-${months[nextM]}`;
}

interface PaydayEnvelopesCardProps {
  recordatorios: RecordatorioPago[];
  onQuickPay: (prefill: PrefillPago) => void;
}

export function PaydayEnvelopesCard({ recordatorios, onQuickPay }: PaydayEnvelopesCardProps) {
  const [apartados, setApartados] = useState<Record<string, boolean>>(() => loadSetAside());

  const toggleApartado = (key: string) => {
    setApartados((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      saveSetAside(next);
      return next;
    });
  };

  const { sobreActual, sobreSiguiente, chiquitos } = useMemo(() => {
    const pendientes = recordatorios.filter((r) => r.montoCorte > 0);
    const actual = pendientes.filter((r) => r.diasRestantes <= 14);
    const siguiente = pendientes.filter((r) => r.diasRestantes > 14 && r.diasRestantes <= 35);
    const small = pendientes
      .filter((r) => r.montoCorte < 2000)
      .sort((a, b) => a.diasRestantes - b.diasRestantes);
    return { sobreActual: actual, sobreSiguiente: siguiente, chiquitos: small };
  }, [recordatorios]);

  const totalActual = sobreActual.reduce((s, r) => s + r.montoCorte, 0);
  const totalSiguiente = sobreSiguiente.reduce((s, r) => s + r.montoCorte, 0);
  const totalChiquitos = chiquitos.reduce((s, r) => s + r.montoCorte, 0);

  if (sobreActual.length === 0 && sobreSiguiente.length === 0 && chiquitos.length === 0) {
    return null;
  }

  const labelQ1 = nextQuincenaLabel(0);
  const labelQ2 = nextQuincenaLabel(1);

  return (
    <div className="space-y-4">
      {/* A. Sobres de Pago por Quincena */}
      <SectionCard
        title="Sobres de Pago por Quincena"
        subtitle="Aparta el monto exacto en cuanto caiga tu quincena para no pagar un solo peso de intereses"
        right={<Wallet className="h-4 w-4 text-[#635bff]" />}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {[
            { id: `q1-${labelQ1}`, title: labelQ1, windowTxt: 'Pagos en los próximos 14 días', items: sobreActual, total: totalActual },
            { id: `q2-${labelQ2}`, title: labelQ2, windowTxt: 'Pagos de 15 a 35 días', items: sobreSiguiente, total: totalSiguiente },
          ].map((sobre) => {
            const done = Boolean(apartados[sobre.id]);
            return (
              <div
                key={sobre.id}
                className={`rounded-2xl border p-3.5 transition ${
                  done
                    ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold text-[#0a2540] dark:text-white">
                        {sobre.title}
                      </span>
                      {done && <Badge variant="ok">Apartado</Badge>}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{sobre.windowTxt}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-base font-extrabold tabular-nums text-[#0a2540] dark:text-white">
                      {fmtMXN(sobre.total)}
                    </div>
                    <div className="text-[10.5px] text-slate-500">{sobre.items.length} tarjeta(s)</div>
                  </div>
                </div>

                {sobre.items.length > 0 ? (
                  <div className="mt-2.5 space-y-1.5 border-t border-slate-200/70 dark:border-slate-800 pt-2">
                    {sobre.items.map((r) => (
                      <div key={r.tarjeta} className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <BankLogo tarjeta={r.tarjeta} size="xs" />
                          <span className="truncate font-semibold text-slate-700 dark:text-slate-200">
                            {r.tarjeta}
                          </span>
                        </span>
                        <span className="shrink-0 font-bold tabular-nums text-[#0a2540] dark:text-white">
                          {fmtMXN(r.montoCorte)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mt-2 text-xs text-slate-500">Sin pagos programados en esta ventana.</div>
                )}

                {sobre.total > 0 && (
                  <label className="mt-3 flex items-center gap-2 rounded-xl bg-white/90 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 px-3 py-2 text-xs font-bold text-[#0a2540] dark:text-slate-100 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={done}
                      onChange={() => toggleApartado(sobre.id)}
                      className="h-4 w-4 accent-emerald-600 cursor-pointer"
                    />
                    <CheckCircle2 className={`h-3.5 w-3.5 ${done ? 'text-emerald-600' : 'text-slate-400'}`} />
                    <span>{done ? '¡Ya lo aparté en mi cuenta!' : 'Marcar «Ya lo aparté»'}</span>
                  </label>
                )}
              </div>
            );
          })}
        </div>
      </SectionCard>

      {/* B. Pagar los chiquitos (< $2,000) */}
      {chiquitos.length > 0 && (
        <SectionCard
          title="Pagar los chiquitos (< $2,000)"
          subtitle="Los saldos pequeños son los que más se olvidan y una comisión tardía cuesta más que la deuda"
          right={
            <Badge variant="warn" className="tabular-nums">
              <Coins className="h-3 w-3" />
              {chiquitos.length} · {fmtMXN(totalChiquitos)}
            </Badge>
          }
        >
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {chiquitos.map((r) => (
              <div key={r.tarjeta} className="py-2.5 flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <BankLogo tarjeta={r.tarjeta} size="sm" />
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-[#0a2540] dark:text-white truncate">
                      {r.tarjeta}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Límite: {fmtFechaLargaEs(r.fechaLimiteISO)}
                    </div>
                  </div>
                </div>
                <div className="shrink-0 flex items-center gap-2">
                  <span className="text-sm font-extrabold tabular-nums text-[#0a2540] dark:text-white">
                    {fmtMXN(r.montoCorte)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onQuickPay({
                        tarjeta: r.tarjeta,
                        monto: r.montoCorte,
                        periodo: r.periodoCorte,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#635bff] to-[#3b82f6] hover:opacity-90 px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                  >
                    <CreditCard className="h-3 w-3" />
                    Pagar
                  </button>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      )}
    </div>
  );
}
