import { useEffect, useMemo, useState } from 'react';
import { Calculator, Clock, CheckCircle2, Trash2, Sparkles } from 'lucide-react';
import type { DashboardData } from '../types/finance';
import { fmtMXN, NOMINA_PROMEDIO_MENSUAL } from '../utils/format';
import { Badge, SectionCard } from './ui/Primitives';

interface WishlistItem {
  id: string;
  nombre: string;
  monto: number;
  createdAt: string; // ISO
  status: 'waiting' | 'discarded';
}

const STORAGE_KEY = 'cf_irvin_wishlist_7d_v1';

function loadWishlist(): WishlistItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function MsiSimulatorWishlistCard({ data }: { data: DashboardData }) {
  const [nombre, setNombre] = useState('');
  const [montoStr, setMontoStr] = useState('5000');
  const [meses, setMeses] = useState(6);
  const [wishlist, setWishlist] = useState<WishlistItem[]>(() => loadWishlist());
  const [nowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(wishlist));
    } catch {
      // ignore storage quota
    }
  }, [wishlist]);

  const sim = useMemo(() => {
    const monto = Math.max(0, Number(montoStr) || 0);
    const cuota = meses > 0 ? monto / meses : monto;
    const nextMsi = Number(data.msiMensual?.[1]?.monto ?? data.msiMensual?.[0]?.monto ?? 0);
    const ingreso = Number(data.kpis?.ingresoNeto) || NOMINA_PROMEDIO_MENSUAL;
    const nuevoMsi = nextMsi + cuota;
    const pctAntes = ingreso > 0 ? (nextMsi / ingreso) * 100 : 0;
    const pctDespues = ingreso > 0 ? (nuevoMsi / ingreso) * 100 : 0;
    const superaTecho = pctDespues > 30;
    const enAlerta = pctDespues > 22;
    return { monto, cuota, nextMsi, nuevoMsi, pctAntes, pctDespues, superaTecho, enAlerta };
  }, [montoStr, meses, data.msiMensual, data.kpis?.ingresoNeto]);

  const totalAhorrado = useMemo(
    () => wishlist.filter((w) => w.status === 'discarded').reduce((s, w) => s + w.monto, 0),
    [wishlist]
  );

  const addToWishlist = () => {
    const cleanName = nombre.trim() || 'Compra por evaluar';
    if (sim.monto <= 0) return;
    setWishlist((prev) => [
      {
        id: `wl-${Date.now()}`,
        nombre: cleanName,
        monto: sim.monto,
        createdAt: new Date().toISOString(),
        status: 'waiting',
      },
      ...prev,
    ]);
    setNombre('');
  };

  const markDiscarded = (id: string) => {
    setWishlist((prev) => prev.map((w) => (w.id === id ? { ...w, status: 'discarded' } : w)));
  };

  const removeItem = (id: string) => {
    setWishlist((prev) => prev.filter((w) => w.id !== id));
  };

  return (
    <SectionCard
      title='Simulador "¿Contado o MSI?" y Lista de Espera 7 Días'
      subtitle="Mide el impacto en tu techo MSI antes de comprar y enfría compras impulsivas"
      right={
        totalAhorrado > 0 ? (
          <Badge variant="ok" className="tabular-nums">
            <Sparkles className="h-3 w-3" />
            Ahorrado: {fmtMXN(totalAhorrado)}
          </Badge>
        ) : (
          <Badge variant="info">
            <Calculator className="h-3 w-3" />
            Freno inteligente
          </Badge>
        )
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Simulador */}
        <div className="space-y-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <label className="space-y-1 sm:col-span-2">
              <span className="text-[11px] font-bold text-slate-500">¿Qué quieres comprar?</span>
              <input
                type="text"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Ej. Audífonos, monitor, vuelo..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-[#0a2540] dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-bold text-slate-500">Monto total (MXN)</span>
              <input
                type="number"
                min={0}
                step={100}
                value={montoStr}
                onChange={(e) => setMontoStr(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold tabular-nums text-[#0a2540] dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-bold text-slate-500">Plazo MSI</span>
              <select
                value={meses}
                onChange={(e) => setMeses(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold text-[#0a2540] dark:text-white"
              >
                {[3, 6, 9, 12, 18].map((m) => (
                  <option key={m} value={m}>
                    {m} MSI
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Cuota mensual nueva:</span>
              <strong className="tabular-nums text-[#0a2540] dark:text-white">
                {fmtMXN(sim.cuota)}/mes × {meses}m
              </strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">MSI del próximo mes pasarían a:</span>
              <strong className="tabular-nums text-[#635bff] dark:text-indigo-300">
                {fmtMXN(sim.nuevoMsi)} ({sim.pctDespues.toFixed(1)}% ingreso)
              </strong>
            </div>
            <div
              className={`pt-1.5 border-t border-slate-100 dark:border-slate-800 text-[11.5px] font-bold ${
                sim.superaTecho
                  ? 'text-rose-600 dark:text-rose-400'
                  : sim.enAlerta
                  ? 'text-amber-700 dark:text-amber-300'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {sim.superaTecho
                ? 'Supera tu techo del 30% en MSI. Mejor enfríala 7 días o págala de contado.'
                : sim.enAlerta
                ? 'Zona amarilla (>22% de tu ingreso en MSI). Vale la pena enfriarla 7 días.'
                : 'Entra holgada dentro de tu techo MSI sin apretar tu liquidez.'}
            </div>
          </div>

          <button
            type="button"
            onClick={addToWishlist}
            className="w-full py-2.5 rounded-xl bg-[#635bff] hover:bg-[#534bf0] text-white text-xs font-extrabold transition cursor-pointer flex items-center justify-center gap-1.5"
          >
            <Clock className="h-3.5 w-3.5" />
            Enfriar 7 días (Guardar en Lista de Espera)
          </button>
        </div>

        {/* Lista de espera 7 días */}
        <div className="space-y-2.5">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
            Lista de Espera (Regla de los 7 Días)
          </div>
          {wishlist.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-5 text-center text-xs text-slate-500">
              Guarda aquí cualquier compra no planeada. Si pasan 7 días y ya no la quieres, márcala como descartada y suma ese ahorro.
            </div>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
              {wishlist.map((w) => {
                const elapsedDays = Math.floor((nowMs - new Date(w.createdAt).getTime()) / 86400000);
                const daysLeft = Math.max(0, 7 - elapsedDays);
                const isDiscarded = w.status === 'discarded';
                return (
                  <div
                    key={w.id}
                    className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-950/50 p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className={`text-xs font-extrabold text-[#0a2540] dark:text-white truncate ${isDiscarded ? 'line-through opacity-60' : ''}`}>
                        {w.nombre}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {fmtMXN(w.monto)} ·{' '}
                        {isDiscarded
                          ? 'Descartada (¡ahorro!)'
                          : daysLeft === 0
                          ? 'Ya pasaron 7 días — decide hoy'
                          : `Faltan ${daysLeft} día(s) de enfriamiento`}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {!isDiscarded ? (
                        <button
                          type="button"
                          onClick={() => markDiscarded(w.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold cursor-pointer"
                        >
                          Ya no la quiero
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-600">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Ahorrado
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => removeItem(w.id)}
                        aria-label="Eliminar"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 transition cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </SectionCard>
  );
}
