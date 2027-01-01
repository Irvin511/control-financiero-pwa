import { useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, Sparkles, AlertCircle } from 'lucide-react';
import type { DashboardData } from '../types/finance';
import { Badge, SectionCard } from './ui/Primitives';
import { BankLogo } from './ui/BankLogo';

interface BestCardTodayCardProps {
  data: DashboardData;
  onSelectCard?: (cardName: string) => void;
}

function getGraceDays(corte: number, limiteDay: number | null): number {
  if (limiteDay && limiteDay >= 1 && limiteDay <= 31) {
    let g = limiteDay - corte;
    if (g <= 0) g += 30;
    if (g >= 10 && g <= 25) return g;
  }
  return 20;
}

function parseDayFromISO(iso?: string): number | null {
  if (!iso || iso.length < 10) return null;
  const d = Number(iso.slice(8, 10));
  return Number.isFinite(d) && d >= 1 && d <= 31 ? d : null;
}

export function BestCardTodayCard({ data, onSelectCard }: BestCardTodayCardProps) {
  const [today] = useState<Date>(() => new Date());
  const currentDay = today.getDate();

  const ranked = useMemo(() => {
    const recMap = new Map<string, number>();
    (data.recordatorios || []).forEach((r) => {
      const lim = parseDayFromISO(r.fechaLimiteISO);
      if (lim) recMap.set(r.tarjeta, lim);
    });

    return (data.tarjetas || [])
      .filter((t) => Number(t.corte) >= 1 && Number(t.corte) <= 31)
      .map((t) => {
        const corte = Number(t.corte);
        const limDay = recMap.get(t.nombre) ?? null;
        const grace = getGraceDays(corte, limDay);
        // Días hasta el próximo corte (si hoy === corte o acaba de pasar, entra al siguiente ciclo)
        let daysUntilCut = corte - currentDay;
        if (daysUntilCut <= 0) daysUntilCut += 30;
        const totalDays = daysUntilCut + grace;
        const limDisplay = limDay ?? (((corte + grace - 1) % 30) + 1);
        return {
          nombre: t.nombre,
          corte,
          limDisplay,
          daysUntilCut,
          totalDays,
          utilPct: t.limite > 0 ? (t.total / t.limite) * 100 : 0,
        };
      })
      .sort((a, b) => b.totalDays - a.totalDays);
  }, [data.tarjetas, data.recordatorios, currentDay]);

  if (ranked.length === 0) return null;

  const winner = ranked[0];
  const top3 = ranked.slice(0, 3);
  const avoid = ranked.slice(-2).reverse();

  return (
    <SectionCard
      title="¿Qué tarjeta conviene usar hoy?"
      subtitle={`Hack de fecha de corte · Hoy es día ${currentDay}: maximiza tus días sin intereses`}
      right={
        <Badge variant="ok">
          <Sparkles className="h-3 w-3" />
          Hasta ~{winner.totalDays}d gratis
        </Badge>
      }
    >
      <div className="space-y-3">
        {/* Ganadora de hoy */}
        <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-gradient-to-r from-emerald-50/80 via-teal-50/50 to-white dark:from-emerald-950/35 dark:via-teal-950/20 dark:to-slate-900 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BankLogo tarjeta={winner.nombre} size="md" />
            <div className="min-w-0">
              <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3" />
                Mejor opción hoy
              </div>
              <div className="text-sm font-extrabold text-[#0a2540] dark:text-white truncate">
                {winner.nombre}
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-300">
                Corte día {winner.corte} · Límite aprox. día {winner.limDisplay} ·{' '}
                <strong className="text-emerald-700 dark:text-emerald-300">~{winner.totalDays} días</strong> antes de pagar
              </div>
            </div>
          </div>
          {onSelectCard && (
            <button
              type="button"
              onClick={() => onSelectCard(winner.nombre)}
              className="px-3 py-1.5 rounded-xl bg-[#635bff] hover:bg-[#534bf0] text-white text-xs font-bold shadow-xs transition cursor-pointer shrink-0"
            >
              Usar en ticket
            </button>
          )}
        </div>

        {/* Top 3 vs Evitar hoy */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          <div className="space-y-1.5">
            <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
              <CalendarClock className="h-3 w-3" />
              Top 3 con más plazo hoy
            </div>
            {top3.map((c, idx) => (
              <button
                key={c.nombre}
                type="button"
                onClick={() => onSelectCard?.(c.nombre)}
                className="w-full text-left rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-950/50 hover:border-[#635bff]/50 px-2.5 py-2 flex items-center justify-between gap-2 transition cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <BankLogo tarjeta={c.nombre} size="sm" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#0a2540] dark:text-white truncate">
                      #{idx + 1} {c.nombre}
                    </div>
                    <div className="text-[10.5px] text-slate-500">Corte día {c.corte}</div>
                  </div>
                </div>
                <span className="text-xs font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400 shrink-0">
                  ~{c.totalDays}d
                </span>
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400 flex items-center gap-1">
              <AlertCircle className="h-3 w-3" />
              Evitar hoy (cortan pronto)
            </div>
            {avoid.map((c) => (
              <div
                key={c.nombre}
                className="rounded-xl border border-rose-200/70 dark:border-rose-900/50 bg-rose-50/40 dark:bg-rose-950/20 px-2.5 py-2 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <BankLogo tarjeta={c.nombre} size="sm" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#0a2540] dark:text-white truncate">{c.nombre}</div>
                    <div className="text-[10.5px] text-slate-500">
                      Corta en {c.daysUntilCut} {c.daysUntilCut === 1 ? 'día' : 'días'} (día {c.corte})
                    </div>
                  </div>
                </div>
                <span className="text-xs font-extrabold tabular-nums text-rose-600 dark:text-rose-400 shrink-0">
                  ~{c.totalDays}d
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </SectionCard>
  );
}
