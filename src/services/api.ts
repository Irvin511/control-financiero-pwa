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
  MonthCloseSnapshot,
  OfflineQueueItem,
  PagoPayload,
  ReceiptScanResult,
  RecurringExpense,
  StatementsResponse,
  SyncGoogleTasksResult,
  TicketPayload,
  UpdateTicketPayload,
  UploadStatementPayload,
} from '../types/finance';
import { reconcileDashboardData } from '../utils/format';

const CONFIG_KEY = 'cf_irvin_config_v1';
const LEGACY_CACHE_KEYS = ['cf_irvin_dashboard_cache_v1', 'cf_irvin_statements_cache_v1'];
const CACHE_KEY = 'cf_irvin_dashboard_cache_v2';
const STATEMENTS_CACHE_KEY = 'cf_irvin_statements_cache_v2';
const OFFLINE_QUEUE_KEY = 'cf_irvin_offline_queue_v1';
const COACH_CACHE_KEY = 'cf_irvin_coach_cache_v1';
const RECURRING_KEY = 'cf_irvin_recurring_v1';

// Invalidar automáticamente cachés viejas de versiones previas al cargar el bundle nuevo
try {
  LEGACY_CACHE_KEYS.forEach((k) => localStorage.removeItem(k));
} catch {
  // Ignorar
}

export function loadCachedCoach(): FinancialCoachResult | null {
  try {
    const raw = localStorage.getItem(COACH_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as FinancialCoachResult;
  } catch {
    return null;
  }
}

export function saveCachedCoach(res: FinancialCoachResult): void {
  try {
    localStorage.setItem(COACH_CACHE_KEY, JSON.stringify(res));
  } catch {
    // Ignorar
  }
}

export function loadRecurringList(): RecurringExpense[] | null {
  try {
    const raw = localStorage.getItem(RECURRING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RecurringExpense[]) : null;
  } catch {
    return null;
  }
}

export function saveRecurringList(items: RecurringExpense[]): void {
  try {
    localStorage.setItem(RECURRING_KEY, JSON.stringify(items));
  } catch {
    // Ignorar
  }
}

export function loadOfflineQueue(): OfflineQueueItem[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineQueueItem[]) : [];
  } catch {
    return [];
  }
}

export function saveOfflineQueue(items: OfflineQueueItem[]): void {
  try {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items));
  } catch {
    // Ignorar
  }
}

export const DEFAULT_CONFIG: AppConfig = {
  apiUrl: '',
  apiToken: '',
  demoMode: false,
};

export function loadConfig(): AppConfig {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return { ...DEFAULT_CONFIG };
    const parsed = JSON.parse(raw);
    return {
      apiUrl: String(parsed.apiUrl || '').trim(),
      apiToken: String(parsed.apiToken || '').trim(),
      demoMode: Boolean(parsed.demoMode),
    };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function saveConfig(cfg: AppConfig): void {
  localStorage.setItem(
    CONFIG_KEY,
    JSON.stringify({
      apiUrl: cfg.apiUrl.trim(),
      apiToken: cfg.apiToken.trim(),
      demoMode: cfg.demoMode,
    })
  );
}

export function isConfigReady(cfg: AppConfig): boolean {
  return (
    Boolean(cfg.apiUrl) &&
    /^https:\/\/script\.google\.com\/macros\/s\/.+\/exec/i.test(cfg.apiUrl.trim()) &&
    Boolean(cfg.apiToken) &&
    cfg.apiToken.trim() !== '[INSERTAR_TOKEN_SECRETO]'
  );
}

export interface CachedDashboard {
  data: DashboardData;
  updatedAt: string;
}

export function loadCachedDashboard(): CachedDashboard | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.data || !Array.isArray(parsed.data.tarjetas)) return null;
    return {
      data: reconcileDashboardData(parsed.data as DashboardData),
      updatedAt: String(parsed.updatedAt || ''),
    };
  } catch {
    return null;
  }
}

export function saveCachedDashboard(data: DashboardData): string {
  const updatedAt = new Date().toISOString();
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ data, updatedAt }));
  } catch {
    // Ignorar cuota llena de localStorage
  }
  return updatedAt;
}

export function loadCachedStatements(): StatementsResponse | null {
  try {
    const raw = localStorage.getItem(STATEMENTS_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StatementsResponse;
  } catch {
    return null;
  }
}

export function saveCachedStatements(data: StatementsResponse): void {
  try {
    localStorage.setItem(STATEMENTS_CACHE_KEY, JSON.stringify(data));
  } catch {
    // Ignorar
  }
}

export function clearLocalCaches(): void {
  LEGACY_CACHE_KEYS.forEach((k) => localStorage.removeItem(k));
  localStorage.removeItem(CACHE_KEY);
  localStorage.removeItem(STATEMENTS_CACHE_KEY);
}

/**
 * Purga cachés locales + respuestas viejas de Sheets/CSV en Cache Storage y pide actualización al Service Worker.
 */
export async function purgeAllRuntimeCaches(): Promise<void> {
  clearLocalCaches();
  if (typeof window === 'undefined') return;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg?.active) {
        reg.active.postMessage({ type: 'PURGE_DATA_CACHES' });
      }
      if (reg?.waiting) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
      await reg?.update();
    }
  } catch {
    // Ignorar en entornos sin SW
  }

  try {
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(
        keys.map(async (key) => {
          const cache = await caches.open(key);
          const reqs = await cache.keys();
          await Promise.all(
            reqs
              .filter((req) => {
                const u = req.url.toLowerCase();
                return (
                  u.includes('script.google.com') ||
                  u.includes('docs.google.com') ||
                  u.includes('sheets.googleapis.com') ||
                  u.includes('.csv') ||
                  u.includes('format=csv') ||
                  u.includes('gviz/tq') ||
                  u.includes('api=1')
                );
              })
              .map((req) => cache.delete(req))
          );
        })
      );
    }
  } catch {
    // Ignorar
  }
}

async function parseGasJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(
      'Apps Script devolvió HTML en lugar de JSON. Verifica que la URL termine en /exec, que el despliegue permita acceso a "Cualquier persona" y que hayas publicado Codigo_API.gs.'
    );
  }
  const obj = parsed as Record<string, unknown>;
  if (obj && obj.ok === false) {
    throw new Error(String(obj.error || 'Error en Google Apps Script'));
  }
  if (obj && typeof obj.error === 'string' && obj.error) {
    throw new Error(obj.error);
  }
  return parsed as T;
}

const CORS_HELP_MSG =
  'Google Apps Script bloqueó la conexión (Failed to fetch / CORS). Verifica en Apps Script → Implementar → Administrar implementaciones: (1) Seleccionaste "Versión: Nueva versión" tras pegar Codigo_API.gs, (2) "Quién tiene acceso" es exactamente "Cualquier persona" (NO "Cualquier persona con cuenta de Google") y (3) ya ejecutaste una vez listarEstadosDeCuenta para dar permisos.';

/**
 * GET compatible con CORS de Google Apps Script (sin encabezados personalizados ni cookies multi-cuenta).
 * Siempre usa `cache: 'no-store'` y añade `_ts` para invalidar cachés intermedias en recargas forzadas.
 */
async function gasGet<T>(
  cfg: AppConfig,
  action: string,
  extraParams: Record<string, string> = {},
  options?: { force?: boolean }
): Promise<T> {
  const url = new URL(cfg.apiUrl.trim());
  url.searchParams.set('api', '1');
  url.searchParams.set('action', action);
  url.searchParams.set('token', cfg.apiToken.trim());
  if (options?.force) {
    url.searchParams.set('_ts', String(Date.now()));
  }
  Object.entries(extraParams).forEach(([k, v]) => {
    if (v) url.searchParams.set(k, v);
  });

  let res: Response;
  try {
    res = await fetch(url.toString(), {
      method: 'GET',
      redirect: 'follow',
      credentials: 'omit',
      cache: 'no-store',
    });
  } catch {
    throw new Error(CORS_HELP_MSG);
  }

  if (!res.ok) {
    throw new Error(`Error HTTP ${res.status} al consultar Google Apps Script.`);
  }
  return parseGasJson<T>(res);
}

/**
 * POST compatible con CORS de Google Apps Script usando text/plain;charset=utf-8
 * para evitar bloqueos preflight OPTIONS.
 */
async function gasPost<T>(cfg: AppConfig, action: string, data: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(cfg.apiUrl.trim(), {
      method: 'POST',
      redirect: 'follow',
      credentials: 'omit',
      cache: 'no-store',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        token: cfg.apiToken.trim(),
        action,
        data,
      }),
    });
  } catch {
    throw new Error(CORS_HELP_MSG);
  }

  if (!res.ok) {
    throw new Error(`Error HTTP ${res.status} al escribir en Google Apps Script.`);
  }
  return parseGasJson<T>(res);
}

export async function testConnection(apiUrl: string, apiToken: string) {
  return gasGet<{
    ok: boolean;
    status: string;
    version: string;
    spreadsheetName: string;
    statementsFolderName: string;
    geminiConfigured?: boolean;
    geminiModel?: string;
    serverTime: string;
  }>({ apiUrl, apiToken, demoMode: false }, 'ping', {}, { force: true });
}

export async function fetchDashboard(cfg: AppConfig, options?: { force?: boolean }): Promise<DashboardData> {
  const raw = await gasGet<DashboardData>(cfg, 'dashboard', {}, options);
  return reconcileDashboardData(raw);
}

export async function fetchStatements(
  cfg: AppConfig,
  periodo?: string,
  options?: { force?: boolean }
): Promise<StatementsResponse> {
  return gasGet<StatementsResponse>(cfg, 'list_statements', periodo ? { periodo } : {}, options);
}

export async function postTicket(cfg: AppConfig, data: TicketPayload) {
  return gasPost<{ ok: boolean; idTicket: string; periodoCorte: string; ambito: string }>(cfg, 'ticket', data);
}

export async function postUpdateTicket(cfg: AppConfig, data: UpdateTicketPayload) {
  return gasPost<{ ok: boolean; id: string; periodoCorte: string; message: string }>(cfg, 'update_ticket', data);
}

export async function postDeleteTicket(cfg: AppConfig, id: string) {
  return gasPost<{ ok: boolean; id: string; message: string }>(cfg, 'delete_ticket', { id });
}

export async function postPagoTDC(cfg: AppConfig, data: PagoPayload) {
  return gasPost<{ ok: boolean; idPago: string; tarjeta: string; monto: number; periodo: string }>(cfg, 'pago', data);
}

export async function postIngreso(cfg: AppConfig, data: IngresoPayload) {
  return gasPost<{ ok: boolean; id: string; tipo: string; monto: number }>(cfg, 'ingreso', data);
}

export async function postUploadStatement(cfg: AppConfig, data: UploadStatementPayload) {
  return gasPost<{
    ok: boolean;
    fileId: string;
    fileName: string;
    viewUrl: string;
    size: number;
    periodo: string;
    tarjeta: string;
    autoDetected?: boolean;
    message?: string;
  }>(cfg, 'upload_statement', data);
}

export async function postIdentifyStatement(
  cfg: AppConfig,
  data: { fileId: string; periodo: string; renombrar?: boolean }
): Promise<IdentifyStatementResult> {
  return gasPost<IdentifyStatementResult>(cfg, 'identify_statement', data);
}

export async function postTagStatement(
  cfg: AppConfig,
  data: { fileId: string; tarjeta: string; renombrar?: boolean; periodo?: string }
) {
  return gasPost<{
    ok: boolean;
    fileId: string;
    oldName?: string;
    fileName: string;
    tarjeta: string;
    renamed?: boolean;
    message: string;
  }>(cfg, 'tag_statement', data);
}

export async function postFinancialCoach(cfg: AppConfig, enfoque = 'General'): Promise<FinancialCoachResult> {
  return gasPost<FinancialCoachResult>(cfg, 'financial_coach', { enfoque });
}

export async function postAnalyzeStatement(
  cfg: AppConfig,
  data: { fileId: string; tarjeta: string; periodo: string }
): Promise<GeminiStatementAnalysis> {
  return gasPost<GeminiStatementAnalysis>(cfg, 'analyze_statement', data);
}

export async function postAnalyzeReceipt(
  cfg: AppConfig,
  data: { mimeType: string; base64Data: string }
): Promise<ReceiptScanResult> {
  return gasPost<ReceiptScanResult>(cfg, 'analyze_receipt', data);
}

export async function postApplyStatementExtract(
  cfg: AppConfig,
  data: ApplyStatementExtractPayload
) {
  return gasPost<{
    ok: boolean;
    tarjeta: string;
    ticketsImportados: number;
    tarjetaActualizada: boolean;
    message: string;
  }>(cfg, 'apply_statement_extract', data);
}

export async function postEnsurePeriodFolder(cfg: AppConfig, periodo: string) {
  return gasPost<{ ok: boolean; id: string; periodo: string; url: string }>(cfg, 'ensure_period_folder', { periodo });
}

export async function postEmailReminder(
  cfg: AppConfig,
  data: { tarjeta: string; monto: number; fechaLimite: string; periodo: string; forzar?: boolean }
) {
  return gasPost<{ ok: boolean; duplicated: boolean; message: string; sentTo?: string }>(cfg, 'create_reminder', data);
}

export async function postSyncGoogleTasks(
  cfg: AppConfig,
  data: { tarjeta?: string; diasAntes?: number } = {}
): Promise<SyncGoogleTasksResult> {
  return gasPost<SyncGoogleTasksResult>(cfg, 'sync_google_tasks', {
    tarjeta: data.tarjeta || '',
    diasAntes: data.diasAntes ?? 5,
  });
}

const CLOSING_HISTORY_KEY = 'cf_irvin_closing_history_v1';

export function loadClosingHistory(): MonthCloseSnapshot[] {
  try {
    const raw = localStorage.getItem(CLOSING_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MonthCloseSnapshot[]) : [];
  } catch {
    return [];
  }
}

export function saveClosingHistory(items: MonthCloseSnapshot[]): void {
  try {
    localStorage.setItem(CLOSING_HISTORY_KEY, JSON.stringify(items));
  } catch {
    // Ignorar
  }
}

export async function postCloseMonth(
  cfg: AppConfig,
  data: CloseMonthPayload
): Promise<CloseMonthResult> {
  return gasPost<CloseMonthResult>(cfg, 'close_month', data);
}
