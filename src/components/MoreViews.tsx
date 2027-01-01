import { useMemo, useState } from 'react';
import {
  Award,
  Calculator,
  CalendarCheck2,
  CheckCircle2,
  Copy,
  CreditCard,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Loader2,
  Moon,
  PawPrint,
  Pencil,
  PlayCircle,
  Plus,
  Receipt,
  RefreshCw,
  Repeat,
  Scale,
  Search,
  Settings,
  Sparkles,
  Sun,
  Target,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AppConfig,
  CloseMonthPayload,
  CloseMonthResult,
  DashboardData,
  MonthCloseSnapshot,
  MoreSubTab,
  MovimientoContado,
  RecurringExpense,
  TicketPayload,
} from '../types/finance';
import {
  calcularApalancamiento,
  fmtDiaCorto,
  fmtHoraSync,
  fmtMXN,
  getEnCurso,
  hoyLocalISO,
  NOMINA_PROMEDIO_MENSUAL,
  periodoActualYYYYMM,
} from '../utils/format';
import { loadRecurringList, saveRecurringList, testConnection } from '../services/api';
import { Badge, KpiCard, ProgressBar, SectionCard } from './ui/Primitives';
import { BankLogo } from './ui/BankLogo';
import { MonthCloseView } from './MonthCloseView';
import { MsiCountdownCard } from './MsiCountdownCard';
import { FinsusEmergencyCard } from './FinsusEmergencyCard';
import { CardStrategyCard } from './CardStrategyCard';
import { CardSpendBreakdownCard } from './CardSpendBreakdownCard';
import { Savings2027Card } from './Savings2027Card';
import { DebtAvalancheCard } from './DebtAvalancheCard';
import { FixedWeeklySummaryCard } from './FixedWeeklySummaryCard';
import { SubscriptionsDetectorCard } from './SubscriptionsDetectorCard';
import { MsiSimulatorWishlistCard } from './MsiSimulatorWishlistCard';

interface MoreViewsProps {
  data: DashboardData;
  activeSubTab: MoreSubTab;
  onSelectSubTab: (tab: MoreSubTab) => void;
  config: AppConfig;
  lastSyncedAt: string | null;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onSaveConfig: (cfg: AppConfig) => void;
  onManualSync: () => Promise<void>;
  onForceReload: () => Promise<void>;
  onClearCache: () => void;
  onEditTicket: (ticket: MovimientoContado) => void;
  onRegisterRecurring: (payload: TicketPayload) => Promise<{ ok: boolean; message: string }>;
  closingHistory: MonthCloseSnapshot[];
  onCloseMonth: (payload: CloseMonthPayload) => Promise<CloseMonthResult>;
}

const DEFAULT_RECURRING: RecurringExpense[] = [
  {
    id: 'rec-movistar',
    nombre: 'Movistar (Plan Celular)',
    monto: 489,
    diaCobro: 21,
    tarjeta: 'Mercado Pago (4199)',
    categoria: 'Movistar',
    cajita: 'Comunicación',
    ambito: 'Personal',
    frecuencia: 'Mensual',
    keywords: ['movistar', 'telefonica'],
  },
  {
    id: 'rec-meli',
    nombre: 'Meli+ (Mercado Libre)',
    monto: 49.9,
    diaCobro: 16,
    tarjeta: 'Mercado Pago (4199)',
    categoria: 'Entretenimiento y Suscripciones',
    cajita: 'Gustos y Café',
    ambito: 'Personal',
    frecuencia: 'Mensual',
    keywords: ['meli', 'melimas', 'meli+'],
  },
  {
    id: 'rec-ppr',
    nombre: 'PPR GNP Proyecta',
    monto: 3028.65,
    diaCobro: 12,
    tarjeta: 'Volaris INVEX 0 (7074)',
    categoria: 'PPR',
    cajita: 'Futuro y Protección',
    ambito: 'Personal',
    frecuencia: 'Mensual',
    keywords: ['ppr', 'gnp'],
  },
  {
    id: 'rec-googleone',
    nombre: 'Google One',
    monto: 666.33,
    diaCobro: 21,
    tarjeta: 'F_Credit (2074)',
    categoria: 'Entretenimiento y Suscripciones',
    cajita: 'Gustos y Café',
    ambito: 'Personal',
    frecuencia: 'Mensual',
    keywords: ['google one', 'google'],
  },
  {
    id: 'rec-internet',
    nombre: 'Internet Casa',
    monto: 599,
    diaCobro: 15,
    tarjeta: 'BBVA Azul (7114)',
    categoria: 'Internet',
    cajita: 'Casa y Servicios',
    ambito: 'Personal',
    frecuencia: 'Bimestral',
    keywords: ['internet', 'totalplay', 'telmex', 'izzi'],
  },
];

const SUB_TABS: Array<{ id: MoreSubTab; label: string; icon: typeof Target }> = [
  { id: 'deudas', label: 'Deudas', icon: Target },
  { id: 'fijos', label: 'Fijos', icon: Repeat },
  { id: 'cierre', label: 'Cierre', icon: CalendarCheck2 },
  { id: 'contado', label: 'Contado', icon: Receipt },
  { id: 'balance', label: 'Balance', icon: Scale },
  { id: 'snackpaws', label: 'SnackPaws', icon: PawPrint },
  { id: 'tarjetas', label: 'Tarjetas', icon: CreditCard },
  { id: 'ajustes', label: 'Ajustes', icon: Settings },
];

export function MoreViews({
  data,
  activeSubTab,
  onSelectSubTab,
  config,
  lastSyncedAt,
  darkMode,
  onToggleDarkMode,
  onSaveConfig,
  onManualSync,
  onForceReload,
  onClearCache,
  onEditTicket,
  onRegisterRecurring,
  closingHistory,
  onCloseMonth,
}: MoreViewsProps) {
  const [contadoQuery, setContadoQuery] = useState('');

  // Radar de Suscripciones y Pagos Fijos
  const [recurringItems, setRecurringItems] = useState<RecurringExpense[]>(
    () => loadRecurringList() || DEFAULT_RECURRING
  );
  const [showAddRecurring, setShowAddRecurring] = useState(false);
  const [recNombre, setRecNombre] = useState('');
  const [recMonto, setRecMonto] = useState('');
  const [recDia, setRecDia] = useState('15');
  const [recTarjeta, setRecTarjeta] = useState(data.tarjetas?.[0]?.nombre || 'Mercado Pago (4199)');
  const [recCategoria, setRecCategoria] = useState('Entretenimiento y Suscripciones');
  const [recFrecuencia, setRecFrecuencia] = useState<'Mensual' | 'Bimestral'>('Mensual');
  const [registeringRecId, setRegisteringRecId] = useState<string | null>(null);

  // Simulador What-If Bola de Nieve MSI
  const [simPaidIds, setSimPaidIds] = useState<Record<number, boolean>>({});
  // Calculadora "Antes de Comprar"
  const [buySimAmount, setBuySimAmount] = useState<string>('850');
  // Precio promedio por bolsa SnackPaws para punto de equilibrio
  const [snackUnitPrice, setSnackUnitPrice] = useState<number>(120);

  // Ajustes state
  const [apiUrl, setApiUrl] = useState(config.apiUrl);
  const [apiToken, setApiToken] = useState(config.apiToken);
  const [showToken, setShowToken] = useState(false);
  const [copiedField, setCopiedField] = useState<'url' | 'token' | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [syncingNow, setSyncingNow] = useState(false);

  const handleCopyField = async (field: 'url' | 'token', value: string) => {
    const clean = value.trim();
    if (!clean) return;
    try {
      await navigator.clipboard.writeText(clean);
      setCopiedField(field);
      setTimeout(() => setCopiedField((curr) => (curr === field ? null : curr)), 2500);
    } catch {
      // Fallback: si falla portapapeles, al menos revelar el token para copiar manual
      if (field === 'token') setShowToken(true);
    }
  };

  const totalDeuda = useMemo(
    () => (data.tarjetas || []).reduce((s, t) => s + (Number(t.total) || 0), 0),
    [data.tarjetas]
  );
  const totalMSI = useMemo(
    () => (data.tarjetas || []).reduce((s, t) => s + (Number(t.msi) || 0), 0),
    [data.tarjetas]
  );

  // --- SALIDA DEUDAS: Cruce Patrimonio vs Deuda MSI (12 meses) ---
  const cruceSeries = useMemo(() => {
    let remMsi = totalMSI;
    let pat = Number(data.kpis?.futuroProteccion) || 38111.69;
    const pprAporte = 3028.65;
    return (data.msiMensual || []).slice(0, 12).map((m, idx) => {
      remMsi = Math.max(0, remMsi - (Number(m.monto) || 0));
      if (idx < 9) pat += pprAporte;
      return {
        mes: m.mes,
        msi: Math.round(remMsi),
        patrimonio: Math.round(pat),
      };
    });
  }, [data.msiMensual, data.kpis?.futuroProteccion, totalMSI]);

  const bolaStats = useMemo(() => {
    const list = data.bolaDeNieve || [];
    const selectedItems = list.filter((_, idx) => Boolean(simPaidIds[idx]));
    const simCostoHoy = selectedItems.reduce((s, x) => s + (Number(x.saldo) || 0), 0);
    const simFlujoLiberado = selectedItems.reduce((s, x) => s + (Number(x.pagoMensual) || 0), 0);
    const cuotasMesBase = Number(data.kpis?.cuotasDic) || 0;
    const cuotasMesSim = Math.max(0, cuotasMesBase - simFlujoLiberado);
    const mesEquilibrioSim =
      (data.msiMensual || []).find((m) => Math.max(0, m.monto - simFlujoLiberado) <= NOMINA_PROMEDIO_MENSUAL)
        ?.periodo || '2027-03';

    return {
      list,
      saldoTotal: list.reduce((s, x) => s + (Number(x.saldo) || 0), 0),
      pagoMesTotal: list.reduce((s, x) => s + (Number(x.pagoMensual) || 0), 0),
      origTotal: list.reduce((s, x) => s + (Number(x.montoOriginal) || Number(x.saldo) || 0), 0),
      simCount: selectedItems.length,
      simCostoHoy,
      simFlujoLiberado,
      cuotasMesSim,
      mesEquilibrioSim,
    };
  }, [data.bolaDeNieve, data.kpis?.cuotasDic, data.msiMensual, simPaidIds]);

  // --- TARJETAS: Utilización por tarjeta vs Línea Buró 30% ---
  const buroSeries = useMemo(() => {
    return (data.tarjetas || [])
      .map((t) => {
        const uso = t.limite > 0 ? Math.round(((t.total / t.limite) * 100) * 10) / 10 : 0;
        const shortName = t.nombre.replace(/\s*\(\d{4}\)/, '');
        return {
          nombre: shortName,
          fullName: t.nombre,
          uso,
          limite: t.limite,
          total: t.total,
        };
      })
      .sort((a, b) => b.uso - a.uso);
  }, [data.tarjetas]);

  // --- CONTADO ---
  const contadoStats = useMemo(() => {
    const all = data.movimientosContado || [];
    const q = contadoQuery.trim().toLowerCase();
    const filtered = q
      ? all.filter((m) => `${m.concepto} ${m.tarjeta} ${m.categoria} ${m.ambito}`.toLowerCase().includes(q))
      : all;
    const total = all.reduce((s, m) => s + (Number(m.monto) || 0), 0);
    const personal = all.filter((m) => m.ambito !== 'Negocio - SnackPaws').reduce((s, m) => s + (Number(m.monto) || 0), 0);
    const snack = all.filter((m) => m.ambito === 'Negocio - SnackPaws').reduce((s, m) => s + (Number(m.monto) || 0), 0);
    return { all, filtered, total, personal, snack };
  }, [data.movimientosContado, contadoQuery]);

  // --- FIJOS / SUSCRIPCIONES ---
  const currentMonthKey = useMemo(() => periodoActualYYYYMM(), []);
  const recurringStats = useMemo(() => {
    const movsMes = (data.movimientosContado || []).filter(
      (m) => (m.fecha || '').slice(0, 7) === currentMonthKey || m.periodo === currentMonthKey
    );
    const msiActivos = data.bolaDeNieve || [];

    const enriched = recurringItems.map((item) => {
      const kws = (item.keywords && item.keywords.length > 0 ? item.keywords : [item.nombre.toLowerCase()]).map((k) =>
        k.toLowerCase()
      );
      const matchedMov = movsMes.find((m) => {
        const hay = `${m.concepto} ${m.categoria}`.toLowerCase();
        return kws.some((kw) => kw && hay.includes(kw)) || m.categoria.toLowerCase() === item.categoria.toLowerCase();
      });
      const matchedMsi = msiActivos.find((b) => {
        const hay = b.concepto.toLowerCase();
        return kws.some((kw) => kw && hay.includes(kw));
      });
      const estado: 'pagado' | 'msi' | 'pendiente' = matchedMov ? 'pagado' : matchedMsi ? 'msi' : 'pendiente';
      const mensualEquivalente = item.frecuencia === 'Bimestral' ? item.monto / 2 : item.monto;
      return { ...item, estado, matchedMov, matchedMsi, mensualEquivalente };
    });

    const mensualTotal = enriched.reduce((s, x) => s + x.mensualEquivalente, 0);
    const anualTotal = mensualTotal * 12;
    const cubiertosCount = enriched.filter((x) => x.estado !== 'pendiente').length;
    return { enriched, mensualTotal, anualTotal, cubiertosCount };
  }, [recurringItems, data.movimientosContado, data.bolaDeNieve, currentMonthKey]);

  const handleAddRecurring = () => {
    const montoNum = parseFloat(recMonto);
    const diaNum = Math.min(31, Math.max(1, parseInt(recDia, 10) || 15));
    if (!recNombre.trim() || Number.isNaN(montoNum) || montoNum <= 0) return;
    const catFound = (data.categorias || []).find((c) => c.categoria === recCategoria);
    const nextItem: RecurringExpense = {
      id: `rec-${Date.now()}`,
      nombre: recNombre.trim(),
      monto: montoNum,
      diaCobro: diaNum,
      tarjeta: recTarjeta,
      categoria: recCategoria,
      cajita: catFound?.cajita || 'Otros',
      ambito: 'Personal',
      frecuencia: recFrecuencia,
      keywords: [recNombre.trim().toLowerCase().split(/\s+/)[0] || recNombre.trim().toLowerCase()],
    };
    setRecurringItems((prev) => {
      const next = [...prev, nextItem];
      saveRecurringList(next);
      return next;
    });
    setRecNombre('');
    setRecMonto('');
    setShowAddRecurring(false);
  };

  const handleDeleteRecurring = (id: string) => {
    setRecurringItems((prev) => {
      const next = prev.filter((x) => x.id !== id);
      saveRecurringList(next);
      return next;
    });
  };

  const handleRegisterRecurringNow = async (item: RecurringExpense) => {
    setRegisteringRecId(item.id);
    try {
      await onRegisterRecurring({
        ambito: item.ambito,
        fecha: hoyLocalISO(),
        tarjeta: item.tarjeta,
        concepto: item.nombre,
        categoria: item.categoria,
        cajita: item.cajita,
        monto: item.monto,
        tipoPago: item.tarjeta === 'Efectivo / Débito' ? 'Efectivo' : 'Contado',
        plazo: 1,
        notas: `Pago fijo (${item.frecuencia}) registrado desde Radar de Fijos`,
      });
    } finally {
      setRegisteringRecId(null);
    }
  };

  // --- TARJETAS: Semáforo de Apalancamiento ---
  const apalancamiento = useMemo(() => calcularApalancamiento(data.tarjetas || []), [data.tarjetas]);
  const maxDiasApal = Math.max(...apalancamiento.map((a) => a.dias), 50);

  // --- BALANCE ---
  const balanceInfo = useMemo(() => {
    const k = data.kpis || ({} as DashboardData['kpis']);
    const activos = (k.futuroProteccion || 0) + Math.max(0, k.disponibleBanco || 0) + (k.saldoSiVale || 0);
    const neto = activos - totalDeuda;
    return { activos, neto };
  }, [data.kpis, totalDeuda]);

  // --- SNACKPAWS ---
  const sp = data.snackPaws || { ventas: 0, gastos: 0, presupuesto: 2000, categorias: [] };
  const spUtilidad = sp.ventas - sp.gastos;
  const spDisponible = Math.max(0, sp.presupuesto - sp.gastos);

  const handleTestSettings = async () => {
    setTestResult(null);
    const u = apiUrl.trim();
    const t = apiToken.trim();
    if (!u || !/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec/i.test(u)) {
      setTestResult({ type: 'err', text: 'La URL debe ser un despliegue válido de Google Apps Script terminado en /exec.' });
      return;
    }
    if (!t || t === '[INSERTAR_TOKEN_SECRETO]') {
      setTestResult({ type: 'err', text: 'Ingresa tu API_TOKEN secreto real.' });
      return;
    }
    setTesting(true);
    try {
      const res = await testConnection(u, t);
      onSaveConfig({ apiUrl: u, apiToken: t, demoMode: false });
      setTestResult({
        type: 'ok',
        text: `Conectado a Sheets ("${res.spreadsheetName}"), Drive ("${res.statementsFolderName}") y Gemini AI (${
          res.geminiConfigured ? `activo · ${res.geminiModel || 'gemini-2.5-flash'}` : 'falta GEMINI_API_KEY en Propiedades del script'
        }).`,
      });
    } catch (err) {
      setTestResult({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error al probar conexión.',
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Selector horizontal de submódulos */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
        {SUB_TABS.map((t) => {
          const Icon = t.icon;
          const active = activeSubTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelectSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-[#635bff] to-[#3b82f6] text-white shadow-sm shadow-indigo-500/25'
                  : 'bg-white/95 dark:bg-slate-900 border border-[#0a2540]/10 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-[#635bff]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* ============================================================
          1. SALIDA DEUDAS
          ============================================================ */}
      {activeSubTab === 'deudas' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <KpiCard
              label="Compras MSI Activas"
              value={String(data.kpis?.comprasMSIActivas || bolaStats.list.length)}
              sub={`${data.kpis?.cuotasMSIPendientes || 0} cuotas pendientes`}
              accent="coral"
            />
            <KpiCard
              label="Alivio a Jun 2027"
              value={fmtMXN(data.kpis?.alivioJun27)}
              sub="Flujo mensual liberado"
              accent="emerald"
            />
            <KpiCard
              label="Saldo Total MSI"
              value={fmtMXN(bolaStats.saldoTotal || totalMSI)}
              sub="Ordenado Bola de Nieve"
              accent="teal"
            />
          </div>

          <MsiCountdownCard data={data} />

          <DebtAvalancheCard data={data} />

          <MsiSimulatorWishlistCard data={data} />

          <SectionCard
            title="Cruce Patrimonio (PPR + Finsus) vs. Saldo MSI (12 meses)"
            subtitle="Evolución mensual mientras se liquidan tus mensualidades y crece tu reserva de Futuro y Protección"
          >
            <div className="flex flex-wrap gap-4 text-xs text-slate-500 dark:text-slate-400 mb-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-orange-500" />
                Saldo MSI Restante
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                Patrimonio Acumulado (PPR + Finsus)
              </span>
            </div>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={cruceSeries} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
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
                    formatter={(val, name) => [
                      fmtMXN(Number(val)),
                      name === 'msi' ? 'Saldo MSI Restante' : 'Patrimonio (PPR + Finsus)',
                    ]}
                    contentStyle={{ borderRadius: 12, border: '1px solid rgba(148,163,184,0.3)', fontSize: 12 }}
                  />
                  <Line type="monotone" dataKey="msi" stroke="#f97316" strokeWidth={2.5} dot={{ r: 3.5 }} />
                  <Line type="monotone" dataKey="patrimonio" stroke="#10b981" strokeWidth={2.5} dot={{ r: 3.5 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>

          <SectionCard
            title="Plan Bola de Nieve MSI + Simulador «¿Y si adelanto pagos?»"
            subtitle="Marca 1 o más compras cortas para simular cuánto flujo mensual liberas sin modificar tus datos"
            right={
              bolaStats.simCount > 0 ? (
                <button
                  type="button"
                  onClick={() => setSimPaidIds({})}
                  className="text-xs font-bold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                >
                  Limpiar simulación ({bolaStats.simCount})
                </button>
              ) : (
                <Badge variant="teal">
                  <Sparkles className="h-3 w-3" /> What-If Activo
                </Badge>
              )
            }
          >
            {bolaStats.simCount > 0 && (
              <div className="mb-4 rounded-2xl border border-teal-300 dark:border-teal-800 bg-gradient-to-r from-teal-50 to-emerald-50 dark:from-teal-950/50 dark:to-emerald-950/40 p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <div className="text-[10.5px] font-bold uppercase text-slate-500">Costo liquidar hoy</div>
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                    {fmtMXN(bolaStats.simCostoHoy)}
                  </div>
                </div>
                <div>
                  <div className="text-[10.5px] font-bold uppercase text-emerald-700 dark:text-emerald-300">Flujo liberado/mes</div>
                  <div className="text-sm font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5">
                    +{fmtMXN(bolaStats.simFlujoLiberado)}/mes
                  </div>
                </div>
                <div>
                  <div className="text-[10.5px] font-bold uppercase text-slate-500">Nueva cuota mensual</div>
                  <div className="text-sm font-extrabold text-teal-700 dark:text-teal-300 tabular-nums mt-0.5">
                    {fmtMXN(bolaStats.cuotasMesSim)}
                  </div>
                </div>
                <div>
                  <div className="text-[10.5px] font-bold uppercase text-slate-500">Equilibrio vs Nómina</div>
                  <div className="text-sm font-extrabold text-sky-700 dark:text-sky-300 tabular-nums mt-0.5">
                    {bolaStats.mesEquilibrioSim}
                  </div>
                </div>
              </div>
            )}

            <div className="overflow-x-auto -mx-2 px-2">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-2 font-bold">Sim</th>
                    <th className="py-2 px-2 font-bold">Concepto</th>
                    <th className="py-2 px-2 font-bold">Tarjeta</th>
                    <th className="py-2 px-2 text-right font-bold">Restantes</th>
                    <th className="py-2 px-2 text-right font-bold">Pago/Mes</th>
                    <th className="py-2 px-2 text-right font-bold">Saldo Pend.</th>
                    <th className="py-2 px-2 text-right font-bold">Monto Orig.</th>
                    <th className="py-2 pl-2 text-right font-bold">Termina</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {bolaStats.list.map((b, i) => {
                    const checked = Boolean(simPaidIds[i]);
                    return (
                      <tr key={`${b.concepto}-${i}`} className={checked ? 'bg-emerald-50/60 dark:bg-emerald-950/25' : ''}>
                        <td className="py-2 pr-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => setSimPaidIds((prev) => ({ ...prev, [i]: e.target.checked }))}
                            aria-label={`Simular liquidar ${b.concepto}`}
                            className="h-4 w-4 accent-teal-600 cursor-pointer"
                          />
                        </td>
                        <td className={`py-2 px-2 font-semibold ${checked ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'}`}>
                          {b.concepto}
                        </td>
                        <td className="py-2 px-2 text-slate-600 dark:text-slate-300 whitespace-nowrap">{b.tarjeta}</td>
                        <td className="py-2 px-2 text-right tabular-nums">
                          <Badge variant={b.cuotas <= 2 ? 'ok' : b.cuotas <= 5 ? 'info' : 'slate'}>
                            {b.plazoTotal ? `${b.cuotas} de ${b.plazoTotal}` : `${b.cuotas}`}
                          </Badge>
                        </td>
                        <td className="py-2 px-2 text-right tabular-nums text-slate-700 dark:text-slate-200">
                          {fmtMXN(b.pagoMensual)}
                        </td>
                        <td className="py-2 px-2 text-right font-bold tabular-nums text-slate-900 dark:text-white">
                          {fmtMXN(b.saldo)}
                        </td>
                        <td className="py-2 px-2 text-right tabular-nums text-slate-500">
                          {fmtMXN(b.montoOriginal || b.saldo)}
                        </td>
                        <td className="py-2 pl-2 text-right tabular-nums font-medium text-teal-700 dark:text-teal-300">
                          {b.fin}
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="bg-slate-50 dark:bg-slate-800/60 font-extrabold">
                    <td colSpan={4} className="py-2.5 pr-2 text-slate-900 dark:text-white">
                      TOTAL MSI ({bolaStats.list.length} compras)
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums">{fmtMXN(bolaStats.pagoMesTotal)}/m</td>
                    <td className="py-2.5 px-2 text-right tabular-nums text-orange-600 dark:text-orange-400">
                      {fmtMXN(bolaStats.saldoTotal)}
                    </td>
                    <td className="py-2.5 px-2 text-right tabular-nums">{fmtMXN(bolaStats.origTotal)}</td>
                    <td />
                  </tr>
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
      )}

      {/* ============================================================
          1B. RADAR DE SUSCRIPCIONES Y PAGOS FIJOS
          ============================================================ */}
      {activeSubTab === 'fijos' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <KpiCard
              label="Total Fijo Mensual"
              value={fmtMXN(recurringStats.mensualTotal)}
              sub="Equivalente mensual (bimestral ÷ 2)"
              accent="teal"
            />
            <KpiCard
              label="Impacto Anual (12m)"
              value={fmtMXN(recurringStats.anualTotal)}
              sub={`${recurringStats.enriched.length} suscripciones / pagos fijos`}
              accent="amber"
            />
            <KpiCard
              label={`Estado ${currentMonthKey}`}
              value={`${recurringStats.cubiertosCount} / ${recurringStats.enriched.length}`}
              sub="Detectados pagados o en MSI"
              accent={recurringStats.cubiertosCount === recurringStats.enriched.length ? 'emerald' : 'sky'}
            />
          </div>

          <FixedWeeklySummaryCard items={recurringItems} />

          <SubscriptionsDetectorCard data={data} recurringItems={recurringItems} />

          <SectionCard
            title="Radar de Suscripciones y Pagos Fijos"
            subtitle={`Cruza automáticamente contra tus Tickets y MSI activos de ${currentMonthKey}. Toca «Registrar» para cargarlo en 1 toque.`}
            right={
              <button
                type="button"
                onClick={() => setShowAddRecurring((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 hover:bg-teal-600 px-3 py-1.5 text-xs font-extrabold text-white cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {showAddRecurring ? 'Cerrar' : 'Agregar fijo'}
              </button>
            }
          >
            {showAddRecurring && (
              <div className="mb-4 rounded-2xl border border-teal-200 dark:border-teal-800 bg-teal-50/50 dark:bg-teal-950/30 p-3.5 space-y-3">
                <div className="text-xs font-extrabold text-teal-800 dark:text-teal-200">
                  Nuevo pago fijo o suscripción (se guarda en este dispositivo)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Nombre</label>
                    <input
                      type="text"
                      value={recNombre}
                      onChange={(e) => setRecNombre(e.target.value)}
                      placeholder="Ej. Spotify, Gimnasio, Luz CFE"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Monto ($ MXN)</label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      value={recMonto}
                      onChange={(e) => setRecMonto(e.target.value)}
                      placeholder="299"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-bold tabular-nums text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Día de cobro</label>
                    <input
                      type="number"
                      min={1}
                      max={31}
                      value={recDia}
                      onChange={(e) => setRecDia(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs tabular-nums text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Tarjeta / Método</label>
                    <select
                      value={recTarjeta}
                      onChange={(e) => setRecTarjeta(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                    >
                      {[...(data.tarjetas || []).map((t) => t.nombre), 'Efectivo / Débito'].map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Categoría</label>
                    <select
                      value={recCategoria}
                      onChange={(e) => setRecCategoria(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                    >
                      {(data.categorias || [])
                        .filter((c) => c.ambito === 'Personal')
                        .map((c) => (
                          <option key={c.categoria} value={c.categoria}>
                            {c.categoria}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">Frecuencia</label>
                    <select
                      value={recFrecuencia}
                      onChange={(e) => setRecFrecuencia(e.target.value as 'Mensual' | 'Bimestral')}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="Mensual">Mensual</option>
                      <option value="Bimestral">Bimestral</option>
                    </select>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleAddRecurring}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 hover:bg-teal-600 px-4 py-1.5 text-xs font-extrabold text-white cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Guardar en Radar
                  </button>
                </div>
              </div>
            )}

            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {recurringStats.enriched.map((item) => {
                const isBusy = registeringRecId === item.id;
                return (
                  <div key={item.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-slate-900 dark:text-white">{item.nombre}</span>
                        {item.estado === 'pagado' ? (
                          <Badge variant="ok">Pagado {currentMonthKey}</Badge>
                        ) : item.estado === 'msi' ? (
                          <Badge variant="teal">Activo en MSI</Badge>
                        ) : (
                          <Badge variant="warn">Pendiente mes</Badge>
                        )}
                        <Badge variant="slate">{item.frecuencia}</Badge>
                      </div>
                      <div className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Día aprox. {item.diaCobro} · {item.tarjeta} · {item.categoria}
                        {item.matchedMov && (
                          <span className="text-emerald-700 dark:text-emerald-300 font-semibold">
                            {' '}
                            · Registrado el {item.matchedMov.fecha} ({fmtMXN(item.matchedMov.monto)})
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right mr-1">
                        <div className="text-sm font-extrabold tabular-nums text-slate-900 dark:text-white">
                          {fmtMXN(item.monto)}
                        </div>
                        <div className="text-[10.5px] text-slate-500 tabular-nums">
                          {fmtMXN(item.mensualEquivalente * 12)}/año
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleRegisterRecurringNow(item)}
                        title="Registrar este pago fijo hoy en Google Sheets"
                        className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold transition cursor-pointer disabled:opacity-50 ${
                          item.estado === 'pendiente'
                            ? 'bg-teal-700 hover:bg-teal-600 text-white'
                            : 'border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-teal-500'
                        }`}
                      >
                        {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                        {item.estado === 'pendiente' ? 'Registrar este mes' : 'Registrar otro'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteRecurring(item.id)}
                        title="Quitar de la lista de fijos"
                        aria-label={`Eliminar ${item.nombre} de fijos`}
                        className="rounded-lg p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
              {recurringStats.enriched.length === 0 && (
                <div className="py-8 text-center text-xs text-slate-500">
                  No tienes pagos fijos configurados. Toca «Agregar fijo» para añadir suscripciones o servicios.
                </div>
              )}
            </div>
          </SectionCard>
        </div>
      )}

      {/* ============================================================
          1.6. ASISTENTE DE CIERRE DE MES + HISTORIAL
          ============================================================ */}
      {activeSubTab === 'cierre' && (
        <MonthCloseView
          data={data}
          closingHistory={closingHistory}
          onExecuteCloseMonth={onCloseMonth}
        />
      )}

      {/* ============================================================
          2. CONTADO
          ============================================================ */}
      {activeSubTab === 'contado' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <KpiCard label="Total Contado / Directo" value={fmtMXN(contadoStats.total)} sub={`${contadoStats.all.length} movimientos`} accent="sky" />
            <KpiCard label="Contado Personal" value={fmtMXN(contadoStats.personal)} sub="Tarjetas, débito y efectivo" accent="teal" />
            <KpiCard label="Contado SnackPaws" value={fmtMXN(contadoStats.snack)} sub="Operación del negocio" accent="amber" />
          </div>

          <SectionCard
            title="Historial de Compras de Contado / Directas"
            subtitle={`Mostrando ${contadoStats.filtered.length} de ${contadoStats.all.length} movimientos · Toca el lápiz para corregir o eliminar`}
            right={
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={contadoQuery}
                  onChange={(e) => setContadoQuery(e.target.value)}
                  placeholder="Buscar comercio, tarjeta..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-1.5 text-xs text-slate-900 dark:text-white focus:border-teal-600 focus:outline-none"
                />
              </div>
            }
          >
            <div className="overflow-x-auto -mx-2 px-2">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="py-2 pr-2 font-bold">Fecha</th>
                    <th className="py-2 px-2 font-bold">Concepto</th>
                    <th className="py-2 px-2 font-bold">Categoría</th>
                    <th className="py-2 px-2 font-bold">Tarjeta</th>
                    <th className="py-2 px-2 font-bold">Ámbito</th>
                    <th className="py-2 px-2 text-right font-bold">Monto</th>
                    <th className="py-2 pl-2 text-right font-bold">Editar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {contadoStats.filtered.map((m) => (
                    <tr key={m.id}>
                      <td className="py-2 pr-2 tabular-nums text-slate-500 whitespace-nowrap">{m.fecha}</td>
                      <td className="py-2 px-2 font-bold text-slate-900 dark:text-white">{m.concepto}</td>
                      <td className="py-2 px-2 text-slate-600 dark:text-slate-300">{m.categoria}</td>
                      <td className="py-2 px-2 text-slate-600 dark:text-slate-300 whitespace-nowrap">{m.tarjeta}</td>
                      <td className="py-2 px-2">
                        <Badge variant={m.ambito === 'Negocio - SnackPaws' ? 'warn' : 'ok'}>{m.ambito}</Badge>
                      </td>
                      <td className="py-2 px-2 text-right font-extrabold tabular-nums text-slate-900 dark:text-white">
                        {fmtMXN(m.monto)}
                      </td>
                      <td className="py-2 pl-2 text-right">
                        <button
                          type="button"
                          onClick={() => onEditTicket(m)}
                          title="Editar o eliminar ticket"
                          aria-label={`Editar ${m.concepto}`}
                          className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 text-slate-500 hover:border-teal-500 hover:text-teal-700 dark:hover:text-teal-300 transition cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
      )}

      {/* ============================================================
          3. BALANCE PATRIMONIAL
          ============================================================ */}
      {activeSubTab === 'balance' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <KpiCard label="Disponible Banco" value={fmtMXN(data.kpis?.disponibleBanco)} sub="Liquidez libre actual" accent="emerald" />
            <KpiCard label="Saldo Sí Vale" value={fmtMXN(data.kpis?.saldoSiVale)} sub="Exclusivo comida" accent="amber" />
            <KpiCard label="Futuro y Protección" value={fmtMXN(data.kpis?.futuroProteccion)} sub="PPR + Finsus + Emergencia" accent="teal" />
            <KpiCard
              label="Balance Neto"
              value={fmtMXN(balanceInfo.neto)}
              sub="Activos − Deuda Total"
              accent={balanceInfo.neto >= 0 ? 'emerald' : 'coral'}
            />
          </div>

          <SectionCard
            title="Balance General Patrimonial"
            subtitle="Activos líquidos, ahorro protegido (PPR + Finsus), vales y pasivos consolidados"
          >
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {[
                { label: 'Saldo Sí Vale (Vales)', detail: 'Apartado exclusivo de despensa / comida', val: data.kpis?.saldoSiVale || 0, cls: 'text-emerald-700 dark:text-emerald-300' },
                { label: 'Reserva PPR (GNP Proyecta)', detail: 'Cuotas acumuladas de póliza anual', val: data.kpis?.pprPagado || 0, cls: 'text-emerald-700 dark:text-emerald-300' },
                { label: 'Inversión Finsus (SOFIPO)', detail: 'Capital invertido acumulado', val: data.kpis?.finsusTotal || 0, cls: 'text-emerald-700 dark:text-emerald-300' },
                { label: 'Ingresos en Banco del Mes', detail: 'Nómina + Otros Ingresos del periodo', val: data.kpis?.ingresoNeto || 0, cls: 'text-sky-700 dark:text-sky-300' },
                { label: 'Pagos a Tarjetas Realizados', detail: 'Registrados en Pagos_TDC', val: -(data.kpis?.pagosTDCTotal || 0), cls: 'text-slate-600 dark:text-slate-300' },
                { label: 'Gastos Directos Efectivo / Débito', detail: 'Tickets pagados directo de banco', val: -(data.kpis?.gastosBancoDirecto || 0), cls: 'text-slate-600 dark:text-slate-300' },
                { label: 'Disponible Real en Banco', detail: 'Liquidez libre actual', val: data.kpis?.disponibleBanco || 0, cls: 'text-teal-700 dark:text-teal-300 font-extrabold' },
                { label: 'Pago Último Corte Pendiente', detail: 'Suma exigible actual de tarjetas', val: data.kpis?.pagoUltimoCorte || 0, cls: 'text-amber-700 dark:text-amber-300' },
                { label: 'Deuda Total Consolidada TDC', detail: `MSI (${fmtMXN(totalMSI)}) + Corte + En curso`, val: totalDeuda, cls: 'text-orange-600 dark:text-orange-400' },
                { label: 'Balance Patrimonial Neto', detail: `Activos (${fmtMXN(balanceInfo.activos)}) − Deuda Total`, val: balanceInfo.neto, cls: balanceInfo.neto >= 0 ? 'text-emerald-600 dark:text-emerald-400 font-extrabold' : 'text-red-600 dark:text-red-400 font-extrabold' },
              ].map((row) => (
                <div key={row.label} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">{row.label}</div>
                    <div className="text-[11px] text-slate-500">{row.detail}</div>
                  </div>
                  <span className={`tabular-nums font-bold ${row.cls}`}>{fmtMXN(row.val)}</span>
                </div>
              ))}
            </div>
          </SectionCard>

          <Savings2027Card data={data} />

          <FinsusEmergencyCard data={data} onRegisterTransfer={onRegisterRecurring} />
        </div>
      )}

      {/* ============================================================
          4. SNACKPAWS (PANEL INDEPENDIENTE TOPE $2,000/MES)
          ============================================================ */}
      {activeSubTab === 'snackpaws' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <KpiCard label="Ventas SnackPaws" value={fmtMXN(sp.ventas)} sub="Ingresos acumulados" accent="emerald" />
            <KpiCard label="Gastos SnackPaws" value={fmtMXN(sp.gastos)} sub="Insumos, empaques y envíos" accent="amber" />
            <KpiCard
              label="Utilidad Neta"
              value={fmtMXN(spUtilidad)}
              sub={spUtilidad < 0 ? 'En fase de inversión' : 'Rentable'}
              accent={spUtilidad < 0 ? 'red' : 'emerald'}
            />
            <KpiCard
              label="Disponible del Tope"
              value={fmtMXN(spDisponible)}
              sub={`Tope: ${fmtMXN(sp.presupuesto)}/mes`}
              accent="teal"
            />
          </div>

          <SectionCard
            title="Presupuesto vs. Gasto por Categoría — SnackPaws"
            subtitle={`Control independiente del negocio (tope mensual ${fmtMXN(sp.presupuesto)})`}
          >
            <div className="space-y-3.5">
              {sp.categorias.map((c) => {
                const pct = c.presupuesto > 0 ? Math.min(100, (c.gastado / c.presupuesto) * 100) : c.gastado > 0 ? 100 : 0;
                const over = c.presupuesto > 0 && c.gastado > c.presupuesto;
                return (
                  <div key={c.nombre}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-bold text-slate-800 dark:text-slate-100">{c.nombre}</span>
                      <span className="tabular-nums text-slate-600 dark:text-slate-300">
                        <strong className={over ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-white'}>
                          {fmtMXN(c.gastado)}
                        </strong>{' '}
                        / {fmtMXN(c.presupuesto)}
                      </span>
                    </div>
                    <ProgressBar
                      pct={pct}
                      colorClass={over ? 'bg-red-500' : pct >= 75 ? 'bg-amber-500' : 'bg-teal-600'}
                    />
                  </div>
                );
              })}
            </div>
          </SectionCard>

          {/* Punto de Equilibrio Lote Piloto 01 */}
          <SectionCard
            title="Punto de Equilibrio — Lote Piloto 01"
            subtitle="Calcula cuántas bolsas necesitas vender para recuperar tu inversión acumulada"
            right={
              <div className="flex items-center gap-2 rounded-xl bg-slate-100 dark:bg-slate-800 px-3 py-1.5 text-xs">
                <label htmlFor="sp-price" className="font-semibold text-slate-600 dark:text-slate-300">
                  Precio/bolsa:
                </label>
                <input
                  id="sp-price"
                  type="number"
                  min={20}
                  max={1000}
                  step={5}
                  value={snackUnitPrice}
                  onChange={(e) => setSnackUnitPrice(Math.max(10, Number(e.target.value) || 120))}
                  className="w-16 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-0.5 font-extrabold text-teal-700 dark:text-teal-300 tabular-nums"
                />
              </div>
            }
          >
            {(() => {
              const faltanteRecup = Math.max(0, sp.gastos - sp.ventas);
              const bolsasFaltantes = snackUnitPrice > 0 ? Math.ceil(faltanteRecup / snackUnitPrice) : 0;
              const pctRecup = sp.gastos > 0 ? Math.min(100, (sp.ventas / sp.gastos) * 100) : 100;
              return (
                <div className="space-y-3">
                  <div className="grid grid-cols-3 gap-2.5 text-center">
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3">
                      <div className="text-[10.5px] font-bold uppercase text-slate-500">Por recuperar</div>
                      <div className="text-base font-extrabold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                        {fmtMXN(faltanteRecup)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-teal-50/70 dark:bg-teal-950/40 p-3">
                      <div className="text-[10.5px] font-bold uppercase text-teal-700 dark:text-teal-300">Bolsas para empate</div>
                      <div className="text-base font-extrabold text-teal-700 dark:text-teal-300 tabular-nums mt-0.5">
                        {bolsasFaltantes} bolsas
                      </div>
                    </div>
                    <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/40 p-3">
                      <div className="text-[10.5px] font-bold uppercase text-emerald-700 dark:text-emerald-300">Avance</div>
                      <div className="text-base font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5">
                        {pctRecup.toFixed(0)}%
                      </div>
                    </div>
                  </div>
                  <ProgressBar pct={pctRecup} heightClass="h-3" colorClass="bg-emerald-500" />
                </div>
              );
            })()}
          </SectionCard>
        </div>
      )}

      {/* ============================================================
          5. TARJETAS + SEMÁFORO + UTILIZACIÓN BURÓ 30% + CALCULADORA
          ============================================================ */}
      {activeSubTab === 'tarjetas' && (
        <div className="space-y-4">
          <CardSpendBreakdownCard data={data} />

          {apalancamiento[0] && (
            <div className="rounded-2xl border border-teal-200 dark:border-teal-800 bg-gradient-to-br from-emerald-50 to-sky-50 dark:from-teal-950/60 dark:to-sky-950/50 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white shadow-xs">
                  <Award className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                    Mejor tarjeta para comprar hoy ({fmtDiaCorto(hoyLocalISO())})
                  </div>
                  <div className="mt-0.5 text-lg font-extrabold text-slate-900 dark:text-white">
                    {apalancamiento[0].nombre} · ~{apalancamiento[0].dias} días de plazo
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    Pago estimado: <strong>{apalancamiento[0].dueTxt}</strong> · Crédito disponible:{' '}
                    <strong className="tabular-nums">{fmtMXN(apalancamiento[0].disp)}</strong>
                  </div>
                </div>
              </div>
              <Badge variant="ok" className="self-start sm:self-center text-xs px-3 py-1">
                Máximo apalancamiento
              </Badge>
            </div>
          )}

          {/* Calculadora "Antes de Comprar" (Semáforo de Impacto) */}
          <SectionCard
            title="Calculadora «Antes de Comprar» (Semáforo de Impacto)"
            subtitle="Prueba un gasto antes de pasar la tarjeta para ver su efecto en tu liquidez y mejor tarjeta hoy"
            right={<Calculator className="h-4 w-4 text-teal-600" />}
          >
            {(() => {
              const simVal = Math.max(0, parseFloat(buySimAmount) || 0);
              const dispHoy = Number(data.kpis?.disponibleBanco) || 0;
              const pagoCorteTot = (data.tarjetas || []).reduce((s, t) => s + (Number(t.pagoCorte) || 0), 0);
              const libreAntes = dispHoy + NOMINA_PROMEDIO_MENSUAL - pagoCorteTot;
              const libreDespues = libreAntes - simVal;
              const best = apalancamiento[0];
              const sem =
                libreDespues >= 10000
                  ? { variant: 'ok' as const, label: 'Verde · Compra holgada' }
                  : libreDespues >= 3000
                  ? { variant: 'warn' as const, label: 'Ámbar · Modera gastos esta semana' }
                  : { variant: 'bad' as const, label: 'Rojo · Compromete tu colchón del mes' };
              return (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                  <div>
                    <label htmlFor="buy-sim-input" className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                      ¿Cuánto cuesta lo que vas a comprar? ($ MXN)
                    </label>
                    <input
                      id="buy-sim-input"
                      type="number"
                      min={0}
                      step={50}
                      value={buySimAmount}
                      onChange={(e) => setBuySimAmount(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-extrabold tabular-nums text-slate-900 dark:text-white focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 text-xs">
                    <div className="text-slate-500">Tu libre del mes quedaría en:</div>
                    <div className="text-base font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                      {fmtMXN(libreDespues)}{' '}
                      <span className="text-[11px] font-medium text-slate-500">(hoy: {fmtMXN(libreAntes)})</span>
                    </div>
                    {best && (
                      <div className="mt-1 text-[11px] text-teal-700 dark:text-teal-300 font-semibold">
                        Conviene: {best.nombre} (~{best.dias}d plazo)
                      </div>
                    )}
                  </div>
                  <div className="flex sm:justify-end">
                    <Badge variant={sem.variant} className="text-xs px-3 py-1.5">
                      {sem.label}
                    </Badge>
                  </div>
                </div>
              );
            })()}
          </SectionCard>

          {/* Gráfica de Utilización por Tarjeta vs. Meta Buró 30% */}
          <SectionCard
            title="Utilización por Tarjeta vs. Meta de Buró de Crédito (30%)"
            subtitle="La línea roja marca el 30% recomendado por tarjeta para optimizar tu score crediticio"
            right={
              <Badge variant={buroSeries.some((b) => b.uso >= 30) ? 'warn' : 'ok'}>
                {buroSeries.filter((b) => b.uso >= 30).length} sobre 30%
              </Badge>
            }
          >
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={buroSeries} layout="vertical" margin={{ top: 4, right: 24, left: 4, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" horizontal={false} />
                  <XAxis
                    type="number"
                    domain={[0, (dataMax: number) => Math.max(40, Math.ceil(dataMax / 10) * 10)]}
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="nombre"
                    width={110}
                    tick={{ fontSize: 10.5, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(val) => [`${val}%`, 'Utilización']}
                    contentStyle={{ borderRadius: 12, border: '1px solid rgba(148,163,184,0.3)', fontSize: 12 }}
                  />
                  <ReferenceLine
                    x={30}
                    stroke="#dc2626"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    label={{ value: 'Meta 30%', position: 'top', fill: '#dc2626', fontSize: 10.5, fontWeight: 700 }}
                  />
                  <Bar dataKey="uso" radius={[0, 6, 6, 0]} maxBarSize={16}>
                    {buroSeries.map((entry) => (
                      <Cell
                        key={entry.fullName}
                        fill={entry.uso >= 50 ? '#dc2626' : entry.uso >= 30 ? '#f59e0b' : '#10b981'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>

          <SectionCard
            title="Semáforo: ¿Qué tarjeta conviene usar hoy?"
            subtitle="Ordenado por días reales de financiamiento desde hoy hasta su próxima fecha límite"
          >
            <div className="space-y-3">
              {apalancamiento.map((a) => (
                <div key={a.nombre}>
                  <div className="flex items-center justify-between gap-2 text-xs mb-1">
                    <span className="inline-flex items-center gap-2 font-bold text-[#0a2540] dark:text-slate-100 truncate">
                      <BankLogo tarjeta={a.nombre} size="xs" />
                      <span className="truncate">
                        {a.nombre}{' '}
                        <span className="font-normal text-slate-500">
                          (corte día {a.corte} · pago est. {a.dueTxt})
                        </span>
                      </span>
                    </span>
                    <span className="shrink-0 font-extrabold tabular-nums text-[#0a2540] dark:text-white">
                      ~{a.dias} días
                    </span>
                  </div>
                  <ProgressBar
                    pct={(a.dias / maxDiasApal) * 100}
                    heightClass="h-2"
                    colorClass={a.dias >= 42 ? 'bg-emerald-500' : a.dias >= 30 ? 'bg-sky-500' : 'bg-amber-500'}
                  />
                </div>
              ))}
            </div>
          </SectionCard>

          <CardStrategyCard data={data} />

          <SectionCard title={`Estado de tus ${data.tarjetas.length} Tarjetas`}>
            <div className="overflow-x-auto -mx-2 px-2">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="py-2 pr-2 font-bold">Tarjeta</th>
                    <th className="py-2 px-2 text-right font-bold">Corte</th>
                    <th className="py-2 px-2 text-right font-bold">Límite</th>
                    <th className="py-2 px-2 text-right font-bold">Corte Cerr.</th>
                    <th className="py-2 px-2 text-right font-bold">En Curso</th>
                    <th className="py-2 px-2 text-right font-bold">MSI</th>
                    <th className="py-2 px-2 text-right font-bold">Total</th>
                    <th className="py-2 pl-2 text-right font-bold">% Uso</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {data.tarjetas.map((t) => {
                    const uso = t.limite > 0 ? (t.total / t.limite) * 100 : 0;
                    const enCurso = getEnCurso(t);
                    return (
                      <tr key={t.nombre}>
                        <td className="py-2 pr-2 font-bold text-[#0a2540] dark:text-white whitespace-nowrap">
                          <span className="inline-flex items-center gap-2">
                            <BankLogo tarjeta={t.nombre} size="sm" />
                            <span>{t.nombre}</span>
                          </span>
                        </td>
                        <td className="py-2 px-2 text-right tabular-nums text-slate-500">Día {t.corte}</td>
                        <td className="py-2 px-2 text-right tabular-nums text-slate-600 dark:text-slate-300">{fmtMXN(t.limite)}</td>
                        <td className="py-2 px-2 text-right tabular-nums">{fmtMXN(t.pagoCorte)}</td>
                        <td className="py-2 px-2 text-right tabular-nums text-sky-700 dark:text-sky-300">{fmtMXN(enCurso)}</td>
                        <td className="py-2 px-2 text-right tabular-nums">{fmtMXN(t.msi)}</td>
                        <td className="py-2 px-2 text-right font-extrabold tabular-nums text-slate-900 dark:text-white">
                          {fmtMXN(t.total)}
                        </td>
                        <td className="py-2 pl-2 text-right tabular-nums">
                          <Badge variant={uso >= 50 ? 'bad' : uso >= 30 ? 'warn' : 'ok'}>
                            {t.limite > 0 ? `${uso.toFixed(1)}%` : 'S/L'}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
      )}

      {/* ============================================================
          6. AJUSTES (API_URL, API_TOKEN, TEMA, CACHÉ, DEMO)
          ============================================================ */}
      {activeSubTab === 'ajustes' && (
        <div className="max-w-2xl mx-auto space-y-4">
          <SectionCard
            title="Conexión con Google Apps Script (Codigo_API.gs)"
            subtitle="Configura tu despliegue /exec y token secreto para sincronizar en vivo con Google Sheets y Drive"
            right={
              <Badge variant={config.demoMode ? 'warn' : 'ok'}>
                {config.demoMode ? 'Modo Demo' : 'Modo En Vivo'}
              </Badge>
            }
          >
            <div className="space-y-3.5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
                    API_URL (URL /exec de Apps Script)
                  </label>
                  {apiUrl.trim() && (
                    <button
                      type="button"
                      onClick={() => void handleCopyField('url', apiUrl)}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-teal-50 dark:hover:bg-teal-950/60 px-2 py-0.5 text-[11px] font-bold text-teal-700 dark:text-teal-300 transition cursor-pointer"
                    >
                      <Copy className="h-3 w-3" />
                      {copiedField === 'url' ? '¡Copiada!' : 'Copiar URL'}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Link2 className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="url"
                    value={apiUrl}
                    onChange={(e) => setApiUrl(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-3 py-2.5 text-sm text-slate-900 dark:text-white focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
                    API_TOKEN (Token secreto compartido)
                  </label>
                  {apiToken.trim() && (
                    <button
                      type="button"
                      onClick={() => void handleCopyField('token', apiToken)}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-teal-50 dark:hover:bg-teal-950/60 px-2 py-0.5 text-[11px] font-bold text-teal-700 dark:text-teal-300 transition cursor-pointer"
                    >
                      <Copy className="h-3 w-3" />
                      {copiedField === 'token' ? '¡Copiado!' : 'Copiar clave'}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type={showToken ? 'text' : 'password'}
                    value={apiToken}
                    onChange={(e) => setApiToken(e.target.value)}
                    placeholder="Tu API_TOKEN configurado en Codigo_API.gs"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-11 py-2.5 text-sm text-slate-900 dark:text-white focus:border-teal-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowToken((v) => !v)}
                    aria-label={showToken ? 'Ocultar clave' : 'Mostrar clave'}
                    title={showToken ? 'Ocultar clave' : 'Mostrar clave'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-500 hover:text-teal-700 dark:hover:text-teal-300 transition cursor-pointer"
                  >
                    {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {testResult && (
                <div
                  className={`flex items-start gap-2 rounded-xl p-3 text-xs font-semibold ${
                    testResult.type === 'ok'
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-900'
                      : 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900'
                  }`}
                >
                  {testResult.type === 'ok' ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  )}
                  <span>{testResult.text}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={testing}
                  onClick={() => void handleTestSettings()}
                  className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-700 to-sky-600 hover:from-teal-600 hover:to-sky-500 disabled:opacity-60 py-2.5 px-4 text-xs font-extrabold text-white transition cursor-pointer"
                >
                  {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                  Probar y guardar conexión
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onSaveConfig({ apiUrl: apiUrl.trim(), apiToken: apiToken.trim(), demoMode: true });
                    setTestResult({ type: 'ok', text: 'Modo Demo activado con datos de ejemplo locales.' });
                  }}
                  className="flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 py-2.5 px-4 text-xs font-bold text-slate-700 dark:text-slate-200 transition cursor-pointer"
                >
                  <PlayCircle className="h-4 w-4 text-amber-500" />
                  Usar Modo Demo
                </button>
              </div>
            </div>
          </SectionCard>

          <SectionCard title="Preferencias, Caché y Sincronización">
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between gap-3 py-1">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">Apariencia</div>
                  <div className="text-slate-500">Alternar entre modo claro y modo oscuro</div>
                </div>
                <button
                  type="button"
                  onClick={onToggleDarkMode}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-sky-600" />}
                  {darkMode ? 'Modo Claro' : 'Modo Oscuro'}
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 py-1 border-t border-slate-100 dark:border-slate-800 pt-3">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">Sincronización y recarga forzada</div>
                  <div className="text-slate-500">Última actualización: {fmtHoraSync(lastSyncedAt)} · Purga cachés de Sheets/CSV y SW</div>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={syncingNow}
                    onClick={async () => {
                      setSyncingNow(true);
                      try {
                        await onManualSync();
                      } finally {
                        setSyncingNow(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-teal-300 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/50 hover:bg-teal-100 dark:hover:bg-teal-900/50 disabled:opacity-50 px-3 py-2 font-bold text-teal-800 dark:text-teal-200 cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${syncingNow ? 'animate-spin' : ''}`} />
                    Sincronizar
                  </button>
                  <button
                    type="button"
                    disabled={syncingNow}
                    onClick={async () => {
                      setSyncingNow(true);
                      try {
                        await onForceReload();
                      } finally {
                        setSyncingNow(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 hover:bg-teal-600 disabled:opacity-50 px-3 py-2 font-bold text-white cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${syncingNow ? 'animate-spin' : ''}`} />
                    Forzar recarga de datos
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 py-1 border-t border-slate-100 dark:border-slate-800 pt-3">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">Limpiar caché local</div>
                  <div className="text-slate-500">Borra el JSON en caché del navegador y Service Worker sin afectar Google Sheets</div>
                </div>
                <button
                  type="button"
                  onClick={onClearCache}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 px-3 py-2 font-bold hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Limpiar caché
                </button>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            title="Mapa de Recursos Google Workspace"
            subtitle="Referencias fijas de solo lectura integradas en Codigo_API.gs"
          >
            <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
              <li>
                <strong>Hoja maestra:</strong> Control_Financiero_Irvin_Cano{' '}
                <code className="font-mono text-[11px] text-teal-700 dark:text-teal-300">1tECVkHfVEqOleWbZ_e5O_Z84ZfvU57GzWd9z4WJsvz0</code>
              </li>
              <li>
                <strong>Cortes conciliados (V2):</strong> Control_Financiero_Irvin_Cano_V2{' '}
                <code className="font-mono text-[11px] text-teal-700 dark:text-teal-300">1-qNKis8co_yBVjAVA4JU1tYV7nx7MPJRdrwICInuBNg</code>
              </li>
              <li>
                <strong>Estados de Cuenta:</strong>{' '}
                <code className="font-mono text-[11px] text-teal-700 dark:text-teal-300">13CZMpTvW1s7ND5uHxvgUTy2oDEM5zCiU</code>
              </li>
              <li>
                <strong>Carpeta raíz Drive:</strong>{' '}
                <code className="font-mono text-[11px] text-teal-700 dark:text-teal-300">1pBrf70ISBLpMRAhfbi2fBfSy61yddibx</code>
              </li>
              <li>
                <strong>Respaldo Código App:</strong>{' '}
                <code className="font-mono text-[11px] text-teal-700 dark:text-teal-300">1FVBNMVylUdkzv4qTAtT39QohJtUelsMN</code>
              </li>
            </ul>
          </SectionCard>
        </div>
      )}
    </div>
  );
}
