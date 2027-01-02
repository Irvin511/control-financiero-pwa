import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  CalendarDays,
  CloudOff,
  Download,
  Eye,
  EyeOff,
  Grid2x2,
  LayoutDashboard,
  Moon,
  Plus,
  RefreshCw,
  Search,
  Sun,
  WifiOff,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import type {
  AppConfig,
  ApplyStatementExtractPayload,
  CloseMonthPayload,
  CloseMonthResult,
  DashboardData,
  FinancialCoachResult,
  GeminiStatementAnalysis,
  IdentifyStatementResult,
  IngresoPayload,
  MainNavTab,
  MonthCloseSnapshot,
  MoreSubTab,
  MovimientoContado,
  OfflineQueueItem,
  PagoPayload,
  PrefillPago,
  ReceiptScanResult,
  RecordatorioPago,
  RegisterSubTab,
  StatementsResponse,
  SyncGoogleTasksResult,
  TicketPayload,
  UpdateTicketPayload,
} from './types/finance';
import { DEMO_DASHBOARD_DATA, DEMO_STATEMENTS_DATA } from './data/demoData';
import {
  fetchDashboard,
  fetchStatements,
  isConfigReady,
  loadCachedCoach,
  loadCachedDashboard,
  loadCachedStatements,
  loadClosingHistory,
  loadConfig,
  loadOfflineQueue,
  postAnalyzeReceipt,
  postAnalyzeStatement,
  postApplyStatementExtract,
  postCloseMonth,
  postDeleteTicket,
  postEmailReminder,
  postEnsurePeriodFolder,
  postFinancialCoach,
  postIdentifyStatement,
  postIngreso,
  postPagoTDC,
  postSyncGoogleTasks,
  postTagStatement,
  postTicket,
  postUpdateTicket,
  postUploadStatement,
  purgeAllRuntimeCaches,
  saveCachedCoach,
  saveCachedDashboard,
  saveCachedStatements,
  saveClosingHistory,
  saveConfig,
  saveOfflineQueue,
} from './services/api';
import { buildRecordatoriosFromTarjetas, fmtHoraSync, fmtMXN, hoyLocalISO, periodoActualYYYYMM } from './utils/format';
import { SetupWizard } from './components/SetupWizard';
import { DashboardView } from './components/DashboardView';
import { DailyExpensesView } from './components/DailyExpensesView';
import { RegisterView } from './components/RegisterView';
import { PaymentsAndPdfsView } from './components/PaymentsAndPdfsView';
import { MoreViews } from './components/MoreViews';
import { EditTicketModal } from './components/EditTicketModal';
import { GlobalSearchModal } from './components/GlobalSearchModal';

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma !== -1 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo PDF seleccionado.'));
    reader.readAsDataURL(file);
  });
}

export default function App() {
  const [config, setConfig] = useState<AppConfig>(() => {
    const saved = loadConfig();
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('preview') === '1' && !isConfigReady(saved)) {
        return { ...saved, demoMode: true };
      }
    }
    return saved;
  });
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof document === 'undefined') return false;
    return document.documentElement.classList.contains('dark');
  });
  const [privacyMode, setPrivacyMode] = useState<boolean>(false);
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueueItem[]>(() => loadOfflineQueue());
  const [flushingQueue, setFlushingQueue] = useState<boolean>(false);
  const [installPrompt, setInstallPrompt] = useState<{
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: string }>;
  } | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(
        e as unknown as { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
      );
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  // Navegación principal (5 accesos inferiores fijos)
  const [mainTab, setMainTab] = useState<MainNavTab>('dashboard');
  const [moreSubTab, setMoreSubTab] = useState<MoreSubTab>('deudas');
  const [registerSubTab, setRegisterSubTab] = useState<RegisterSubTab>('ticket');
  const [prefillPago, setPrefillPago] = useState<PrefillPago | null>(null);

  // Instant load desde caché local (<0.3s)
  const initialCache = useMemo(() => loadCachedDashboard(), []);
  const [data, setData] = useState<DashboardData>(() => {
    if (config.demoMode) return structuredClone(DEMO_DASHBOARD_DATA);
    return initialCache?.data || structuredClone(DEMO_DASHBOARD_DATA);
  });
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() =>
    config.demoMode ? new Date().toISOString() : initialCache?.updatedAt || null
  );
  const [syncing, setSyncing] = useState<boolean>(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  // Estados de cuenta PDF (Drive)
  const [statements, setStatements] = useState<StatementsResponse | null>(() =>
    config.demoMode ? structuredClone(DEMO_STATEMENTS_DATA) : loadCachedStatements()
  );
  const [statementsLoading, setStatementsLoading] = useState<boolean>(false);
  const [statementsError, setStatementsError] = useState<string | null>(null);

  // Editor rápido de tickets, Coach Financiero con Gemini e Historial de Cierres Mensuales
  const [editingTicket, setEditingTicket] = useState<MovimientoContado | null>(null);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [coachResult, setCoachResult] = useState<FinancialCoachResult | null>(() => loadCachedCoach());
  const [coachLoading, setCoachLoading] = useState<boolean>(false);
  const [coachError, setCoachError] = useState<string | null>(null);
  const [closingHistory, setClosingHistory] = useState<MonthCloseSnapshot[]>(() => loadClosingHistory());

  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => {
      setToast((curr) => (curr && curr.text === text ? null : curr));
    }, 4500);
  }, []);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle('dark', next);
      try {
        localStorage.setItem('cf_irvin_theme', next ? 'dark' : 'light');
      } catch {
        // Ignorar
      }
      return next;
    });
  }, []);

  const needsSetup = !config.demoMode && !isConfigReady(config);

  // Sincronización en vivo desde Google Sheets
  const syncDashboard = useCallback(
    async (cfgToUse: AppConfig = config, options?: { force?: boolean }) => {
      if (cfgToUse.demoMode) {
        if (options?.force) {
          setData(structuredClone(DEMO_DASHBOARD_DATA));
        }
        setLastSyncedAt(new Date().toISOString());
        setSyncError(null);
        return;
      }
      if (!isConfigReady(cfgToUse)) return;
      setSyncing(true);
      setSyncError(null);
      try {
        const live = await fetchDashboard(cfgToUse, options);
        setData(live);
        const ts = saveCachedDashboard(live);
        setLastSyncedAt(ts);
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : 'Error de red al sincronizar con Google Sheets.');
      } finally {
        setSyncing(false);
      }
    },
    [config]
  );

  // Recarga forzada: purga cachés locales y de SW (Sheets/CSV) y vuelve a pedir datos frescos con _ts
  const handleForceReloadData = useCallback(async () => {
    setSyncing(true);
    try {
      await purgeAllRuntimeCaches();
      setLastSyncedAt(null);
      if (config.demoMode) {
        setData(structuredClone(DEMO_DASHBOARD_DATA));
        setStatements(structuredClone(DEMO_STATEMENTS_DATA));
        setLastSyncedAt(new Date().toISOString());
        setSyncError(null);
        showToast('ok', 'Caché purgado y datos recargados (Modo Demo actualizado).');
        return;
      }
      if (!isConfigReady(config)) return;
      const live = await fetchDashboard(config, { force: true });
      setData(live);
      const ts = saveCachedDashboard(live);
      setLastSyncedAt(ts);
      setSyncError(null);
      if (statements) {
        try {
          const freshSt = await fetchStatements(config, statements.periodoActivo, { force: true });
          setStatements(freshSt);
          saveCachedStatements(freshSt);
        } catch {
          // Mantener tablero sincronizado aunque Drive falle temporalmente
        }
      }
      showToast('ok', 'Caché purgado y datos actualizados en vivo desde Google Sheets.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al forzar recarga de datos.';
      setSyncError(msg);
      showToast('err', msg);
    } finally {
      setSyncing(false);
    }
  }, [config, showToast, statements]);

  // Sincronización en segundo plano al abrir (sin caché HTTP)
  useEffect(() => {
    if (needsSetup || config.demoMode || !isConfigReady(config)) return;
    let cancelled = false;
    fetchDashboard(config, { force: true })
      .then((live) => {
        if (cancelled) return;
        setData(live);
        const ts = saveCachedDashboard(live);
        setLastSyncedAt(ts);
        setSyncError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setSyncError(err instanceof Error ? err.message : 'Error de red al sincronizar con Google Sheets.');
      });
    return () => {
      cancelled = true;
    };
  }, [needsSetup, config]);

  const syncStatements = useCallback(
    async (periodo?: string) => {
      if (config.demoMode) {
        setStatements((prev) => {
          const base = prev || structuredClone(DEMO_STATEMENTS_DATA);
          const targetPeriodo = periodo || base.periodoActivo;
          const folder = base.carpetas.find((c) => c.periodo === targetPeriodo);
          const files = folder ? folder.archivos : [];
          const cobertura = data.tarjetas.map((t) => {
            const digits = t.nombre.match(/\((\d{4})\)/)?.[1] || '';
            const lowerCard = t.nombre.toLowerCase();
            const found =
              files.find(
                (f) =>
                  (digits && f.name.includes(digits)) ||
                  (lowerCard.includes('vexi') && f.name.toLowerCase().includes('vexi')) ||
                  (lowerCard.includes('mercado pago') && f.name.toLowerCase().includes('mercado-pago')) ||
                  (lowerCard.includes('costco') && f.name.toLowerCase().includes('costco'))
              ) || null;
            return { tarjeta: t.nombre, cubierto: Boolean(found), archivo: found };
          });
          const cubiertas = cobertura.filter((c) => c.cubierto).length;
          return {
            ...base,
            periodoActivo: targetPeriodo,
            cobertura,
            resumenCobertura: {
              totalTarjetas: cobertura.length,
              cubiertas,
              faltantes: Math.max(0, cobertura.length - cubiertas),
            },
          };
        });
        return;
      }

      if (!isConfigReady(config)) return;
      setStatementsLoading(true);
      setStatementsError(null);
      try {
        const res = await fetchStatements(config, periodo);
        setStatements(res);
        saveCachedStatements(res);
      } catch (err) {
        setStatementsError(err instanceof Error ? err.message : 'No se pudieron leer las carpetas de Drive.');
      } finally {
        setStatementsLoading(false);
      }
    },
    [config, data.tarjetas]
  );

  const handleSaveConfig = useCallback(
    (nextCfg: AppConfig) => {
      saveConfig(nextCfg);
      setConfig(nextCfg);
      if (nextCfg.demoMode) {
        setData(structuredClone(DEMO_DASHBOARD_DATA));
        setStatements(structuredClone(DEMO_STATEMENTS_DATA));
        setLastSyncedAt(new Date().toISOString());
        setSyncError(null);
        showToast('ok', 'Modo Demo activado con datos de ejemplo.');
      } else {
        void syncDashboard(nextCfg);
        showToast('ok', 'Configuración guardada. Sincronizando en vivo...');
      }
    },
    [showToast, syncDashboard]
  );

  const handleEnterDemo = useCallback(() => {
    handleSaveConfig({ ...config, demoMode: true });
  }, [config, handleSaveConfig]);

  // Recordatorios derivados (en vivo desde API o calculados desde notas de tarjetas)
  const recordatorios: RecordatorioPago[] = useMemo(
    () => buildRecordatoriosFromTarjetas(data.tarjetas || [], data.recordatorios),
    [data.tarjetas, data.recordatorios]
  );

  const urgentesCount = useMemo(
    () => recordatorios.filter((r) => r.diasRestantes <= 5).length,
    [recordatorios]
  );

  const handleQuickPay = useCallback((prefill: PrefillPago) => {
    setPrefillPago(prefill);
    setRegisterSubTab('pago');
    setMainTab('registrar');
  }, []);

  // --- MUTACIONES CON ACTUALIZACIÓN OPTIMISTA + RESINCRONIZACIÓN ---
  const handleSubmitTicket = useCallback(
    async (payload: TicketPayload): Promise<{ ok: boolean; message: string }> => {
      const isRefund = Boolean(payload.esDevolucion) || payload.monto < 0;
      const signedMonto = isRefund ? -Math.abs(payload.monto) : Math.abs(payload.monto);
      const effectivePayload: TicketPayload = {
        ...payload,
        monto: signedMonto,
        tipoPago: isRefund ? 'Contado' : payload.tipoPago,
        plazo: isRefund ? 1 : payload.plazo,
        esDevolucion: isRefund || undefined,
      };

      // Actualización optimista inmediata
      const optimisticId = `${isRefund ? 'DEV' : 'TMP'}-${Date.now()}`;
      setData((prev) => {
        const next = structuredClone(prev);
        if (!isRefund && effectivePayload.tipoPago === 'MSI') {
          const card = next.tarjetas.find((t) => t.nombre === effectivePayload.tarjeta);
          if (card) {
            card.msi = Math.round((card.msi + signedMonto) * 100) / 100;
            card.total = Math.round((card.total + signedMonto) * 100) / 100;
          }
          next.kpis.comprasMSIActivas = (next.kpis.comprasMSIActivas || 0) + 1;
        } else {
          next.movimientosContado.unshift({
            id: optimisticId,
            fecha: effectivePayload.fecha,
            tarjeta: effectivePayload.tarjeta,
            concepto: effectivePayload.concepto,
            categoria: effectivePayload.categoria,
            monto: signedMonto,
            tipoPago: effectivePayload.tipoPago,
            periodo: effectivePayload.fecha.slice(0, 7),
            ambito: effectivePayload.ambito,
            notas: effectivePayload.notas,
          });
          next.totalContado = Math.round((next.totalContado + signedMonto) * 100) / 100;
          if (effectivePayload.tarjeta === 'Efectivo / Débito') {
            next.kpis.gastosBancoDirecto += signedMonto;
            next.kpis.disponibleBanco -= signedMonto;
          } else {
            const card = next.tarjetas.find((t) => t.nombre === effectivePayload.tarjeta);
            if (card) {
              card.enCurso = Math.round(((card.enCurso || 0) + signedMonto) * 100) / 100;
              card.total = Math.round((card.total + signedMonto) * 100) / 100;
            }
          }
        }
        if (effectivePayload.ambito === 'Negocio - SnackPaws') {
          next.snackPaws.gastos = Math.round((next.snackPaws.gastos + signedMonto) * 100) / 100;
        }
        return next;
      });

      if (config.demoMode) {
        const msg = `${isRefund ? 'Devolución guardada' : 'Guardado'} en Modo Demo (${effectivePayload.concepto} · ${fmtMXN(signedMonto)}).`;
        showToast('ok', msg);
        return { ok: true, message: msg };
      }

      try {
        const res = await postTicket(config, effectivePayload);
        const msg = isRefund
          ? `Devolución / reembolso aplicado en Sheets (${res.idTicket} · ${fmtMXN(signedMonto)}).`
          : `Ticket guardado en Google Sheets (${res.idTicket} · Corte ${res.periodoCorte}).`;
        showToast('ok', msg);
        void syncDashboard(config);
        return { ok: true, message: msg };
      } catch (err) {
        // Si falló por red/offline, encolar automáticamente para sincronizar al volver la señal
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          const item: OfflineQueueItem = {
            id: `Q-${Date.now()}`,
            action: 'ticket',
            label: `${effectivePayload.concepto} (${fmtMXN(signedMonto)})`,
            createdAt: new Date().toISOString(),
            payload: effectivePayload,
          };
          setOfflineQueue((prev) => {
            const next = [...prev, item];
            saveOfflineQueue(next);
            return next;
          });
          const msg = `Sin conexión: "${effectivePayload.concepto}" guardado en cola offline. Se enviará a Sheets al recuperar internet.`;
          showToast('ok', msg);
          return { ok: true, message: msg };
        }
        const rawMsg = err instanceof Error ? err.message : 'Error al guardar ticket.';
        const msg =
          isRefund && rawMsg.toLowerCase().includes('mayor a 0')
            ? 'Para guardar devoluciones en vivo, actualiza tu Codigo.gs en Apps Script con la versión más reciente de Drive y publica Nueva versión.'
            : rawMsg;
        showToast('err', msg);
        void syncDashboard(config);
        return { ok: false, message: msg };
      }
    },
    [config, showToast, syncDashboard]
  );

  const flushOfflineQueue = useCallback(async () => {
    if (config.demoMode || !isConfigReady(config) || offlineQueue.length === 0) return;
    setFlushingQueue(true);
    const remaining: OfflineQueueItem[] = [];
    let syncedCount = 0;
    for (const item of offlineQueue) {
      try {
        if (item.action === 'ticket') await postTicket(config, item.payload as TicketPayload);
        else if (item.action === 'pago') await postPagoTDC(config, item.payload as PagoPayload);
        else if (item.action === 'ingreso') await postIngreso(config, item.payload as IngresoPayload);
        syncedCount++;
      } catch {
        remaining.push(item);
      }
    }
    setOfflineQueue(remaining);
    saveOfflineQueue(remaining);
    setFlushingQueue(false);
    if (syncedCount > 0) {
      showToast('ok', `Cola offline sincronizada: ${syncedCount} movimiento(s) enviados a Google Sheets.`);
      void syncDashboard(config);
    }
  }, [config, offlineQueue, showToast, syncDashboard]);

  useEffect(() => {
    const onOnline = () => {
      void flushOfflineQueue();
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [flushOfflineQueue]);

  const handleScanReceipt = useCallback(
    async (file: File): Promise<{ ok: boolean; result?: ReceiptScanResult; error?: string }> => {
      if (config.demoMode) {
        const demoReceipt: ReceiptScanResult = {
          ok: true,
          fecha: hoyLocalISO(),
          concepto: 'STARBUCKS NARVARTE (OCR DEMO)',
          monto: 128,
          tarjeta: 'Vexi Amex (7032)',
          tipoPago: 'Contado',
          plazo: 1,
          categoria: 'Starbucks',
          cajita: 'Gustos y Café',
          ambito: 'Personal',
          notas: `Leído de ${file.name} (Vista previa sin modificar Sheets)`,
        };
        return { ok: true, result: demoReceipt };
      }
      try {
        const base64Data = await fileToBase64(file);
        const res = await postAnalyzeReceipt(config, {
          mimeType: file.type || 'image/jpeg',
          base64Data,
        });
        return { ok: true, result: res };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error al leer foto del ticket con Gemini.';
        showToast('err', msg);
        return { ok: false, error: msg };
      }
    },
    [config, showToast]
  );

  const handleSubmitPago = useCallback(
    async (payload: PagoPayload): Promise<{ ok: boolean; message: string }> => {
      // Actualización optimista inmediata
      setData((prev) => {
        const next = structuredClone(prev);
        const card = next.tarjetas.find((t) => t.nombre === payload.tarjeta);
        if (card) {
          card.pagoCorte = Math.max(0, Math.round((card.pagoCorte - payload.monto) * 100) / 100);
          card.total = Math.max(0, Math.round((card.total - payload.monto) * 100) / 100);
        }
        next.kpis.pagosTDCTotal = Math.round((next.kpis.pagosTDCTotal + payload.monto) * 100) / 100;
        next.kpis.disponibleBanco = Math.round((next.kpis.disponibleBanco - payload.monto) * 100) / 100;
        next.kpis.pagoUltimoCorte = Math.max(0, Math.round((next.kpis.pagoUltimoCorte - payload.monto) * 100) / 100);
        return next;
      });

      if (config.demoMode) {
        const msg = `Pago simulado en Modo Demo (${payload.tarjeta} · ${fmtMXN(payload.monto)}).`;
        showToast('ok', msg);
        return { ok: true, message: msg };
      }

      try {
        const res = await postPagoTDC(config, payload);
        const msg = `Pago registrado (${res.idPago} · ${res.tarjeta} · ${fmtMXN(res.monto)}).`;
        showToast('ok', msg);
        void syncDashboard(config);
        return { ok: true, message: msg };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error al registrar pago.';
        showToast('err', msg);
        void syncDashboard(config);
        return { ok: false, message: msg };
      }
    },
    [config, showToast, syncDashboard]
  );

  const handleSubmitIngreso = useCallback(
    async (payload: IngresoPayload): Promise<{ ok: boolean; message: string }> => {
      setData((prev) => {
        const next = structuredClone(prev);
        if (payload.tipo === 'Recarga Sí Vale') {
          next.kpis.saldoSiVale = Math.round((next.kpis.saldoSiVale + payload.monto) * 100) / 100;
        } else if (payload.tipo === 'Venta SnackPaws') {
          next.snackPaws.ventas = Math.round((next.snackPaws.ventas + payload.monto) * 100) / 100;
          next.kpis.disponibleBanco = Math.round((next.kpis.disponibleBanco + payload.monto) * 100) / 100;
        } else {
          next.kpis.ingresoNeto = Math.round((next.kpis.ingresoNeto + payload.monto) * 100) / 100;
          next.kpis.disponibleBanco = Math.round((next.kpis.disponibleBanco + payload.monto) * 100) / 100;
        }
        return next;
      });

      if (config.demoMode) {
        const msg = `Ingreso simulado en Modo Demo (${payload.tipo} · ${fmtMXN(payload.monto)}).`;
        showToast('ok', msg);
        return { ok: true, message: msg };
      }

      try {
        const res = await postIngreso(config, payload);
        const msg = `Ingreso guardado en Google Sheets (${res.tipo} · ${fmtMXN(res.monto)}).`;
        showToast('ok', msg);
        void syncDashboard(config);
        return { ok: true, message: msg };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error al guardar ingreso.';
        showToast('err', msg);
        void syncDashboard(config);
        return { ok: false, message: msg };
      }
    },
    [config, showToast, syncDashboard]
  );

  const handleEnsureCurrentMonthFolder = useCallback(
    async (periodo: string) => {
      if (config.demoMode) {
        setStatements((prev) => {
          const base = prev ? structuredClone(prev) : structuredClone(DEMO_STATEMENTS_DATA);
          if (!base.carpetas.some((c) => c.periodo === periodo)) {
            base.carpetas.unshift({
              id: `demo-${periodo}`,
              periodo,
              url: base.rootFolderUrl,
              totalArchivos: 0,
              archivos: [],
            });
          }
          base.periodoActivo = periodo;
          return base;
        });
        await syncStatements(periodo);
        showToast('ok', `Carpeta ${periodo} lista (Modo Demo).`);
        return;
      }

      try {
        await postEnsurePeriodFolder(config, periodo);
        await syncStatements(periodo);
        showToast('ok', `Carpeta ${periodo} lista en Google Drive.`);
      } catch (err) {
        showToast('err', err instanceof Error ? err.message : 'No se pudo crear la carpeta del mes.');
      }
    },
    [config, showToast, syncStatements]
  );

  const handleUploadPdf = useCallback(
    async ({
      periodo,
      tarjeta,
      file,
      onProgress,
    }: {
      periodo: string;
      tarjeta: string;
      file: File;
      onProgress: (pct: number) => void;
    }): Promise<{ ok: boolean; message: string; fileId?: string; viewUrl?: string; tarjeta?: string }> => {
      onProgress(25);
      const base64Data = await fileToBase64(file);
      onProgress(55);

      if (config.demoMode) {
        const resolvedCard =
          tarjeta === 'AUTO' ? (data.tarjetas[0]?.nombre || 'Volaris INVEX 0 (7074)') : tarjeta;
        const cleanName = `${resolvedCard.replace(/[^a-zA-Z0-9]+/g, '_')}_${periodo}.pdf`;
        const demoFileId = `demo-up-${Date.now()}`;
        onProgress(95);
        setStatements((prev) => {
          const next = prev ? structuredClone(prev) : structuredClone(DEMO_STATEMENTS_DATA);
          let folder = next.carpetas.find((c) => c.periodo === periodo);
          if (!folder) {
            folder = {
              id: `demo-${periodo}`,
              periodo,
              url: next.rootFolderUrl,
              totalArchivos: 0,
              archivos: [],
            };
            next.carpetas.unshift(folder);
          }
          const newFile = {
            id: demoFileId,
            name: cleanName,
            url: next.rootFolderUrl,
            size: file.size,
            mimeType: 'application/pdf',
            updated: new Date().toISOString(),
          };
          folder.archivos.unshift(newFile);
          folder.totalArchivos = folder.archivos.length;
          next.periodoActivo = periodo;
          next.cobertura = next.cobertura.map((c) =>
            c.tarjeta === resolvedCard ? { ...c, cubierto: true, archivo: newFile } : c
          );
          const cub = next.cobertura.filter((c) => c.cubierto).length;
          next.resumenCobertura = {
            totalTarjetas: next.cobertura.length,
            cubiertas: cub,
            faltantes: Math.max(0, next.cobertura.length - cub),
          };
          return next;
        });
        const msg =
          tarjeta === 'AUTO'
            ? `Simulado en Modo Demo: auto-detectado como ${resolvedCard} (${cleanName}).`
            : `Simulado en Modo Demo: ${cleanName} agregado a ${periodo}.`;
        showToast('ok', msg);
        return { ok: true, message: msg, fileId: demoFileId, tarjeta: resolvedCard };
      }

      try {
        onProgress(75);
        const res = await postUploadStatement(config, {
          periodo,
          tarjeta,
          fileName: file.name,
          mimeType: file.type || 'application/pdf',
          base64Data,
        });
        onProgress(95);
        await syncStatements(periodo);
        const msg =
          res.message ||
          `Subido a Drive: ${res.fileName} en Estados de Cuenta / ${res.periodo}.`;
        showToast('ok', msg);
        return {
          ok: true,
          message: msg,
          fileId: res.fileId,
          viewUrl: res.viewUrl,
          tarjeta: res.tarjeta || (tarjeta !== 'AUTO' ? tarjeta : ''),
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error al subir PDF a Drive.';
        showToast('err', msg);
        return { ok: false, message: msg };
      }
    },
    [config, data.tarjetas, showToast, syncStatements]
  );

  const handleIdentifyPdf = useCallback(
    async ({
      fileId,
      periodo,
      renombrar = true,
    }: {
      fileId: string;
      periodo: string;
      renombrar?: boolean;
    }): Promise<IdentifyStatementResult> => {
      if (config.demoMode) {
        const fallbackCard = data.tarjetas[0]?.nombre || 'Plata Card (6898)';
        const cleanName = `${fallbackCard.replace(/[^a-zA-Z0-9]+/g, '_')}_${periodo}.pdf`;
        return {
          ok: true,
          matched: true,
          fileId,
          oldName: 'Estado de Cuenta.pdf',
          fileName: cleanName,
          renamed: renombrar,
          tarjeta: fallbackCard,
          periodoCorte: periodo,
          message: `Demo: identificado como ${fallbackCard} y ordenado como ${cleanName}.`,
        };
      }

      try {
        return await postIdentifyStatement(config, { fileId, periodo, renombrar });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error al identificar PDF con Gemini.';
        return {
          ok: false,
          error: msg,
          matched: false,
          fileId,
          oldName: '',
          fileName: '',
          tarjeta: '',
          message: msg,
        };
      }
    },
    [config, data.tarjetas]
  );

  const handleAnalyzePdf = useCallback(
    async ({
      fileId,
      tarjeta,
      periodo,
    }: {
      fileId: string;
      tarjeta: string;
      periodo: string;
    }): Promise<{ ok: boolean; analysis?: GeminiStatementAnalysis; error?: string }> => {
      if (config.demoMode) {
        const card = data.tarjetas.find((t) => t.nombre === tarjeta);
        const demoAnalysis: GeminiStatementAnalysis = {
          ok: true,
          fileId,
          fileName: `${tarjeta.replace(/[^a-zA-Z0-9]+/g, '_')}_${periodo}.pdf`,
          modelo: 'gemini-2.5-flash (simulación demo)',
          tarjeta,
          periodoCorte: periodo,
          fechaCorte: '26-nov-2026',
          fechaLimitePago: '16-dic-2026',
          pagoParaNoGenerarIntereses: card?.pagoCorte || 1845.5,
          pagoMinimo: 250,
          saldoTotal: card?.total || 4200,
          saldoMsiDetectado: card?.msi || 1823.78,
          resumenBreve:
            'Vista previa simulada (sin modificar tu Sheet original). En modo en vivo, Gemini 2.5 Flash lee tu PDF real desde Drive y concilia automáticamente contra tus Tickets.',
          conciliacion: {
            totalPdf: 3,
            coincidentes: 1,
            faltantes: 1,
            duplicados: 1,
          },
          comprasContado: [
            {
              fecha: `${periodo}-03`,
              concepto: 'Check up médico (ya en Tickets)',
              monto: 875,
              categoria: 'Salud y Bienestar',
              cajita: 'Salud y Personal',
              ambito: 'Personal',
              posibleDuplicado: true,
              estadoConciliacion: 'coincide',
            },
            {
              fecha: `${periodo}-05`,
              concepto: 'WALMART SUPERCENTER (Faltante)',
              monto: 642.5,
              categoria: 'Comida / Súper',
              cajita: 'Despensa y Comida',
              ambito: 'Personal',
              posibleDuplicado: false,
              estadoConciliacion: 'faltante',
            },
            {
              fecha: `${periodo}-05`,
              concepto: 'STARBUCKS REFORMA (Cargo repetido)',
              monto: 118,
              categoria: 'Starbucks',
              cajita: 'Gustos y Café',
              ambito: 'Personal',
              posibleDuplicado: true,
              estadoConciliacion: 'posible_duplicado',
            },
          ],
          comprasMsi: [
            {
              concepto: 'Compra ejemplo MSI',
              cuotaActual: 3,
              plazoTotal: 6,
              pagoMensual: 607.93,
              saldoPendiente: 1823.78,
              montoOriginal: 3647.57,
            },
          ],
        };
        return { ok: true, analysis: demoAnalysis };
      }

      try {
        const res = await postAnalyzeStatement(config, { fileId, tarjeta, periodo });
        // Refrescar checklist en segundo plano porque Gemini etiquetó la tarjeta detectada en Drive
        void syncStatements(periodo);
        return { ok: true, analysis: res };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error al analizar PDF con Gemini.';
        showToast('err', msg);
        return { ok: false, error: msg };
      }
    },
    [config, data.tarjetas, showToast, syncStatements]
  );

  const handleTagPdf = useCallback(
    async ({
      fileId,
      tarjeta,
      periodo,
      renombrar,
    }: {
      fileId: string;
      tarjeta: string;
      periodo: string;
      renombrar?: boolean;
    }): Promise<{ ok: boolean; message: string }> => {
      if (config.demoMode) {
        const cleanName = `${tarjeta.replace(/[^a-zA-Z0-9]+/g, '_')}_${periodo}.pdf`;
        setStatements((prev) => {
          if (!prev) return prev;
          const next = structuredClone(prev);
          const folder = next.carpetas.find((c) => c.periodo === periodo);
          const fileObj = folder?.archivos.find((f) => f.id === fileId) || null;
          if (!fileObj) return prev;
          if (renombrar) {
            fileObj.name = cleanName;
          }
          next.cobertura = next.cobertura.map((c) =>
            c.tarjeta === tarjeta ? { ...c, cubierto: true, archivo: fileObj } : c
          );
          const cub = next.cobertura.filter((c) => c.cubierto).length;
          next.resumenCobertura = {
            totalTarjetas: next.cobertura.length,
            cubiertas: cub,
            faltantes: Math.max(0, next.cobertura.length - cub),
          };
          return next;
        });
        const msg = renombrar
          ? `Simulado en Modo Demo: PDF renombrado a ${cleanName}.`
          : `Simulado en Modo Demo: PDF vinculado a ${tarjeta}.`;
        showToast('ok', msg);
        return { ok: true, message: msg };
      }

      try {
        const res = await postTagStatement(config, { fileId, tarjeta, renombrar, periodo });
        await syncStatements(periodo);
        showToast('ok', res.message);
        return { ok: true, message: res.message };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'No se pudo vincular el PDF a la tarjeta.';
        showToast('err', msg);
        return { ok: false, message: msg };
      }
    },
    [config, showToast, syncStatements]
  );

  const handleUpdateTicket = useCallback(
    async (payload: UpdateTicketPayload): Promise<{ ok: boolean; message: string }> => {
      setData((prev) => {
        const next = structuredClone(prev);
        const idx = next.movimientosContado.findIndex((m) => m.id === payload.id);
        if (idx !== -1) {
          const old = next.movimientosContado[idx];
          const delta = payload.monto - (Number(old.monto) || 0);
          next.movimientosContado[idx] = {
            ...old,
            fecha: payload.fecha,
            tarjeta: payload.tarjeta,
            concepto: payload.concepto,
            categoria: payload.categoria,
            monto: payload.monto,
            ambito: payload.ambito,
            notas: payload.notas,
          };
          next.totalContado = Math.round((next.totalContado + delta) * 100) / 100;
        }
        return next;
      });

      if (config.demoMode) {
        const msg = `Ticket actualizado en Modo Demo (${payload.concepto} · ${fmtMXN(payload.monto)}).`;
        showToast('ok', msg);
        return { ok: true, message: msg };
      }

      try {
        const res = await postUpdateTicket(config, payload);
        showToast('ok', res.message);
        void syncDashboard(config);
        return { ok: true, message: res.message };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'No se pudo actualizar el ticket.';
        showToast('err', msg);
        void syncDashboard(config);
        return { ok: false, message: msg };
      }
    },
    [config, showToast, syncDashboard]
  );

  const handleDeleteTicket = useCallback(
    async (id: string): Promise<{ ok: boolean; message: string }> => {
      setData((prev) => {
        const next = structuredClone(prev);
        const idx = next.movimientosContado.findIndex((m) => m.id === id);
        if (idx !== -1) {
          const removed = next.movimientosContado[idx];
          next.movimientosContado.splice(idx, 1);
          next.totalContado = Math.max(0, Math.round((next.totalContado - (Number(removed.monto) || 0)) * 100) / 100);
        }
        return next;
      });

      if (config.demoMode) {
        const msg = `Ticket ${id} eliminado en Modo Demo.`;
        showToast('ok', msg);
        return { ok: true, message: msg };
      }

      try {
        const res = await postDeleteTicket(config, id);
        showToast('ok', res.message);
        void syncDashboard(config);
        return { ok: true, message: res.message };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'No se pudo eliminar el ticket.';
        showToast('err', msg);
        void syncDashboard(config);
        return { ok: false, message: msg };
      }
    },
    [config, showToast, syncDashboard]
  );

  const handleRunCoach = useCallback(async () => {
    setCoachLoading(true);
    setCoachError(null);
    if (config.demoMode) {
      const disp = Number(data.kpis?.disponibleBanco) || 0;
      const corte = (data.tarjetas || []).reduce((s, t) => s + (Number(t.pagoCorte) || 0), 0);
      const topCard = [...(data.tarjetas || [])]
        .filter((t) => t.limite > 0)
        .sort((a, b) => b.total / b.limite - a.total / a.limite)[0];
      const topPct = topCard ? Math.round((topCard.total / topCard.limite) * 100) : 0;
      const demoCoach: FinancialCoachResult = {
        ok: true,
        modelo: 'gemini-3.5-flash-lite (demo)',
        generatedAt: new Date().toISOString(),
        puntajeSalud: disp >= corte ? 78 : 64,
        estadoGeneral: disp >= corte ? 'En ruta controlada' : 'Atención en liquidez',
        resumenEjecutivo: `Tu liquidez en banco (${fmtMXN(disp)}) frente a pagos al corte (${fmtMXN(corte)}) te permite cubrir tus vencimientos próximos manteniendo tu reserva de Futuro y Protección intacta.`,
        accionesSemana: [
          {
            prioridad: 'alta',
            titulo: 'Liquida primero los cortes de los próximos 5 días',
            detalle: 'Prioriza cualquier tarjeta con vencimiento cercano para mantener cero intereses moratorios.',
            impactoEstimado: 'Evita intereses >40% CAT',
          },
          {
            prioridad: 'media',
            titulo: 'Mantén freno estricto a nuevos MSI hasta marzo 2027',
            detalle: 'Cada mes sin nuevos MSI reduce tus cuotas fijas hasta bajarlas debajo de tu nómina.',
            impactoEstimado: 'Equilibrio en 2027-03',
          },
          {
            prioridad: 'oportunidad',
            titulo: 'Baja utilización en tu tarjeta más cargada',
            detalle: topCard
              ? `${topCard.nombre} está al ${topPct}% de su límite; mantenerla debajo del 30% fortalece tu Buró.`
              : 'Mantén cada tarjeta por debajo del 30% de su línea antes de su fecha de corte.',
            impactoEstimado: '+Score en Buró de Crédito',
          },
        ],
        alertaBuro: topCard
          ? `${topCard.nombre} tiene ${topPct}% de utilización; evita cargos nuevos ahí antes de su corte.`
          : 'Tus tarjetas principales se mantienen bajo control de utilización.',
        consejoMsi:
          'Si recibes un ingreso extra, adelanta las 2 compras MSI con menos cuotas restantes para liberar flujo mensual de inmediato.',
      };
      setCoachResult(demoCoach);
      saveCachedCoach(demoCoach);
      setCoachLoading(false);
      showToast('ok', 'Diagnóstico generado (Modo Demo).');
      return;
    }

    try {
      const res = await postFinancialCoach(config, 'General');
      setCoachResult(res);
      saveCachedCoach(res);
      showToast('ok', `Diagnóstico financiero actualizado con ${res.modelo}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo generar el diagnóstico con Gemini.';
      setCoachError(msg);
      showToast('err', msg);
    } finally {
      setCoachLoading(false);
    }
  }, [config, data.kpis?.disponibleBanco, data.tarjetas, showToast]);

  const handleApplyStatementExtract = useCallback(
    async (payload: ApplyStatementExtractPayload): Promise<{ ok: boolean; message: string }> => {
      if (config.demoMode) {
        setData((prev) => {
          const next = structuredClone(prev);
          payload.ticketsAImportar.forEach((tk, idx) => {
            next.movimientosContado.unshift({
              id: `TCK-PDF-DEMO-${Date.now()}-${idx}`,
              fecha: tk.fecha,
              tarjeta: payload.tarjeta,
              concepto: tk.concepto,
              categoria: tk.categoria,
              monto: tk.monto,
              tipoPago: 'Contado',
              periodo: payload.periodoCorte,
              ambito: tk.ambito,
              notas: `Importado demo desde ${payload.fileName}`,
            });
            next.totalContado = Math.round((next.totalContado + tk.monto) * 100) / 100;
          });
          if (payload.actualizarTarjeta) {
            const card = next.tarjetas.find((t) => t.nombre === payload.tarjeta);
            if (card) {
              card.pagoCorte = payload.pagoParaNoGenerarIntereses;
              if (payload.actualizarMsiTarjeta) card.msi = payload.saldoMsiDetectado;
              card.total = Math.round((card.pagoCorte + card.msi + (card.enCurso || 0)) * 100) / 100;
              if (payload.fechaCorte && payload.fechaLimitePago) {
                card.notas = `Corte ${payload.fechaCorte} | Límite pago ${payload.fechaLimitePago}`;
              }
            }
          }
          return next;
        });
        const msg = `Simulado en Modo Demo: ${payload.ticketsAImportar.length} cargo(s) importados y tarjeta actualizada.`;
        showToast('ok', msg);
        return { ok: true, message: msg };
      }

      try {
        const res = await postApplyStatementExtract(config, payload);
        showToast('ok', res.message);
        void syncDashboard(config);
        return { ok: true, message: res.message };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error al importar datos a Google Sheets.';
        showToast('err', msg);
        return { ok: false, message: msg };
      }
    },
    [config, showToast, syncDashboard]
  );

  const handleSendEmailReminder = useCallback(
    async (rec: RecordatorioPago): Promise<{ ok: boolean; message: string }> => {
      if (config.demoMode) {
        return {
          ok: true,
          message: 'En Modo Demo no se envían correos reales. Descarga el archivo .ics o conecta tu Apps Script.',
        };
      }
      try {
        const res = await postEmailReminder(config, {
          tarjeta: rec.tarjeta,
          monto: rec.montoCorte,
          fechaLimite: rec.fechaLimiteISO,
          periodo: rec.periodoCorte,
        });
        showToast('ok', res.message);
        return { ok: true, message: res.message };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'No se pudo enviar el aviso por correo.';
        showToast('err', msg);
        return { ok: false, message: msg };
      }
    },
    [config, showToast]
  );

  const handleSyncGoogleTasks = useCallback(
    async (tarjeta?: string): Promise<SyncGoogleTasksResult> => {
      if (config.demoMode) {
        const count = tarjeta ? 1 : recordatorios.length;
        const msg = `Simulado en Modo Demo: ${count} tarea(s) programadas en Google Tasks (5 días antes con tarjeta, monto y fecha límite).`;
        showToast('ok', msg);
        return {
          ok: true,
          creadas: count,
          actualizadas: 0,
          totalPendientes: count,
          message: msg,
        };
      }
      try {
        const res = await postSyncGoogleTasks(config, { tarjeta, diasAntes: 5 });
        showToast('ok', res.message);
        return res;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'No se pudo sincronizar con Google Tasks.';
        showToast('err', msg);
        return {
          ok: false,
          error: msg,
          creadas: 0,
          actualizadas: 0,
          totalPendientes: 0,
          message: msg,
        };
      }
    },
    [config, recordatorios.length, showToast]
  );

  // Combinar historial local con historial del backend Apps Script sin renders en cascada
  const mergedClosingHistory = useMemo(() => {
    const byPeriod = new Map<string, MonthCloseSnapshot>();
    closingHistory.forEach((item) => byPeriod.set(item.periodo, item));
    if (Array.isArray(data.historialCierres)) {
      data.historialCierres.forEach((item) => byPeriod.set(item.periodo, item));
    }
    return Array.from(byPeriod.values()).sort((a, b) => b.periodo.localeCompare(a.periodo));
  }, [closingHistory, data.historialCierres]);

  useEffect(() => {
    if (mergedClosingHistory.length > 0) {
      saveClosingHistory(mergedClosingHistory);
    }
  }, [mergedClosingHistory]);

  const handleCloseMonth = useCallback(
    async (payload: CloseMonthPayload): Promise<CloseMonthResult> => {
      if (config.demoMode) {
        const tarjetas = data.tarjetas || [];
        const deudaTotal = Math.round(tarjetas.reduce((s, t) => s + (Number(t.total) || 0), 0) * 100) / 100;
        const saldoMSI = Math.round(tarjetas.reduce((s, t) => s + (Number(t.msi) || 0), 0) * 100) / 100;
        const limiteTotal = tarjetas.reduce((s, t) => s + (Number(t.limite) || 0), 0);
        const utilizacionPct = limiteTotal > 0 ? Math.round((deudaTotal / limiteTotal) * 1000) / 10 : 0;
        const pagoUltimoCorte = Math.round(tarjetas.reduce((s, t) => s + (Number(t.pagoCorte) || 0), 0) * 100) / 100;
        const snapshot: MonthCloseSnapshot = {
          periodo: payload.periodoCierre,
          closedAt: new Date().toISOString(),
          tarjetasActivas: tarjetas.length,
          deudaTotal,
          saldoMSI,
          utilizacionPct,
          disponibleBanco: Number(data.kpis?.disponibleBanco) || 0,
          futuroProteccion: Number(data.kpis?.futuroProteccion) || 0,
          saldoSiVale: Number(data.kpis?.saldoSiVale) || 0,
          pagoUltimoCorte,
        };
        const nextHistory = [snapshot, ...mergedClosingHistory.filter((h) => h.periodo !== snapshot.periodo)].sort((a, b) =>
          b.periodo.localeCompare(a.periodo)
        );
        setClosingHistory(nextHistory);
        saveClosingHistory(nextHistory);
        if (payload.actualizarPeriodo) {
          setData((prev) => ({
            ...prev,
            periodoCortesActivo: payload.periodoSiguiente,
            historialCierres: nextHistory,
          }));
        }
        const msg = `Simulado en Modo Demo: foto de ${payload.periodoCierre} guardada y mes avanzado a ${payload.periodoSiguiente}.`;
        showToast('ok', msg);
        return {
          ok: true,
          periodoCierre: payload.periodoCierre,
          periodoSiguiente: payload.periodoSiguiente,
          periodoActualizado: payload.actualizarPeriodo,
          snapshot,
          historialCierres: nextHistory,
          message: msg,
        };
      }

      try {
        const res = await postCloseMonth(config, payload);
        if (res.ok) {
          if (Array.isArray(res.historialCierres) && res.historialCierres.length > 0) {
            setClosingHistory(res.historialCierres);
            saveClosingHistory(res.historialCierres);
          } else if (res.snapshot) {
            setClosingHistory((prev) => {
              const next = [res.snapshot!, ...prev.filter((h) => h.periodo !== res.snapshot!.periodo)].sort((a, b) =>
                b.periodo.localeCompare(a.periodo)
              );
              saveClosingHistory(next);
              return next;
            });
          }
          showToast('ok', res.message || `Cierre ${payload.periodoCierre} completado.`);
          await purgeAllRuntimeCaches();
          await syncDashboard(config, { force: true });
          if (statements) {
            void syncStatements(payload.periodoSiguiente);
          }
        }
        return res;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'No se pudo ejecutar el cierre mensual en Google Sheets.';
        showToast('err', msg);
        return {
          ok: false,
          error: msg,
          periodoCierre: payload.periodoCierre,
          periodoSiguiente: payload.periodoSiguiente,
          message: msg,
        };
      }
    },
    [config, data.kpis, data.tarjetas, mergedClosingHistory, showToast, statements, syncDashboard, syncStatements]
  );

  if (needsSetup) {
    return (
      <SetupWizard
        initialConfig={config}
        onConnected={handleSaveConfig}
        onEnterDemo={handleEnterDemo}
      />
    );
  }

  return (
    <div className={`min-h-screen stripe-ocean-bg text-[#0a2540] dark:text-slate-100 pb-24 lg:pb-10 ${privacyMode ? 'privacy-mode' : ''}`}>
      {/* Header Sticky */}
      <header className="sticky top-0 z-30 border-b border-[#0a2540]/8 dark:border-slate-800/80 bg-white/80 dark:bg-[#0b1222]/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 h-15 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <img src="./icon-192.png" alt="Control Financiero" className="h-8 w-8 rounded-xl shadow-xs shrink-0" />
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-[#0a2540] dark:text-white truncate">
                Control Financiero — Irvin Cano
              </h1>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <span
                  className={`inline-block h-1.5 w-1.5 rounded-full ${
                    config.demoMode
                      ? 'bg-amber-500'
                      : syncError
                      ? 'bg-rose-500'
                      : 'bg-emerald-500'
                  }`}
                />
                <span className="truncate">
                  {config.demoMode
                    ? 'Vista Previa Segura (sin modificar tu Sheet)'
                    : syncing
                    ? 'Sincronizando con Sheets...'
                    : `Act. ${fmtHoraSync(lastSyncedAt)}`}
                </span>
              </div>
            </div>
          </div>

          {/* Navegación Desktop (>= lg) */}
          <nav className="hidden lg:flex items-center gap-1" aria-label="Navegación principal">
            {[
              { id: 'dashboard' as const, label: 'Dashboard', icon: LayoutDashboard },
              { id: 'diarios' as const, label: 'Diarios', icon: CalendarDays },
              { id: 'registrar' as const, label: 'Registrar', icon: Plus },
              { id: 'pagos_pdfs' as const, label: 'Pagos y PDFs', icon: BellRing, badge: urgentesCount },
              { id: 'mas' as const, label: 'Más', icon: Grid2x2 },
            ].map((item) => {
              const Icon = item.icon;
              const active = mainTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMainTab(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition cursor-pointer ${
                    active
                      ? 'bg-gradient-to-r from-[#635bff] to-[#3b82f6] text-white shadow-sm shadow-indigo-500/25'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-indigo-50/70 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                  {item.badge ? (
                    <span className="ml-0.5 rounded-full bg-rose-500 px-1.5 py-0.2 text-[10px] text-white font-extrabold">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>

          {/* Acciones rápidas header */}
          <div className="flex items-center gap-1.5 shrink-0">
            {installPrompt && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await installPrompt.prompt();
                    await installPrompt.userChoice;
                    setInstallPrompt(null);
                  } catch {
                    // Ignorar
                  }
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-teal-700 hover:bg-teal-600 px-2.5 py-2 text-[11px] font-extrabold text-white shadow-xs transition cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Instalar</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              title="Buscador global de movimientos (Contado, MSI y Devoluciones)"
              aria-label="Buscar movimientos"
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-[#635bff] dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-slate-800 p-2 transition cursor-pointer"
            >
              <Search className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setPrivacyMode((p) => !p)}
              title={privacyMode ? 'Mostrar montos' : 'Modo Privacidad (ocultar montos)'}
              aria-label="Modo Privacidad"
              className={`rounded-xl border p-2 transition cursor-pointer ${
                privacyMode
                  ? 'border-teal-500 bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {privacyMode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => void handleForceReloadData()}
              disabled={syncing}
              title="Forzar recarga de datos en vivo (purgar caché)"
              aria-label="Forzar recarga de datos"
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin text-teal-600' : ''}`} />
            </button>
            <button
              type="button"
              onClick={toggleDarkMode}
              title={darkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              aria-label="Cambiar tema"
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-sky-600" />}
            </button>
          </div>
        </div>
      </header>

      {/* Banner persistente en Modo Demo / Vista Previa Segura */}
      {config.demoMode && (
        <div className="bg-amber-500/15 border-b border-amber-300/70 dark:border-amber-800/70">
          <div className="max-w-6xl mx-auto px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-amber-900 dark:text-amber-200">
              <strong>VISTA PREVIA SEGURA (MODO DEMO):</strong> Explora todas las gráficas, simuladores y Gemini PDF/OCR sin tocar tu Google Sheet original.
            </span>
            <button
              type="button"
              onClick={() => {
                setMoreSubTab('ajustes');
                setMainTab('mas');
              }}
              className="rounded-lg bg-amber-600 hover:bg-amber-500 px-2.5 py-1 text-[11px] font-extrabold text-white cursor-pointer"
            >
              Conectar en vivo →
            </button>
          </div>
        </div>
      )}

      {/* Banner Cola Offline */}
      {offlineQueue.length > 0 && (
        <div className="bg-sky-500/15 border-b border-sky-300/70 dark:border-sky-800/70">
          <div className="max-w-6xl mx-auto px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-sky-900 dark:text-sky-200">
            <span className="inline-flex items-center gap-2 font-semibold">
              <CloudOff className="h-4 w-4 shrink-0" />
              <span>
                Tienes <strong>{offlineQueue.length}</strong> movimiento(s) en cola offline pendientes de enviar a Google Sheets.
              </span>
            </span>
            <button
              type="button"
              disabled={flushingQueue}
              onClick={() => void flushOfflineQueue()}
              className="rounded-lg bg-sky-700 hover:bg-sky-600 disabled:opacity-50 px-2.5 py-1 text-[11px] font-extrabold text-white cursor-pointer"
            >
              {flushingQueue ? 'Sincronizando...' : 'Sincronizar cola ahora'}
            </button>
          </div>
        </div>
      )}

      {/* Aviso de error de sincronización sin perder caché */}
      {syncError && !config.demoMode && (
        <div className="bg-red-500/10 border-b border-red-200 dark:border-red-900/60">
          <div className="max-w-6xl mx-auto px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-red-700 dark:text-red-300">
            <span className="inline-flex items-center gap-2">
              <WifiOff className="h-4 w-4 shrink-0" />
              <span>Mostrando último caché local · {syncError}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                setMoreSubTab('ajustes');
                setMainTab('mas');
              }}
              className="underline font-bold cursor-pointer"
            >
              Revisar Ajustes
            </button>
          </div>
        </div>
      )}

      {/* Toast flotante */}
      {toast && (
        <div className="fixed top-18 right-4 z-50 max-w-sm">
          <div
            className={`flex items-start gap-2 rounded-2xl border px-4 py-3 text-xs font-bold shadow-lg backdrop-blur-md ${
              toast.type === 'ok'
                ? 'bg-emerald-50/95 dark:bg-emerald-950/95 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100'
                : 'bg-red-50/95 dark:bg-red-950/95 border-red-300 dark:border-red-800 text-red-900 dark:text-red-100'
            }`}
          >
            {toast.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
            )}
            <span>{toast.text}</span>
          </div>
        </div>
      )}

      {/* Contenido Principal */}
      <main className="max-w-6xl mx-auto px-4 py-4 sm:py-5">
        {mainTab === 'dashboard' && (
          <DashboardView
            data={data}
            recordatorios={recordatorios}
            onGoToReminders={() => setMainTab('pagos_pdfs')}
            onQuickPay={handleQuickPay}
            coachResult={coachResult}
            coachLoading={coachLoading}
            coachError={coachError}
            onRunCoach={handleRunCoach}
            onQuickFinsus={handleSubmitTicket}
          />
        )}

        {mainTab === 'diarios' && <DailyExpensesView data={data} onEditTicket={setEditingTicket} />}

        {mainTab === 'registrar' && (
          <RegisterView
            key={prefillPago ? `${prefillPago.tarjeta}-${prefillPago.monto}-${prefillPago.periodo}` : 'register-default'}
            data={data}
            subTab={registerSubTab}
            onChangeSubTab={setRegisterSubTab}
            prefillPago={prefillPago}
            onSubmitTicket={handleSubmitTicket}
            onSubmitPago={handleSubmitPago}
            onSubmitIngreso={handleSubmitIngreso}
            onScanReceipt={handleScanReceipt}
          />
        )}

        {mainTab === 'pagos_pdfs' && (
          <PaymentsAndPdfsView
            data={data}
            recordatorios={recordatorios}
            statements={statements}
            statementsLoading={statementsLoading}
            statementsError={statementsError}
            isDemoMode={config.demoMode}
            onQuickPay={handleQuickPay}
            onRefreshStatements={syncStatements}
            onEnsureCurrentMonthFolder={handleEnsureCurrentMonthFolder}
            onUploadPdf={handleUploadPdf}
            onAnalyzePdf={handleAnalyzePdf}
            onApplyStatementExtract={handleApplyStatementExtract}
            onTagPdf={handleTagPdf}
            onIdentifyPdf={handleIdentifyPdf}
            onSendEmailReminder={handleSendEmailReminder}
            onSyncGoogleTasks={handleSyncGoogleTasks}
            onForceReload={handleForceReloadData}
          />
        )}

        {mainTab === 'mas' && (
          <MoreViews
            data={data}
            activeSubTab={moreSubTab}
            onSelectSubTab={setMoreSubTab}
            config={config}
            lastSyncedAt={lastSyncedAt}
            darkMode={darkMode}
            onToggleDarkMode={toggleDarkMode}
            onSaveConfig={handleSaveConfig}
            onManualSync={() => syncDashboard(config, { force: true })}
            onForceReload={handleForceReloadData}
            onClearCache={() => {
              void purgeAllRuntimeCaches();
              setLastSyncedAt(null);
              showToast('ok', 'Caché local y de Service Worker purgados. Toca recargar para sincronizar.');
            }}
            onEditTicket={setEditingTicket}
            onRegisterRecurring={handleSubmitTicket}
            closingHistory={mergedClosingHistory}
            onCloseMonth={handleCloseMonth}
          />
        )}
      </main>

      {editingTicket && (
        <EditTicketModal
          ticket={editingTicket}
          data={data}
          onClose={() => setEditingTicket(null)}
          onSave={handleUpdateTicket}
          onDelete={handleDeleteTicket}
        />
      )}

      {searchOpen && (
        <GlobalSearchModal
          data={data}
          onClose={() => setSearchOpen(false)}
          onEditTicket={setEditingTicket}
        />
      )}

      {/* Navegación Inferior Móvil Fija (5 accesos obligatorios) */}
      <nav
        aria-label="Navegación móvil inferior"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[#0a2540]/8 dark:border-slate-800 bg-white/90 dark:bg-[#0b1222]/92 backdrop-blur-md pb-safe shadow-[0_-4px_20px_rgba(10,37,64,0.06)]"
      >
        <div className="max-w-lg mx-auto grid grid-cols-5 items-end px-1 pt-1.5 pb-1">
          <button
            type="button"
            onClick={() => setMainTab('dashboard')}
            className={`flex flex-col items-center gap-0.5 py-1 text-[10.5px] font-bold transition cursor-pointer ${
              mainTab === 'dashboard' ? 'text-[#635bff] dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <LayoutDashboard className="h-5 w-5" />
            <span>Dashboard</span>
          </button>

          <button
            type="button"
            onClick={() => setMainTab('diarios')}
            className={`flex flex-col items-center gap-0.5 py-1 text-[10.5px] font-bold transition cursor-pointer ${
              mainTab === 'diarios' ? 'text-[#635bff] dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <CalendarDays className="h-5 w-5" />
            <span>Diarios</span>
          </button>

          {/* Botón central (+) Registrar */}
          <div className="flex flex-col items-center -mt-5">
            <button
              type="button"
              onClick={() => {
                setRegisterSubTab('ticket');
                setMainTab('registrar');
              }}
              aria-label="Registrar movimiento"
              className={`flex h-13 w-13 items-center justify-center rounded-2xl bg-gradient-to-br from-[#635bff] via-[#3b82f6] to-[#00d4ff] text-white shadow-lg shadow-indigo-500/35 active:scale-95 transition cursor-pointer ${
                mainTab === 'registrar' ? 'ring-2 ring-indigo-400 ring-offset-2 dark:ring-offset-slate-950' : ''
              }`}
            >
              <Plus className="h-7 w-7 stroke-[2.5]" />
            </button>
            <span
              className={`mt-1 text-[10.5px] font-bold ${
                mainTab === 'registrar' ? 'text-[#635bff] dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Registrar
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              setMainTab('pagos_pdfs');
              if (!statements && !statementsLoading) {
                void syncStatements(periodoActualYYYYMM());
              }
            }}
            className={`relative flex flex-col items-center gap-0.5 py-1 text-[10.5px] font-bold transition cursor-pointer ${
              mainTab === 'pagos_pdfs' ? 'text-[#635bff] dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <div className="relative">
              <BellRing className="h-5 w-5" />
              {urgentesCount > 0 && (
                <span className="absolute -top-1.5 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-extrabold text-white">
                  {urgentesCount}
                </span>
              )}
            </div>
            <span className="truncate">Pagos/PDF</span>
          </button>

          <button
            type="button"
            onClick={() => setMainTab('mas')}
            className={`flex flex-col items-center gap-0.5 py-1 text-[10.5px] font-bold transition cursor-pointer ${
              mainTab === 'mas' ? 'text-[#635bff] dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Grid2x2 className="h-5 w-5" />
            <span>Más</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
