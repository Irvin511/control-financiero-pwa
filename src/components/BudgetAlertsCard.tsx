import { useMemo } from 'react';
import { AlertTriangle, Flame, ShieldCheck, Sparkles } from 'lucide-react';
import type { DashboardData } from '../types/finance';
import { fmtMXN, periodoActualYYYYMM } from '../utils/format';
import { Badge, ProgressBar, SectionCard } from './ui/Primitives';

const HORMIGA_MAX = 250;

interface MerchantIdentity {
  canonical: string;
  logo?: string;
  bg: string;
  abbr: string;
}

function normalizeMerchant(rawName: string): MerchantIdentity {
  const clean = (rawName || 'Otros').trim();
  const s = clean
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (s.includes('starbucks') || s.includes('cafe sirena') || s.includes('sirena')) {
    return { canonical: 'Starbucks', logo: './logos/merchants/starbucks.svg', bg: 'bg-white', abbr: 'SB' };
  }
  if (s.includes('mcdonald') || s.includes('mc donald') || s.includes('arcos dorados')) {
    return { canonical: "McDonald's", logo: './logos/merchants/mcdonalds.svg', bg: 'bg-[#da291c]', abbr: 'MC' };
  }
  if (s.includes('amazon') || s.includes('amzn')) {
    return { canonical: 'Amazon', logo: './logos/merchants/amazon.svg', bg: 'bg-white', abbr: 'AZ' };
  }
  if (s.includes('mercado libre') || s.includes('mercadolibre') || /\bmeli\b/.test(s) || s.includes('meli+') || s.includes('merpago')) {
    return { canonical: 'Mercado Libre', logo: './logos/merchants/mercadolibre.svg', bg: 'bg-[#ffe600]', abbr: 'ML' };
  }
  if (s.includes('oxxo')) {
    return { canonical: 'OXXO', logo: './logos/merchants/oxxo.svg', bg: 'bg-white', abbr: 'OX' };
  }
  if (s.includes('uber')) {
    return { canonical: 'Uber / Uber Eats', logo: './logos/merchants/uber.svg', bg: 'bg-black', abbr: 'UB' };
  }
  if (s.includes('costco')) {
    return { canonical: 'Costco', logo: './logos/costco.svg', bg: 'bg-white', abbr: 'CO' };
  }
  if (s.includes('walmart') || s.includes('aurrera')) {
    return { canonical: 'Walmart', logo: './logos/merchants/walmart.svg', bg: 'bg-white', abbr: 'WM' };
  }
  if (s.includes('cinepolis')) {
    return { canonical: 'Cinépolis', logo: './logos/merchants/cinepolis.svg', bg: 'bg-white', abbr: 'CP' };
  }
  if (s.includes('7-eleven') || s.includes('7 eleven') || s.includes('seven eleven') || s.includes('7eleven')) {
    return { canonical: '7-Eleven', logo: './logos/merchants/seveneleven.svg', bg: 'bg-white', abbr: '7E' };
  }
  if (s.includes('spotify')) {
    return { canonical: 'Spotify', logo: './logos/merchants/spotify.svg', bg: 'bg-[#191414]', abbr: 'SP' };
  }
  if (s.includes('netflix')) {
    return { canonical: 'Netflix', logo: './logos/merchants/netflix.svg', bg: 'bg-black', abbr: 'N' };
  }
  if (s.includes('google')) {
    return { canonical: 'Google', logo: './logos/merchants/google.svg', bg: 'bg-white', abbr: 'G' };
  }
  if (s.includes('movistar') || s.includes('telefonica')) {
    return { canonical: 'Movistar', logo: './logos/merchants/movistar.svg', bg: 'bg-white', abbr: 'MV' };
  }

  const letters = clean.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || '$$';
  return {
    canonical: clean,
    bg: 'bg-gradient-to-br from-[#635bff] to-[#00b4d8] text-white',
    abbr: letters,
  };
}

export function BudgetAlertsCard({ data }: { data: DashboardData }) {
  const analysis = useMemo(() => {
    const cajitas = data.cajitas || [];
    const alerts = cajitas
      .filter((c) => Number(c.presupuesto) > 0)
      .map((c) => {
        const pct = (Number(c.gasto) / Number(c.presupuesto)) * 100;
        const restante = Number(c.presupuesto) - Number(c.gasto);
        return { ...c, pct, restante };
      })
      .filter((c) => c.pct >= 80)
      .sort((a, b) => b.pct - a.pct);

    const perActual = periodoActualYYYYMM();
    const movsMes = (data.movimientosContado || []).filter(
      (m) => ((m.fecha || '').slice(0, 7) === perActual || m.periodo === perActual) && m.monto > 0
    );
    const hormigaMovs = movsMes.filter((m) => m.monto <= HORMIGA_MAX);
    const hormigaTotal = Math.round(hormigaMovs.reduce((s, m) => s + (Number(m.monto) || 0), 0) * 100) / 100;
    const totalMes = Math.round(movsMes.reduce((s, m) => s + (Number(m.monto) || 0), 0) * 100) / 100;
    const hormigaPct = totalMes > 0 ? (hormigaTotal / totalMes) * 100 : 0;

    // Top comercio/concepto hormiga (homologado)
    const byConcept: Record<string, { count: number; total: number }> = {};
    hormigaMovs.forEach((m) => {
      const id = normalizeMerchant(m.concepto || 'Otros');
      const k = id.canonical;
      if (!byConcept[k]) byConcept[k] = { count: 0, total: 0 };
      byConcept[k].count++;
      byConcept[k].total += Number(m.monto) || 0;
    });
    const topHormiga = Object.entries(byConcept)
      .map(([concepto, info]) => ({ concepto, ...info }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 3);

    // Top Comercios del Mes (homologados y sumados con logo oficial)
    const byMerchant: Record<
      string,
      { identity: MerchantIdentity; count: number; total: number; categoria: string; rawNames: Set<string> }
    > = {};
    movsMes.forEach((m) => {
      const raw = (m.concepto || 'Otros').trim();
      const identity = normalizeMerchant(raw);
      const k = identity.canonical;
      if (!byMerchant[k]) {
        byMerchant[k] = {
          identity,
          count: 0,
          total: 0,
          categoria: m.categoria || 'Otros',
          rawNames: new Set<string>(),
        };
      }
      byMerchant[k].count++;
      byMerchant[k].total += Number(m.monto) || 0;
      byMerchant[k].rawNames.add(raw);
    });
    const topMerchants = Object.entries(byMerchant)
      .map(([nombre, info]) => ({
        nombre,
        identity: info.identity,
        count: info.count,
        total: Math.round(info.total * 100) / 100,
        categoria: info.categoria,
        mergedCount: info.rawNames.size,
      }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);

    return { alerts, hormigaMovs, hormigaTotal, hormigaPct, topHormiga, topMerchants, perActual };
  }, [data.cajitas, data.movimientosContado]);

  return (
    <SectionCard
      title="Alertas de Presupuesto, Gasto Hormiga y Top Comercios"
      subtitle={`Cajitas ≥ 80%, compras chicas (≤ $${HORMIGA_MAX}) y comercios homologados en ${analysis.perActual}`}
      right={
        analysis.alerts.length > 0 ? (
          <Badge variant={analysis.alerts.some((a) => a.pct >= 100) ? 'bad' : 'warn'}>
            <AlertTriangle className="h-3 w-3" />
            {analysis.alerts.length} alerta(s)
          </Badge>
        ) : (
          <Badge variant="ok">
            <ShieldCheck className="h-3 w-3" />
            Cajitas en orden
          </Badge>
        )
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {/* Alertas por cajita */}
        <div className="space-y-2.5">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
            Semáforo de Cajitas (alerta desde 80%)
          </div>
          {analysis.alerts.length === 0 ? (
            <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/25 p-3.5 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2.5">
              <Sparkles className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>Ninguna cajita supera el 80% de su tope mensual. ¡Vas con excelente ritmo!</span>
            </div>
          ) : (
            <div className="space-y-2.5">
              {analysis.alerts.slice(0, 4).map((c) => {
                const over = c.pct >= 100;
                return (
                  <div
                    key={c.nombre}
                    className={`rounded-2xl border p-3 ${
                      over
                        ? 'border-rose-200 dark:border-rose-900/70 bg-rose-50/60 dark:bg-rose-950/25'
                        : 'border-amber-200 dark:border-amber-900/70 bg-amber-50/60 dark:bg-amber-950/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs mb-1">
                      <span className="font-extrabold text-[#0a2540] dark:text-white truncate">{c.nombre}</span>
                      <Badge variant={over ? 'bad' : 'warn'} className="tabular-nums">
                        {c.pct.toFixed(0)}%
                      </Badge>
                    </div>
                    <ProgressBar
                      pct={Math.min(100, c.pct)}
                      heightClass="h-2"
                      colorClass={over ? 'bg-rose-500' : 'bg-amber-500'}
                    />
                    <div className="mt-1 flex justify-between text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                      <span>Gastado: {fmtMXN(c.gasto)} / {fmtMXN(c.presupuesto)}</span>
                      <span className={over ? 'text-rose-600 font-bold' : 'text-amber-700 font-semibold'}>
                        {over ? `Excedido ${fmtMXN(Math.abs(c.restante))}` : `Quedan ${fmtMXN(c.restante)}`}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Radar Gasto Hormiga del Mes */}
        <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/45 dark:bg-indigo-950/25 p-3.5 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#635bff] dark:text-indigo-300">
                <Flame className="h-3.5 w-3.5 text-orange-500" />
                Gasto Hormiga del Mes (≤ ${HORMIGA_MAX})
              </span>
              <Badge variant={analysis.hormigaTotal > 1500 ? 'warn' : 'info'} className="tabular-nums">
                {analysis.hormigaMovs.length} compras
              </Badge>
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-xl font-extrabold tabular-nums text-[#0a2540] dark:text-white">
                {fmtMXN(analysis.hormigaTotal)}
              </span>
              <span className="text-xs text-slate-500 tabular-nums">
                ({analysis.hormigaPct.toFixed(0)}% de tu contado del mes)
              </span>
            </div>
          </div>

          {analysis.topHormiga.length > 0 ? (
            <div className="space-y-1 border-t border-indigo-200/60 dark:border-indigo-900/60 pt-2">
              <div className="text-[10.5px] font-bold text-slate-500">Top gastos chicos:</div>
              {analysis.topHormiga.map((item) => (
                <div key={item.concepto} className="flex items-center justify-between text-xs">
                  <span className="truncate font-semibold text-slate-700 dark:text-slate-200">
                    {item.concepto}{' '}
                    <span className="text-[10.5px] font-normal text-slate-500">({item.count}x)</span>
                  </span>
                  <span className="shrink-0 font-bold tabular-nums text-[#0a2540] dark:text-white">
                    {fmtMXN(item.total)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-slate-500">Sin compras hormiga registradas en {analysis.perActual}.</div>
          )}
        </div>
      </div>

      {/* Top Comercios del Mes con logos oficiales */}
      {analysis.topMerchants.length > 0 && (
        <div className="mt-3.5 pt-3.5 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
              Top Comercios de {analysis.perActual}
            </div>
            <span className="text-[10px] font-semibold text-slate-400">
              Sumados y homologados (ej. Café Sirena → Starbucks)
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {analysis.topMerchants.map((m, i) => (
              <div
                key={m.nombre}
                className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-950/50 p-2.5 shadow-2xs"
              >
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl overflow-hidden border border-slate-200/70 dark:border-slate-700/70 shadow-xs ${m.identity.bg} ${
                    m.identity.logo ? 'p-1.5' : 'text-xs font-extrabold'
                  }`}
                >
                  {m.identity.logo ? (
                    <img
                      src={m.identity.logo}
                      alt={m.nombre}
                      className="h-full w-full object-contain"
                      loading="lazy"
                    />
                  ) : (
                    m.identity.abbr
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[11.5px] font-extrabold text-[#0a2540] dark:text-white truncate">
                    #{i + 1} {m.nombre}
                  </div>
                  <div className="text-[12px] font-extrabold tabular-nums text-[#635bff] dark:text-indigo-300">
                    {fmtMXN(m.total)}
                  </div>
                  <div className="text-[10px] text-slate-500 truncate">
                    {m.count} {m.count === 1 ? 'visita' : 'visitas'} · {m.categoria}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </SectionCard>
  );
}
