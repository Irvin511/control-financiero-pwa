import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  BellRing,
  CalendarPlus,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  FileText,
  FolderOpen,
  FolderPlus,
  ListChecks,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import type {
  ApplyStatementExtractPayload,
  DashboardData,
  GeminiStatementAnalysis,
  IdentifyStatementResult,
  PagosPdfsSubTab,
  PrefillPago,
  RecordatorioPago,
  StatementsResponse,
  SyncGoogleTasksResult,
} from '../types/finance';
import {
  descargarEventoICS,
  fmtFechaLargaEs,
  fmtFileSize,
  fmtMXN,
  periodoActualYYYYMM,
  programarNotificacionLocal,
  soportaNotificaciones,
} from '../utils/format';
import { Badge, ProgressBar, SectionCard } from './ui/Primitives';
import { BankLogo } from './ui/BankLogo';
import { CashFlow35View } from './CashFlow35View';
import { PaydayEnvelopesCard } from './PaydayEnvelopesCard';
import { CutCalendarCard } from './CutCalendarCard';

interface PaymentsAndPdfsViewProps {
  data: DashboardData;
  recordatorios: RecordatorioPago[];
  statements: StatementsResponse | null;
  statementsLoading: boolean;
  statementsError: string | null;
  isDemoMode: boolean;
  onQuickPay: (prefill: PrefillPago) => void;
  onRefreshStatements: (periodo?: string) => Promise<void>;
  onEnsureCurrentMonthFolder: (periodo: string) => Promise<void>;
  onUploadPdf: (payload: {
    periodo: string;
    tarjeta: string;
    file: File;
    onProgress: (pct: number) => void;
  }) => Promise<{ ok: boolean; message: string; fileId?: string; viewUrl?: string; tarjeta?: string }>;
  onAnalyzePdf: (payload: {
    fileId: string;
    tarjeta: string;
    periodo: string;
  }) => Promise<{ ok: boolean; analysis?: GeminiStatementAnalysis; error?: string }>;
  onApplyStatementExtract: (
    payload: ApplyStatementExtractPayload
  ) => Promise<{ ok: boolean; message: string }>;
  onTagPdf: (payload: {
    fileId: string;
    tarjeta: string;
    periodo: string;
    renombrar?: boolean;
  }) => Promise<{ ok: boolean; message: string }>;
  onIdentifyPdf: (payload: {
    fileId: string;
    periodo: string;
    renombrar?: boolean;
  }) => Promise<IdentifyStatementResult>;
  onSendEmailReminder: (rec: RecordatorioPago) => Promise<{ ok: boolean; message: string }>;
  onSyncGoogleTasks: (tarjeta?: string) => Promise<SyncGoogleTasksResult>;
  onForceReload?: () => Promise<void>;
}

const MAX_PDF_BYTES = 15 * 1024 * 1024;

export function PaymentsAndPdfsView({
  data,
  recordatorios,
  statements,
  statementsLoading,
  statementsError,
  isDemoMode,
  onQuickPay,
  onRefreshStatements,
  onEnsureCurrentMonthFolder,
  onUploadPdf,
  onAnalyzePdf,
  onApplyStatementExtract,
  onTagPdf,
  onIdentifyPdf,
  onSendEmailReminder,
  onSyncGoogleTasks,
  onForceReload,
}: PaymentsAndPdfsViewProps) {
  const [subTab, setSubTab] = useState<PagosPdfsSubTab>('recordatorios');
  const [forcingReload, setForcingReload] = useState(false);
  const [reminderNotice, setReminderNotice] = useState<string | null>(null);
  const [emailSendingCard, setEmailSendingCard] = useState<string | null>(null);
  const [syncingTasksKey, setSyncingTasksKey] = useState<string | null>(null);
  const [taggingFileId, setTaggingFileId] = useState<string | null>(null);
  const [identifyingFileId, setIdentifyingFileId] = useState<string | null>(null);
  const [batchDetecting, setBatchDetecting] = useState<boolean>(false);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number; fileName: string } | null>(null);
  const [batchSummary, setBatchSummary] = useState<string | null>(null);

  // --- Estado Upload PDF ---
  const [selectedCardForUpload, setSelectedCardForUpload] = useState<string>('AUTO');
  const [uploadPeriodo, setUploadPeriodo] = useState<string>(
    statements?.periodoActivo || periodoActualYYYYMM()
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [autoAnalyzeGemini, setAutoAnalyzeGemini] = useState<boolean>(true);
  const [dragActive, setDragActive] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<{ text: string; url?: string } | null>(null);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // --- Estado Gemini PDF Analyzer ---
  const [analyzingFileId, setAnalyzingFileId] = useState<string | null>(null);
  const [geminiError, setGeminiError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<GeminiStatementAnalysis | null>(null);
  const [selectedCharges, setSelectedCharges] = useState<Record<number, boolean>>({});
  const [chargeCategories, setChargeCategories] = useState<Record<number, string>>({});
  const [updateCardSummary, setUpdateCardSummary] = useState<boolean>(true);
  const [updateCardMsi, setUpdateCardMsi] = useState<boolean>(false);
  const [applyingExtract, setApplyingExtract] = useState<boolean>(false);
  const [applySuccess, setApplySuccess] = useState<string | null>(null);

  const dispBanco = Number(data.kpis?.disponibleBanco) || 0;
  const totalExigible = useMemo(
    () => recordatorios.reduce((s, r) => s + r.montoCorte, 0),
    [recordatorios]
  );
  const pctCubierto = totalExigible > 0 ? Math.min(100, Math.max(0, (dispBanco / totalExigible) * 100)) : 100;
  const faltaBanco = Math.max(0, totalExigible - dispBanco);

  const notifSupported = soportaNotificaciones();
  const geminiReady = isDemoMode || Boolean(statements?.geminiConfigured ?? data.geminiConfigured);

  const handleLocalReminder = async (rec: RecordatorioPago) => {
    const res = await programarNotificacionLocal(rec);
    setReminderNotice(res.message);
  };

  const handleEmailReminder = async (rec: RecordatorioPago) => {
    setEmailSendingCard(rec.tarjeta);
    setReminderNotice(null);
    try {
      const res = await onSendEmailReminder(rec);
      setReminderNotice(res.message);
    } finally {
      setEmailSendingCard(null);
    }
  };

  const handleSyncTasks = async (tarjeta?: string) => {
    const key = tarjeta || 'ALL';
    setSyncingTasksKey(key);
    setReminderNotice(null);
    try {
      const res = await onSyncGoogleTasks(tarjeta);
      setReminderNotice(res.message || res.error || 'Sincronización con Google Tasks finalizada.');
    } finally {
      setSyncingTasksKey(null);
    }
  };

  const handleSelectMonth = async (periodo: string) => {
    setUploadPeriodo(periodo);
    await onRefreshStatements(periodo);
  };

  const handleUseCurrentMonth = async () => {
    const curr = periodoActualYYYYMM();
    setUploadPeriodo(curr);
    setCreatingFolder(true);
    try {
      await onEnsureCurrentMonthFolder(curr);
    } finally {
      setCreatingFolder(false);
    }
  };

  const runGeminiAnalysis = async (fileId: string, tarjeta: string, periodo: string) => {
    setAnalyzingFileId(fileId);
    setGeminiError(null);
    setApplySuccess(null);
    try {
      const res = await onAnalyzePdf({ fileId, tarjeta, periodo });
      if (!res.ok || !res.analysis) {
        setGeminiError(res.error || 'No se pudo analizar el PDF con Gemini.');
        return;
      }
      setAnalysis(res.analysis);
      const initSel: Record<number, boolean> = {};
      const initCats: Record<number, string> = {};
      res.analysis.comprasContado.forEach((c, idx) => {
        // Desmarcar automáticamente posibles duplicados ya presentes en Tickets
        initSel[idx] = !c.posibleDuplicado;
        initCats[idx] = c.categoria || 'Otros';
      });
      setSelectedCharges(initSel);
      setChargeCategories(initCats);
      setUpdateCardSummary(true);
      setUpdateCardMsi(false);
    } finally {
      setAnalyzingFileId(null);
    }
  };

  const handleApplyExtract = async () => {
    if (!analysis) return;
    setApplyingExtract(true);
    setGeminiError(null);
    try {
      const ticketsAImportar = analysis.comprasContado
        .map((c, idx) => {
          if (!selectedCharges[idx]) return null;
          const catName = chargeCategories[idx] || c.categoria || 'Otros';
          const catObj = data.categorias.find((cat) => cat.categoria === catName);
          return {
            fecha: c.fecha,
            concepto: c.concepto,
            monto: c.monto,
            categoria: catName,
            cajita: catObj?.cajita || c.cajita || 'Otros',
            ambito: catObj?.ambito || c.ambito || 'Personal',
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      const res = await onApplyStatementExtract({
        tarjeta: analysis.tarjeta,
        periodoCorte: analysis.periodoCorte,
        fileName: analysis.fileName,
        actualizarTarjeta: updateCardSummary,
        actualizarMsiTarjeta: updateCardMsi,
        pagoParaNoGenerarIntereses: analysis.pagoParaNoGenerarIntereses,
        saldoMsiDetectado: analysis.saldoMsiDetectado,
        fechaCorte: analysis.fechaCorte,
        fechaLimitePago: analysis.fechaLimitePago,
        ticketsAImportar,
      });
      if (res.ok) {
        setApplySuccess(res.message);
        setAnalysis(null);
      } else {
        setGeminiError(res.message);
      }
    } finally {
      setApplyingExtract(false);
    }
  };

  const validateAndSetFile = (file: File | null) => {
    setUploadError(null);
    setUploadSuccess(null);
    if (!file) return;
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    if (!isPdf) {
      setUploadError(`"${file.name}" no es un archivo PDF. Selecciona un estado de cuenta en formato .pdf.`);
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      setUploadError(
        `"${file.name}" pesa ${fmtFileSize(file.size)} y supera el límite seguro de 15 MB para Google Apps Script. Comprime el PDF e intenta de nuevo (tu tarjeta y periodo siguen seleccionados).`
      );
      setSelectedFile(file);
      return;
    }
    setSelectedFile(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const f = e.dataTransfer.files?.[0] || null;
    validateAndSetFile(f);
  };

  const handleUploadSubmit = async () => {
    setUploadError(null);
    setUploadSuccess(null);
    setGeminiError(null);
    if (!selectedFile) {
      setUploadError('Selecciona primero un archivo PDF.');
      return;
    }
    if (selectedFile.size > MAX_PDF_BYTES) {
      setUploadError(
        `El archivo pesa ${fmtFileSize(selectedFile.size)} (máximo 15 MB). Elige una versión más ligera.`
      );
      return;
    }
    if (!selectedCardForUpload) {
      setUploadError('Selecciona la tarjeta correspondiente.');
      return;
    }
    const per = uploadPeriodo.trim() || periodoActualYYYYMM();
    if (!/^\d{4}-\d{2}$/.test(per)) {
      setUploadError('El periodo debe tener formato YYYY-MM (ej. 2026-12).');
      return;
    }

    setUploading(true);
    setUploadProgress(15);
    try {
      const res = await onUploadPdf({
        periodo: per,
        tarjeta: selectedCardForUpload,
        file: selectedFile,
        onProgress: setUploadProgress,
      });
      if (res.ok) {
        setUploadProgress(100);
        setUploadSuccess({ text: res.message, url: res.viewUrl });
        setSelectedFile(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
        if (autoAnalyzeGemini && res.fileId) {
          const detectedCard = res.tarjeta || (selectedCardForUpload !== 'AUTO' ? selectedCardForUpload : '');
          void runGeminiAnalysis(res.fileId, detectedCard, per);
        }
      } else {
        setUploadError(res.message);
      }
    } finally {
      setUploading(false);
      setTimeout(() => setUploadProgress(0), 1200);
    }
  };

  const handleIdentifySingle = async (fileId: string, periodo: string) => {
    setIdentifyingFileId(fileId);
    setBatchSummary(null);
    setGeminiError(null);
    try {
      const res = await onIdentifyPdf({ fileId, periodo, renombrar: true });
      if (res.ok && res.matched) {
        setBatchSummary(res.message);
        await onRefreshStatements(periodo);
      } else {
        setGeminiError(res.error || res.message || 'No se pudo identificar este PDF con Gemini.');
      }
    } finally {
      setIdentifyingFileId(null);
    }
  };

  const handleAutoDetectAllUnmatched = async (
    periodo: string,
    files: Array<{ id: string; name: string }>
  ) => {
    if (!files.length || batchDetecting) return;
    setBatchDetecting(true);
    setBatchSummary(null);
    setGeminiError(null);
    let okCount = 0;
    let failCount = 0;
    const errors: string[] = [];
    try {
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        setBatchProgress({ current: i + 1, total: files.length, fileName: f.name });
        const res = await onIdentifyPdf({ fileId: f.id, periodo, renombrar: true });
        if (res.ok && res.matched) {
          okCount++;
        } else {
          failCount++;
          if (res.error) errors.push(`${f.name}: ${res.error}`);
        }
      }
      await onRefreshStatements(periodo);
      setBatchSummary(
        `Auto-detección terminada: ${okCount} de ${files.length} PDF(s) identificados, etiquetados y ordenados en Drive.` +
          (failCount > 0 ? ` (${failCount} sin identificar)` : '')
      );
      if (errors.length > 0 && okCount === 0) {
        setGeminiError(errors[0]);
      }
    } finally {
      setBatchDetecting(false);
      setBatchProgress(null);
    }
  };

  const activeFolderObj = useMemo(() => {
    if (!statements) return null;
    return statements.carpetas.find((c) => c.periodo === statements.periodoActivo) || null;
  }, [statements]);

  const unmatchedFiles = useMemo(() => {
    if (!activeFolderObj || !statements) return [];
    const matchedIds = new Set(
      statements.cobertura.map((c) => c.archivo?.id).filter((id): id is string => Boolean(id))
    );
    return activeFolderObj.archivos.filter((f) => !matchedIds.has(f.id));
  }, [activeFolderObj, statements]);

  const semBadge = (rec: RecordatorioPago) => {
    if (rec.semaforo === 'vencido') {
      return {
        variant: 'bad' as const,
        label: rec.diasRestantes < 0 ? `Vencido (hace ${Math.abs(rec.diasRestantes)}d)` : '¡Vence Hoy!',
        border: 'border-l-4 border-l-red-600',
      };
    }
    if (rec.semaforo === 'urgente') {
      return {
        variant: 'warn' as const,
        label: `Urgente · en ${rec.diasRestantes}d`,
        border: 'border-l-4 border-l-amber-500',
      };
    }
    if (rec.semaforo === 'proximo') {
      return {
        variant: 'info' as const,
        label: `En ${rec.diasRestantes} días`,
        border: 'border-l-4 border-l-sky-500',
      };
    }
    return {
      variant: 'ok' as const,
      label: rec.diasRestantes === 999 ? 'Sin fecha' : `En ${rec.diasRestantes} días`,
      border: 'border-l-4 border-l-emerald-500',
    };
  };

  const urgCount = recordatorios.filter((r) => r.diasRestantes <= 5).length;
  const selectedChargesCount = analysis
    ? analysis.comprasContado.filter((_, idx) => Boolean(selectedCharges[idx])).length
    : 0;

  return (
    <div className="space-y-4">
      {/* Switcher Recordatorios / Flujo 35d / Estados de Cuenta PDF + Gemini */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-200/75 dark:bg-slate-900 p-1.5 border border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setSubTab('recordatorios')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 px-2 text-xs font-bold transition cursor-pointer ${
            subTab === 'recordatorios'
              ? 'bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-300 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <BellRing className="h-4 w-4 shrink-0" />
          <span className="truncate">Pagos</span>
          {urgCount > 0 && <Badge variant="bad">{urgCount}</Badge>}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('flujo')}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 px-2 text-xs font-bold transition cursor-pointer ${
            subTab === 'flujo'
              ? 'bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-300 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <TrendingUp className="h-4 w-4 shrink-0" />
          <span className="truncate">Flujo 35d</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setSubTab('pdfs');
            if (!statements && !statementsLoading) {
              void onRefreshStatements();
            }
          }}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 px-2 text-xs font-bold transition cursor-pointer ${
            subTab === 'pdfs'
              ? 'bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-300 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <FolderOpen className="h-4 w-4 shrink-0" />
          <span className="truncate">PDFs Drive</span>
        </button>
      </div>

      {/* ============================================================
          MÓDULO 3B: FLUJO DE CAJA DÍA POR DÍA (PRÓXIMOS 35 DÍAS)
          ============================================================ */}
      {subTab === 'flujo' && (
        <CashFlow35View data={data} recordatorios={recordatorios} onQuickPay={onQuickPay} />
      )}

      {/* ============================================================
          MÓDULO 3: RECORDATORIOS DE PAGO INTELIGENTES
          ============================================================ */}
      {subTab === 'recordatorios' && (
        <div className="space-y-4">
          <SectionCard
            title="Cobertura de Cortes Pendientes vs. Disponible en Banco"
            subtitle={`${recordatorios.length} tarjeta(s) con Pago_Último_Corte > $0 · Total exigible: ${fmtMXN(totalExigible)}`}
            right={
              <div className="flex items-center gap-2">
                {onForceReload && (
                  <button
                    type="button"
                    disabled={forcingReload}
                    onClick={async () => {
                      setForcingReload(true);
                      try {
                        await onForceReload();
                      } finally {
                        setForcingReload(false);
                      }
                    }}
                    title="Purga cachés viejos y recarga los saldos en vivo desde Google Sheets"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-teal-500 px-2.5 py-1 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3 w-3 ${forcingReload ? 'animate-spin text-teal-600' : ''}`} />
                    Forzar recarga
                  </button>
                )}
                <Badge variant={faltaBanco > 0 ? 'warn' : 'ok'} className="tabular-nums">
                  {faltaBanco > 0 ? `Faltan ${fmtMXN(faltaBanco)}` : 'Todo cubierto'}
                </Badge>
              </div>
            }
          >
            <ProgressBar
              pct={pctCubierto}
              heightClass="h-3"
              colorClass={faltaBanco > 0 ? 'bg-sky-600' : 'bg-emerald-500'}
            />
            <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              <span>
                Disponible en banco: <strong className="text-slate-900 dark:text-white">{fmtMXN(dispBanco)}</strong> ({pctCubierto.toFixed(1)}%)
              </span>
              <span>
                Semáforo: <span className="text-red-600 font-bold">Rojo ≤0d</span> ·{' '}
                <span className="text-amber-600 font-bold">Ámbar 1–5d</span> ·{' '}
                <span className="text-sky-600 font-bold">Azul 6–10d</span> ·{' '}
                <span className="text-emerald-600 font-bold">Verde &gt;10d</span>
              </span>
            </div>
          </SectionCard>

          <PaydayEnvelopesCard recordatorios={recordatorios} onQuickPay={onQuickPay} />

          <CutCalendarCard data={data} />

          {recordatorios.length > 0 && (
            <div className="rounded-2xl border border-sky-200 dark:border-sky-800/80 bg-gradient-to-r from-sky-50 to-teal-50 dark:from-sky-950/40 dark:to-teal-950/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-600 text-white shadow-xs">
                  <ListChecks className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                    Enviar recordatorios a Google Tasks (5 días antes)
                  </div>
                  <p className="text-[11.5px] text-slate-600 dark:text-slate-300 mt-0.5">
                    Crea o actualiza una tarea por cada tarjeta pendiente con <strong>tarjeta, monto al corte, deuda total y fecha límite</strong> — sin duplicar tareas existentes.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={Boolean(syncingTasksKey)}
                onClick={() => void handleSyncTasks()}
                className="inline-flex items-center justify-center gap-1.5 shrink-0 rounded-xl bg-sky-700 hover:bg-sky-600 disabled:opacity-50 px-3.5 py-2 text-xs font-extrabold text-white shadow-xs transition cursor-pointer"
              >
                {syncingTasksKey === 'ALL' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ListChecks className="h-4 w-4" />
                )}
                {syncingTasksKey === 'ALL'
                  ? 'Sincronizando Tasks...'
                  : `Enviar todas a Tasks (${recordatorios.length})`}
              </button>
            </div>
          )}

          {!notifSupported && (
            <div className="flex items-start gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900 p-3 text-xs text-slate-600 dark:text-slate-300">
              <AlertCircle className="h-4 w-4 shrink-0 text-sky-600 mt-0.5" />
              <span>
                Tu navegador no soporta Web Notifications API. Usa <strong>Enviar todas a Tasks</strong> o <strong>Recordarme (.ics)</strong> para recibir alertas 5 días antes en tu celular.
              </span>
            </div>
          )}

          {reminderNotice && (
            <div className="rounded-xl border border-teal-200 dark:border-teal-900 bg-teal-50 dark:bg-teal-950/40 p-3 text-xs font-semibold text-teal-800 dark:text-teal-200">
              {reminderNotice}
            </div>
          )}

          {recordatorios.length === 0 ? (
            <SectionCard title="Sin pagos al corte pendientes">
              <div className="py-8 text-center">
                <CheckCircle2 className="h-10 w-10 text-emerald-500 mx-auto mb-2" />
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  ¡Todas tus tarjetas están al corriente!
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  No hay tarjetas con Pago_Último_Corte mayor a $0.00 en este momento.
                </p>
              </div>
            </SectionCard>
          ) : (
            <div className="space-y-3">
              {recordatorios.map((rec) => {
                const sb = semBadge(rec);
                return (
                  <div
                    key={rec.tarjeta}
                    className={`rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 ${sb.border} p-4 shadow-xs`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <BankLogo tarjeta={rec.tarjeta} size="md" className="mt-0.5" />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-extrabold text-[#0a2540] dark:text-white">
                              {rec.tarjeta}
                            </h3>
                          <Badge variant={sb.variant}>{sb.label}</Badge>
                          <Badge variant="slate">Periodo {rec.periodoCorte}</Badge>
                          {rec.validadoEstadoCuenta ? (
                            <Badge variant="ok">Validado (Edo. cuenta)</Badge>
                          ) : rec.cicloProyectado ? (
                            <Badge variant="info">Ciclo proyectado (corte día {rec.diaCorte})</Badge>
                          ) : null}
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          <span>
                            Fecha límite:{' '}
                            <strong className="text-slate-800 dark:text-slate-200">
                              {fmtFechaLargaEs(rec.fechaLimiteISO)}
                            </strong>
                          </span>
                          <span>
                            Corte:{' '}
                            <strong className="text-slate-700 dark:text-slate-300">
                              {rec.fechaCorteISO ? fmtFechaLargaEs(rec.fechaCorteISO) : `día ${rec.diaCorte}`}
                            </strong>
                          </span>
                          {!rec.validadoEstadoCuenta && rec.cicloProyectado && (
                            <span className="text-sky-700 dark:text-sky-300">
                              (Notas tenía ciclo anterior; al subir PDF o pagar se actualiza)
                            </span>
                          )}
                        </div>
                      </div>
                      </div>

                      <div className="text-left sm:text-right shrink-0">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                          Monto al corte
                        </div>
                        <div className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                          {fmtMXN(rec.montoCorte)}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onQuickPay({
                            tarjeta: rec.tarjeta,
                            monto: rec.montoCorte,
                            periodo: rec.periodoCorte,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-teal-700 to-sky-600 hover:from-teal-600 hover:to-sky-500 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition cursor-pointer"
                      >
                        <CreditCard className="h-3.5 w-3.5" />
                        Registrar Pago
                      </button>

                      <button
                        type="button"
                        disabled={Boolean(syncingTasksKey)}
                        onClick={() => void handleSyncTasks(rec.tarjeta)}
                        title="Crea o actualiza esta tarea en Google Tasks fechada 5 días antes del vencimiento"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/50 hover:bg-sky-100 dark:hover:bg-sky-900/50 disabled:opacity-50 px-3 py-2 text-xs font-bold text-sky-800 dark:text-sky-200 transition cursor-pointer"
                      >
                        {syncingTasksKey === rec.tarjeta ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <ListChecks className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                        )}
                        Google Tasks (5d)
                      </button>

                      <button
                        type="button"
                        onClick={() => descargarEventoICS(rec)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 transition cursor-pointer"
                      >
                        <CalendarPlus className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                        Recordarme (.ics)
                      </button>

                      {notifSupported && (
                        <button
                          type="button"
                          onClick={() => void handleLocalReminder(rec)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 transition cursor-pointer"
                        >
                          <Bell className="h-3.5 w-3.5 text-amber-500" />
                          Notificación local
                        </button>
                      )}

                      {!isDemoMode && (
                        <button
                          type="button"
                          disabled={emailSendingCard === rec.tarjeta}
                          onClick={() => void handleEmailReminder(rec)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 transition cursor-pointer"
                        >
                          {emailSendingCard === rec.tarjeta ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Mail className="h-3.5 w-3.5 text-sky-600" />
                          )}
                          Aviso por correo
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ============================================================
          MÓDULO 4: GESTOR DRIVE + SUBIDA DE PDFs + ANÁLISIS GEMINI AI
          ============================================================ */}
      {subTab === 'pdfs' && (
        <div className="space-y-4">
          {/* Árbol de Carpetas YYYY-MM */}
          <SectionCard
            title="Carpeta Drive: Estados de Cuenta"
            subtitle="Subcarpetas YYYY-MM ordenadas de más reciente a más antigua · Cero sobrescritura ni borrado"
            right={
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={creatingFolder}
                  onClick={() => void handleUseCurrentMonth()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 hover:bg-teal-600 disabled:opacity-50 px-3 py-1.5 text-xs font-bold text-white transition cursor-pointer"
                >
                  {creatingFolder ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FolderPlus className="h-3.5 w-3.5" />}
                  Usar/Crear {periodoActualYYYYMM()}
                </button>
                <button
                  type="button"
                  disabled={statementsLoading}
                  onClick={() => void onRefreshStatements(statements?.periodoActivo)}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Recargar carpetas Drive"
                >
                  <RefreshCw className={`h-4 w-4 ${statementsLoading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            }
          >
            {statementsError && (
              <div className="mb-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 p-3 text-xs text-red-700 dark:text-red-300">
                {statementsError}
              </div>
            )}

            {statementsLoading && !statements ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                Leyendo subcarpetas de Google Drive...
              </div>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  {(statements?.carpetas || []).map((folder) => {
                    const active = folder.periodo === statements?.periodoActivo;
                    return (
                      <button
                        key={folder.id}
                        type="button"
                        onClick={() => void handleSelectMonth(folder.periodo)}
                        className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                          active
                            ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200 shadow-xs'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300 hover:border-teal-400'
                        }`}
                      >
                        <FolderOpen className="h-4 w-4 text-amber-500" />
                        <span className="tabular-nums">{folder.periodo}</span>
                        <span className="rounded-full bg-white/80 dark:bg-slate-900 px-1.5 py-0.5 text-[10px] tabular-nums">
                          {folder.totalArchivos} PDF
                        </span>
                      </button>
                    );
                  })}
                </div>

                {statements?.rootFolderUrl && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1.5">
                      <Sparkles className={`h-3.5 w-3.5 ${geminiReady ? 'text-teal-600' : 'text-slate-400'}`} />
                      {geminiReady
                        ? isDemoMode
                          ? 'Gemini AI: Simulación activa en Modo Demo'
                          : 'Gemini AI listo para leer tus estados de cuenta PDF'
                        : 'Gemini AI: agrega GEMINI_API_KEY en Propiedades del script de Apps Script'}
                    </span>
                    <a
                      href={activeFolderObj?.url || statements.rootFolderUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-bold text-sky-700 dark:text-sky-400 hover:underline"
                    >
                      Abrir en Google Drive <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                )}
              </>
            )}
          </SectionCard>

          {/* Subida directa de PDF + Análisis automático opcional con Gemini */}
          <SectionCard
            title="Subir Estado de Cuenta (PDF) → Drive + Gemini"
            subtitle="Guarda <Tarjeta>_<Periodo>.pdf en Drive sin sobrescribir y extrae cargos/corte con Gemini para confirmar antes de escribir en Sheets"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Tarjeta</label>
                <select
                  value={selectedCardForUpload}
                  onChange={(e) => setSelectedCardForUpload(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:border-teal-600 focus:outline-none"
                >
                  <option value="AUTO">✨ Detectar automáticamente con Gemini (recomendado)</option>
                  {data.tarjetas.map((t) => (
                    <option key={t.nombre} value={t.nombre}>
                      {t.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Periodo (YYYY-MM)
                </label>
                <input
                  type="month"
                  value={uploadPeriodo}
                  onChange={(e) => setUploadPeriodo(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white tabular-nums focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`rounded-2xl border-2 border-dashed p-5 text-center transition cursor-pointer ${
                dragActive
                  ? 'border-teal-500 bg-teal-50/70 dark:bg-teal-950/40'
                  : 'border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/60 hover:border-teal-500'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => validateAndSetFile(e.target.files?.[0] || null)}
              />
              <Upload className="h-7 w-7 mx-auto text-teal-600 dark:text-teal-400 mb-2" />
              {selectedFile ? (
                <div>
                  <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">{selectedFile.name}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    {fmtFileSize(selectedFile.size)} · Toca para cambiar de archivo
                  </p>
                </div>
              ) : (
                <div>
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Toca para elegir un PDF desde tu celular o arrástralo aquí
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">Solo PDF · Límite máximo 15 MB</p>
                </div>
              )}
            </div>

            <label className="mt-3 flex items-center gap-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoAnalyzeGemini}
                onChange={(e) => setAutoAnalyzeGemini(e.target.checked)}
                className="h-4 w-4 rounded accent-teal-600"
              />
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                Analizar automáticamente con Gemini al subir (siempre con vista previa antes de escribir en Sheets)
              </span>
            </label>

            {uploadProgress > 0 && (
              <div className="mt-3 space-y-1">
                <div className="flex justify-between text-[11px] font-bold text-teal-700 dark:text-teal-300">
                  <span>Subiendo a Google Drive...</span>
                  <span className="tabular-nums">{uploadProgress}%</span>
                </div>
                <ProgressBar pct={uploadProgress} heightClass="h-2" colorClass="bg-teal-600" />
              </div>
            )}

            {uploadError && (
              <div className="mt-3 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 p-3 text-xs font-semibold text-red-700 dark:text-red-300">
                {uploadError}
              </div>
            )}

            {uploadSuccess && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 p-3 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                <span>{uploadSuccess.text}</span>
                {uploadSuccess.url && (
                  <a
                    href={uploadSuccess.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 underline font-bold"
                  >
                    Ver PDF en Drive <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            )}

            <button
              type="button"
              disabled={uploading || !selectedFile}
              onClick={() => void handleUploadSubmit()}
              className="mt-3 w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-700 to-sky-600 hover:from-teal-600 hover:to-sky-500 disabled:opacity-50 py-3 px-4 text-sm font-extrabold text-white shadow-sm transition cursor-pointer"
            >
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              {uploading
                ? 'Subiendo PDF a Drive...'
                : autoAnalyzeGemini
                ? `Subir a ${uploadPeriodo} y Analizar con Gemini`
                : `Subir a Estados de Cuenta / ${uploadPeriodo}`}
            </button>
          </SectionCard>

          {/* Estado de análisis Gemini o error */}
          {analyzingFileId && (
            <div className="rounded-2xl border border-teal-300 dark:border-teal-800 bg-teal-50/80 dark:bg-teal-950/40 p-4 flex items-center gap-3 text-xs font-bold text-teal-800 dark:text-teal-200">
              <Loader2 className="h-5 w-5 animate-spin text-teal-600 shrink-0" />
              <span>Gemini está leyendo tu estado de cuenta PDF desde Drive para extraer fechas de corte, pago exigible y cargos...</span>
            </div>
          )}

          {geminiError && (
            <div className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-4 text-xs font-semibold text-red-700 dark:text-red-300">
              {geminiError}
            </div>
          )}

          {applySuccess && (
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 p-4 flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{applySuccess}</span>
            </div>
          )}

          {/* PANEL DE REVISIÓN GEMINI (CONFIRMACIÓN OBLIGATORIA ANTES DE ESCRIBIR EN SHEETS) */}
          {analysis && (
            <SectionCard
              title={`Vista Previa Gemini — ${analysis.tarjeta}`}
              subtitle={`${analysis.fileName} · Modelo: ${analysis.modelo} · Revisa y confirma antes de escribir en Google Sheets`}
              right={
                <button
                  type="button"
                  onClick={() => setAnalysis(null)}
                  className="rounded-lg p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  aria-label="Cerrar vista previa Gemini"
                >
                  <X className="h-4 w-4" />
                </button>
              }
              className="border-2 border-teal-600 dark:border-teal-500"
            >
              {analysis.resumenBreve && (
                <div className="mb-3 rounded-xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-900 p-3 text-xs text-teal-900 dark:text-teal-100">
                  <strong className="inline-flex items-center gap-1 mr-1">
                    <Sparkles className="h-3.5 w-3.5 text-teal-600" /> Resumen Gemini:
                  </strong>
                  {analysis.resumenBreve}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-4">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3">
                  <div className="text-[10.5px] font-bold uppercase text-slate-500">Pago sin intereses</div>
                  <div className="text-base font-extrabold text-teal-700 dark:text-teal-300 tabular-nums mt-0.5">
                    {fmtMXN(analysis.pagoParaNoGenerarIntereses)}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3">
                  <div className="text-[10.5px] font-bold uppercase text-slate-500">Fecha Corte / Límite</div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white mt-1">
                    {analysis.fechaCorte || '—'} / {analysis.fechaLimitePago || '—'}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3">
                  <div className="text-[10.5px] font-bold uppercase text-slate-500">Pago Mínimo</div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                    {fmtMXN(analysis.pagoMinimo)}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3">
                  <div className="text-[10.5px] font-bold uppercase text-slate-500">Saldo MSI Detectado</div>
                  <div className="text-sm font-bold text-orange-600 dark:text-orange-400 tabular-nums mt-0.5">
                    {fmtMXN(analysis.saldoMsiDetectado)}
                  </div>
                </div>
              </div>

              {/* Opciones de actualización en Tarjetas (preservando fórmulas) */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 mb-4 space-y-2 text-xs">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={updateCardSummary}
                    onChange={(e) => setUpdateCardSummary(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-teal-600"
                  />
                  <span>
                    <strong>Actualizar corte en pestaña Tarjetas</strong> (Col E <code>Pago_Último_Corte</code> ={' '}
                    <strong className="tabular-nums">{fmtMXN(analysis.pagoParaNoGenerarIntereses)}</strong> y Col H <code>Notas</code>).{' '}
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-semibold">
                      <ShieldCheck className="h-3.5 w-3.5" /> Nunca toca fórmulas de Col G ni Col I.
                    </span>
                  </span>
                </label>

                {updateCardSummary && analysis.saldoMsiDetectado > 0 && (
                  <label className="flex items-start gap-2.5 pl-6 cursor-pointer text-slate-600 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={updateCardMsi}
                      onChange={(e) => setUpdateCardMsi(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-teal-600"
                    />
                    <span>
                      También actualizar Col F (<code>Saldo_MSI_Pendiente</code>) a{' '}
                      <strong className="tabular-nums">{fmtMXN(analysis.saldoMsiDetectado)}</strong>
                    </span>
                  </label>
                )}
              </div>

              {/* Auditoría Automática PDF vs Tickets (3 estados) */}
              {(() => {
                const counts = analysis.conciliacion || {
                  totalPdf: analysis.comprasContado.length,
                  coincidentes: analysis.comprasContado.filter((c) => c.estadoConciliacion === 'coincide').length,
                  faltantes: analysis.comprasContado.filter((c) => !c.posibleDuplicado).length,
                  duplicados: analysis.comprasContado.filter((c) => c.estadoConciliacion === 'posible_duplicado').length,
                };
                return (
                  <div className="mb-4 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-2.5">
                      <div className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">Coinciden</div>
                      <div className="text-base font-extrabold text-emerald-800 dark:text-emerald-200 tabular-nums">
                        {counts.coincidentes}
                      </div>
                      <div className="text-[10px] text-emerald-700/80 dark:text-emerald-300/80">Ya en Tickets</div>
                    </div>
                    <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-2.5">
                      <div className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300">Faltantes</div>
                      <div className="text-base font-extrabold text-amber-800 dark:text-amber-200 tabular-nums">
                        {counts.faltantes}
                      </div>
                      <div className="text-[10px] text-amber-700/80 dark:text-amber-300/80">Listos a importar</div>
                    </div>
                    <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 p-2.5">
                      <div className="text-[10px] font-bold uppercase text-red-700 dark:text-red-300">Revisar / Dup.</div>
                      <div className="text-base font-extrabold text-red-800 dark:text-red-200 tabular-nums">
                        {counts.duplicados}
                      </div>
                      <div className="text-[10px] text-red-700/80 dark:text-red-300/80">Posible repetido</div>
                    </div>
                  </div>
                );
              })()}

              {/* Lista interactiva de cargos de contado extraídos */}
              <div className="mb-4">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                    Conciliación de Compras de Contado ({selectedChargesCount} de {analysis.comprasContado.length} seleccionadas para Tickets)
                  </h4>
                </div>
                {analysis.comprasContado.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3">No se detectaron compras de contado nuevas en el PDF.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden max-h-64 overflow-y-auto">
                    {analysis.comprasContado.map((c, idx) => (
                      <div key={`${c.fecha}-${c.concepto}-${idx}`} className="p-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-xs bg-white dark:bg-slate-900">
                        <label className="flex items-start gap-2 min-w-0 flex-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedCharges[idx])}
                            onChange={(e) =>
                              setSelectedCharges((prev) => ({ ...prev, [idx]: e.target.checked }))
                            }
                            className="mt-0.5 h-4 w-4 accent-teal-600 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 dark:text-white truncate">{c.concepto}</div>
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                              <span className="tabular-nums">{c.fecha}</span>
                              {c.estadoConciliacion === 'coincide' ? (
                                <Badge variant="ok">Coincide en Tickets</Badge>
                              ) : c.estadoConciliacion === 'posible_duplicado' || c.posibleDuplicado ? (
                                <Badge variant="bad">Posible duplicado</Badge>
                              ) : (
                                <Badge variant="warn">Faltante en Tickets</Badge>
                              )}
                            </div>
                          </div>
                        </label>
                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            value={chargeCategories[idx] || c.categoria || 'Otros'}
                            onChange={(e) =>
                              setChargeCategories((prev) => ({ ...prev, [idx]: e.target.value }))
                            }
                            aria-label="Categoría del cargo"
                            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-[11px] text-slate-800 dark:text-slate-200"
                          >
                            {data.categorias.map((cat) => (
                              <option key={cat.categoria} value={cat.categoria}>
                                {cat.categoria}
                              </option>
                            ))}
                          </select>
                          <span className="font-extrabold tabular-nums text-slate-900 dark:text-white min-w-[74px] text-right">
                            {fmtMXN(c.monto)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {analysis.comprasMsi.length > 0 && (
                <div className="mb-4">
                  <h4 className="text-xs font-extrabold text-slate-800 dark:text-slate-100 mb-1.5">
                    Planes MSI detectados en el PDF ({analysis.comprasMsi.length}) — solo lectura/auditoría
                  </h4>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-2.5 space-y-1.5 text-[11.5px] max-h-36 overflow-y-auto">
                    {analysis.comprasMsi.map((m, idx) => (
                      <div key={`${m.concepto}-${idx}`} className="flex justify-between gap-2">
                        <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                          {m.concepto} ({m.cuotaActual}/{m.plazoTotal})
                        </span>
                        <span className="shrink-0 tabular-nums text-slate-600 dark:text-slate-300">
                          {fmtMXN(m.pagoMensual)}/mes · Pend: <strong>{fmtMXN(m.saldoPendiente)}</strong>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={applyingExtract || (!updateCardSummary && selectedChargesCount === 0)}
                  onClick={() => void handleApplyExtract()}
                  className="flex items-center justify-center gap-2 rounded-xl bg-teal-700 hover:bg-teal-600 disabled:opacity-50 py-2.5 px-4 text-xs font-extrabold text-white transition cursor-pointer"
                >
                  {applyingExtract ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                  {applyingExtract
                    ? 'Aplicando a Google Sheets...'
                    : `Confirmar e Importar (${selectedChargesCount} cargos)`}
                </button>
                <button
                  type="button"
                  disabled={applyingExtract}
                  onClick={() => setAnalysis(null)}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 py-2.5 px-4 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                >
                  Descartar vista previa
                </button>
              </div>
            </SectionCard>
          )}

          {/* Checklist de Cobertura de las 13 Tarjetas */}
          {statements && (
            <SectionCard
              title={`Checklist de Cobertura (${statements.periodoActivo})`}
              subtitle={`${statements.resumenCobertura.cubiertas} de ${statements.resumenCobertura.totalTarjetas} tarjetas con PDF detectado`}
              right={
                <Badge
                  variant={statements.resumenCobertura.faltantes === 0 ? 'ok' : 'warn'}
                  className="tabular-nums"
                >
                  {statements.resumenCobertura.cubiertas}/{statements.resumenCobertura.totalTarjetas} cubiertas
                </Badge>
              }
            >
              {activeFolderObj && activeFolderObj.totalArchivos > statements.resumenCobertura.cubiertas && (
                <div className="mb-3 rounded-xl border border-sky-200 dark:border-sky-900/60 bg-sky-50/70 dark:bg-sky-950/30 p-3 text-xs text-sky-900 dark:text-sky-200">
                  <strong>Tienes {activeFolderObj.totalArchivos} PDF(s) ya cargados en Drive ({statements.periodoActivo})</strong> cuyos nombres de banco no incluyen el nombre de la tarjeta (por eso aún no se marcan en verde arriba). Baja a <strong>«Archivos en carpeta {statements.periodoActivo}»</strong> y elige la tarjeta en 1 toque o pulsa <strong>✨ Analizar</strong> para que Gemini la detecte sola.
                </div>
              )}

              <div className="mb-3">
                <ProgressBar
                  pct={
                    statements.resumenCobertura.totalTarjetas > 0
                      ? (statements.resumenCobertura.cubiertas / statements.resumenCobertura.totalTarjetas) * 100
                      : 0
                  }
                  heightClass="h-2.5"
                  colorClass="bg-emerald-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {statements.cobertura.map((item) => (
                  <div
                    key={item.tarjeta}
                    className={`rounded-xl border p-3 flex items-center justify-between gap-2 ${
                      item.cubierto
                        ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20'
                        : 'border-amber-200/80 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/15'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <BankLogo tarjeta={item.tarjeta} size="sm" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#0a2540] dark:text-white truncate">{item.tarjeta}</div>
                        {item.cubierto && item.archivo ? (
                          <div className="text-[11px] text-emerald-700 dark:text-emerald-300 truncate">
                            {item.archivo.name}
                          </div>
                        ) : (
                          <div className="text-[11px] text-amber-700 dark:text-amber-300">Falta subir PDF</div>
                        )}
                      </div>
                    </div>

                    {item.cubierto && item.archivo ? (
                      <div className="shrink-0 flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={analyzingFileId === item.archivo.id}
                          onClick={() =>
                            void runGeminiAnalysis(item.archivo!.id, item.tarjeta, statements.periodoActivo)
                          }
                          title="Leer PDF con Gemini y previsualizar cargos"
                          className="inline-flex items-center gap-1 rounded-lg bg-teal-700 hover:bg-teal-600 disabled:opacity-50 px-2 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                        >
                          {analyzingFileId === item.archivo.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Sparkles className="h-3 w-3" />
                          )}
                          Gemini
                        </button>
                        <a
                          href={item.archivo.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-2 py-1.5 text-[11px] font-bold text-white"
                        >
                          PDF <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCardForUpload(item.tarjeta);
                          setUploadPeriodo(statements.periodoActivo);
                          fileInputRef.current?.click();
                        }}
                        className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-amber-500 hover:bg-amber-400 px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                      >
                        Subir
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </SectionCard>
          )}

          {/* Lista completa de PDFs en la subcarpeta seleccionada */}
          {activeFolderObj && activeFolderObj.archivos.length > 0 && (
            <SectionCard
              title={`Archivos en carpeta ${activeFolderObj.periodo}`}
              subtitle={`${activeFolderObj.archivos.length} PDF(s) en Drive · ${
                unmatchedFiles.length > 0
                  ? `${unmatchedFiles.length} sin identificar — usa Gemini en 1 toque para detectarlos y ordenarlos`
                  : 'Todos los archivos tienen tarjeta asignada'
              }`}
              right={
                unmatchedFiles.length > 0 ? (
                  <button
                    type="button"
                    disabled={batchDetecting || Boolean(identifyingFileId)}
                    onClick={() => void handleAutoDetectAllUnmatched(activeFolderObj.periodo, unmatchedFiles)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-teal-700 to-sky-600 hover:from-teal-600 hover:to-sky-500 disabled:opacity-50 px-3 py-1.5 text-xs font-extrabold text-white shadow-xs cursor-pointer"
                  >
                    {batchDetecting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    {batchDetecting
                      ? 'Detectando...'
                      : `Auto-detectar ${unmatchedFiles.length} PDF(s) con Gemini`}
                  </button>
                ) : null
              }
            >
              {batchProgress && (
                <div className="mb-3 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/40 p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold text-teal-800 dark:text-teal-200">
                    <span className="truncate pr-2">
                      Leyendo {batchProgress.current} de {batchProgress.total}: {batchProgress.fileName}
                    </span>
                    <span className="tabular-nums shrink-0">
                      {Math.round((batchProgress.current / Math.max(batchProgress.total, 1)) * 100)}%
                    </span>
                  </div>
                  <ProgressBar
                    pct={(batchProgress.current / Math.max(batchProgress.total, 1)) * 100}
                    heightClass="h-2"
                    colorClass="bg-teal-600"
                  />
                </div>
              )}

              {batchSummary && (
                <div className="mb-3 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/80 dark:bg-emerald-950/40 px-3 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
                  <span>{batchSummary}</span>
                  <button
                    type="button"
                    onClick={() => setBatchSummary(null)}
                    className="text-emerald-600 hover:text-emerald-900 dark:hover:text-white cursor-pointer"
                    aria-label="Cerrar aviso"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto">
                {activeFolderObj.archivos.map((f) => {
                  const matchedEntry = statements?.cobertura.find((c) => c.archivo?.id === f.id);
                  return (
                    <div key={f.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="h-4 w-4 text-red-500 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{f.name}</div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 tabular-nums">
                            <span>{fmtFileSize(f.size)} · {f.updated.slice(0, 10)}</span>
                            {matchedEntry ? (
                              <Badge variant="ok">{matchedEntry.tarjeta}</Badge>
                            ) : (
                              <Badge variant="warn">Sin tarjeta asignada</Badge>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 flex flex-wrap items-center gap-1.5">
                        {!matchedEntry && (
                          <>
                            <button
                              type="button"
                              disabled={batchDetecting || identifyingFileId === f.id}
                              onClick={() => void handleIdentifySingle(f.id, activeFolderObj.periodo)}
                              title="Gemini lee este PDF, detecta de qué tarjeta es, lo etiqueta y ordena su nombre en Drive"
                              className="inline-flex items-center gap-1 rounded-lg bg-teal-700 hover:bg-teal-600 disabled:opacity-50 px-2.5 py-1 text-[11px] font-extrabold text-white cursor-pointer"
                            >
                              {identifyingFileId === f.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Sparkles className="h-3 w-3" />
                              )}
                              {identifyingFileId === f.id ? 'Detectando...' : 'Detectar'}
                            </button>
                            <select
                              defaultValue=""
                              disabled={taggingFileId === f.id || batchDetecting}
                              aria-label={`Asignar tarjeta a ${f.name}`}
                              onChange={async (e) => {
                                const cardVal = e.target.value;
                                if (!cardVal) return;
                                setTaggingFileId(f.id);
                                try {
                                  await onTagPdf({
                                    fileId: f.id,
                                    tarjeta: cardVal,
                                    periodo: activeFolderObj.periodo,
                                  });
                                } finally {
                                  setTaggingFileId(null);
                                }
                              }}
                              className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/40 px-2 py-1 text-[11px] font-bold text-amber-900 dark:text-amber-200 focus:outline-none"
                            >
                              <option value="">
                                {taggingFileId === f.id ? 'Vinculando...' : 'O elegir manual...'}
                              </option>
                              {data.tarjetas.map((t) => (
                                <option key={t.nombre} value={t.nombre} className="text-slate-900">
                                  {t.nombre}
                                </option>
                              ))}
                            </select>
                          </>
                        )}
                        {matchedEntry &&
                          !f.name
                            .toLowerCase()
                            .includes(activeFolderObj.periodo.toLowerCase()) && (
                            <button
                              type="button"
                              disabled={taggingFileId === f.id}
                              onClick={async () => {
                                setTaggingFileId(f.id);
                                try {
                                  await onTagPdf({
                                    fileId: f.id,
                                    tarjeta: matchedEntry.tarjeta,
                                    periodo: activeFolderObj.periodo,
                                    renombrar: true,
                                  });
                                } finally {
                                  setTaggingFileId(null);
                                }
                              }}
                              title={`Renombrar limpio en Drive a ${matchedEntry.tarjeta.replace(/[^a-zA-Z0-9]+/g, '_')}_${activeFolderObj.periodo}.pdf`}
                              className="inline-flex items-center gap-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 px-2 py-1 text-[11px] font-bold text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/60 cursor-pointer"
                            >
                              {taggingFileId === f.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : null}
                              Ordenar nombre
                            </button>
                          )}
                        <button
                          type="button"
                          disabled={analyzingFileId === f.id || batchDetecting}
                          onClick={() =>
                            void runGeminiAnalysis(f.id, matchedEntry?.tarjeta || '', activeFolderObj.periodo)
                          }
                          title="Gemini extrae fechas de corte, pago exigible y todos los cargos de este PDF"
                          className="inline-flex items-center gap-1 rounded-lg bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 px-2 py-1 text-[11px] font-bold text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/60 cursor-pointer"
                        >
                          {analyzingFileId === f.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Sparkles className="h-3 w-3" />
                          )}
                          Analizar
                        </button>
                        <a
                          href={f.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          Ver <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            </SectionCard>
          )}
        </div>
      )}
    </div>
  );
}
