import { useMemo, useState } from 'react';
import { CreditCard, Pencil, Receipt, Search, X } from 'lucide-react';
import type { DashboardData, MovimientoContado } from '../types/finance';
import { fmtMXN } from '../utils/format';
import { Badge } from './ui/Primitives';
import { BankLogo } from './ui/BankLogo';

interface GlobalSearchModalProps {
  data: DashboardData;
  onClose: () => void;
  onEditTicket: (ticket: MovimientoContado) => void;
}

type SearchScope = 'all' | 'contado' | 'msi' | 'devolucion';

export function GlobalSearchModal({ data, onClose, onEditTicket }: GlobalSearchModalProps) {
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<SearchScope>('all');
  const [cardFilter, setCardFilter] = useState<string>('ALL');

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const movs = (data.movimientosContado || []).filter((m) => {
      if (scope === 'msi') return false;
      if (scope === 'devolucion' && m.monto >= 0) return false;
      if (scope === 'contado' && m.monto < 0) return false;
      if (cardFilter !== 'ALL' && m.tarjeta !== cardFilter) return false;
      if (!q) return true;
      return (
        (m.concepto || '').toLowerCase().includes(q) ||
        (m.tarjeta || '').toLowerCase().includes(q) ||
        (m.categoria || '').toLowerCase().includes(q) ||
        (m.fecha || '').toLowerCase().includes(q) ||
        String(m.monto).includes(q)
      );
    });

    const msi = (data.bolaDeNieve || []).filter((b) => {
      if (scope === 'contado' || scope === 'devolucion') return false;
      if (cardFilter !== 'ALL' && b.tarjeta !== cardFilter) return false;
      if (!q) return true;
      return (
        (b.concepto || '').toLowerCase().includes(q) ||
        (b.tarjeta || '').toLowerCase().includes(q) ||
        (b.fin || '').toLowerCase().includes(q) ||
        String(b.saldo).includes(q) ||
        String(b.pagoMensual).includes(q)
      );
    });

    const totalContado = movs.reduce((s, m) => s + (Number(m.monto) || 0), 0);
    const totalMsi = msi.reduce((s, b) => s + (Number(b.saldo) || 0), 0);

    return { movs: movs.slice(0, 40), movsCount: movs.length, msi: msi.slice(0, 30), msiCount: msi.length, totalContado, totalMsi };
  }, [cardFilter, data.bolaDeNieve, data.movimientosContado, query, scope]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-6 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-3xl bg-white dark:bg-slate-900 border border-[#0a2540]/10 dark:border-slate-800 shadow-2xl overflow-hidden mt-4 sm:mt-8"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header buscador */}
        <div className="p-4 border-b border-slate-200/80 dark:border-slate-800 space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#635bff]" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar comercio, tarjeta, categoría, fecha o monto..."
                className="w-full rounded-2xl border border-indigo-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-10 pr-3 py-2.5 text-sm font-medium text-[#0a2540] dark:text-white focus:border-[#635bff] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar buscador"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: 'all', label: 'Todo' },
                  { id: 'contado', label: 'Contado' },
                  { id: 'msi', label: 'MSI' },
                  { id: 'devolucion', label: 'Devoluciones' },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setScope(s.id)}
                  className={`rounded-xl px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                    scope === s.id
                      ? 'bg-gradient-to-r from-[#635bff] to-[#3b82f6] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <select
              value={cardFilter}
              onChange={(e) => setCardFilter(e.target.value)}
              className="ml-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-[11px] font-bold text-slate-700 dark:text-slate-200"
            >
              <option value="ALL">Todas las tarjetas</option>
              {(data.tarjetas || []).map((t) => (
                <option key={t.nombre} value={t.nombre}>
                  {t.nombre}
                </option>
              ))}
              <option value="Efectivo / Débito">Efectivo / Débito</option>
              <option value="Sí Vale (Vales)">Sí Vale (Vales)</option>
            </select>
          </div>
        </div>

        {/* Resultados */}
        <div className="max-h-[65vh] overflow-y-auto p-4 space-y-4">
          {results.movsCount === 0 && results.msiCount === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              No se encontraron movimientos con «{query}». Prueba con otro comercio, monto o quita el filtro de tarjeta.
            </div>
          ) : (
            <>
              {results.movsCount > 0 && (
                <div>
                  <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-sky-700 dark:text-sky-300 mb-2">
                    <span className="inline-flex items-center gap-1.5">
                      <Receipt className="h-3.5 w-3.5" />
                      Contado / Directos ({results.movsCount})
                    </span>
                    <span className="tabular-nums">{fmtMXN(results.totalContado)}</span>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {results.movs.map((m, idx) => (
                      <div key={m.id || `${m.fecha}-${idx}`} className="py-2 flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <BankLogo tarjeta={m.tarjeta} size="xs" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#0a2540] dark:text-white truncate">
                              {m.concepto}
                            </div>
                            <div className="text-[10.5px] text-slate-500 truncate">
                              {m.fecha} · {m.tarjeta} · {m.categoria}
                            </div>
                          </div>
                        </div>
                        <div className="shrink-0 flex items-center gap-2">
                          <span
                            className={`text-xs font-extrabold tabular-nums ${
                              m.monto < 0 ? 'text-emerald-600' : 'text-[#0a2540] dark:text-white'
                            }`}
                          >
                            {fmtMXN(m.monto)}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onEditTicket(m);
                            }}
                            title="Editar o eliminar ticket"
                            className="rounded-lg p-1.5 text-slate-400 hover:text-[#635bff] hover:bg-indigo-50 dark:hover:bg-indigo-950/50 cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {results.msiCount > 0 && (
                <div>
                  <div className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-[#635bff] dark:text-indigo-300 mb-2">
                    <span className="inline-flex items-center gap-1.5">
                      <CreditCard className="h-3.5 w-3.5" />
                      Meses Sin Intereses Activos ({results.msiCount})
                    </span>
                    <span className="tabular-nums">Saldo {fmtMXN(results.totalMsi)}</span>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {results.msi.map((b, idx) => (
                      <div key={`${b.concepto}-${idx}`} className="py-2 flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <BankLogo tarjeta={b.tarjeta} size="xs" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#0a2540] dark:text-white truncate">
                              {b.concepto}
                            </div>
                            <div className="text-[10.5px] text-slate-500 truncate">
                              {b.tarjeta} · {b.cuotas}/{b.plazoTotal} cuotas · Fin {b.fin}
                            </div>
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="text-xs font-extrabold tabular-nums text-[#635bff] dark:text-indigo-300">
                            {fmtMXN(b.saldo)}
                          </div>
                          <Badge variant="slate" className="tabular-nums text-[9.5px]">
                            {fmtMXN(b.pagoMensual)}/mes
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
