export interface Tarjeta {
  nombre: string;
  corte: number;
  limite: number;
  pagoCorte: number;
  msi: number;
  total: number;
  enCurso?: number;
  notas: string;
  validadoEstadoCuenta?: boolean;
}

export interface Categoria {
  categoria: string;
  cajita: string;
  presupuesto: number;
  tipoPago: 'Contado' | 'MSI' | 'Transferencia' | 'Efectivo' | string;
  ambito: 'Personal' | 'Negocio - SnackPaws';
}

export interface MsiMensualItem {
  mes: string;
  periodo: string; // YYYY-MM
  monto: number;
}

export interface BolaDeNieveItem {
  idTicket?: string;
  concepto: string;
  tarjeta: string;
  cuotas: number;
  plazoTotal: number;
  pagoMensual: number;
  saldo: number;
  montoOriginal: number;
  fin: string; // YYYY-MM
}

export interface MovimientoContado {
  id: string;
  fecha: string; // YYYY-MM-DD
  tarjeta: string;
  concepto: string;
  categoria: string;
  monto: number;
  tipoPago: string;
  periodo: string; // YYYY-MM
  ambito: 'Personal' | 'Negocio - SnackPaws' | string;
  notas: string;
}

export interface CajitaItem {
  nombre: string;
  presupuesto: number;
  gasto: number;
}

export interface SnackPawsCategoria {
  nombre: string;
  presupuesto: number;
  gastado: number;
}

export interface SnackPawsData {
  ventas: number;
  gastos: number;
  presupuesto: number;
  categorias: SnackPawsCategoria[];
}

export type SemaforoNivel = 'vencido' | 'urgente' | 'proximo' | 'holgado';

export interface RecordatorioPago {
  tarjeta: string;
  montoCorte: number;
  diaCorte: number;
  fechaCorteISO: string;
  fechaLimiteISO: string;
  diasRestantes: number;
  semaforo: SemaforoNivel;
  periodoCorte: string;
  estadoCorte: string;
  notas: string;
  cicloProyectado?: boolean;
  validadoEstadoCuenta?: boolean;
}

export interface DashboardKPIs {
  cuotasDic: number;
  periodoActual?: string;
  alivioJun27: number;
  pagoUltimoCorte: number;
  ingresoNeto: number;
  nominaMes?: number;
  otrosIngresosMes?: number;
  ventasSnackPaws?: number;
  pagosTDCTotal: number;
  gastosBancoDirecto: number;
  disponibleBanco: number;
  futuroProteccion: number;
  fondoEmergencia: number;
  pprPagado: number;
  finsusTotal: number;
  saldoSiVale: number;
  otrosIngresos: number;
  comprasMSIActivas: number;
  cuotasMSIPendientes: number;
}

export interface DashboardData {
  ok?: boolean;
  serverTime?: string;
  geminiConfigured?: boolean;
  tarjetas: Tarjeta[];
  categorias: Categoria[];
  msiMensual: MsiMensualItem[];
  bolaDeNieve: BolaDeNieveItem[];
  movimientosContado: MovimientoContado[];
  totalContado: number;
  cajitas: CajitaItem[];
  snackPaws: SnackPawsData;
  recordatorios?: RecordatorioPago[];
  periodoCortesActivo?: string;
  historialCierres?: MonthCloseSnapshot[];
  kpis: DashboardKPIs;
}

export interface DrivePdfFile {
  id: string;
  name: string;
  url: string;
  size: number;
  mimeType: string;
  updated: string;
}

export interface DriveMonthFolder {
  id: string;
  periodo: string; // YYYY-MM
  url: string;
  totalArchivos: number;
  archivos: DrivePdfFile[];
}

export interface StatementCoverageItem {
  tarjeta: string;
  cubierto: boolean;
  archivo: DrivePdfFile | null;
}

export interface StatementsResponse {
  ok: boolean;
  error?: string;
  geminiConfigured?: boolean;
  rootFolderId: string;
  rootFolderUrl: string;
  periodoActivo: string;
  carpetas: DriveMonthFolder[];
  cobertura: StatementCoverageItem[];
  resumenCobertura: {
    totalTarjetas: number;
    cubiertas: number;
    faltantes: number;
  };
}

export interface GeminiExtractedCharge {
  fecha: string;
  concepto: string;
  monto: number;
  categoria: string;
  cajita: string;
  ambito: 'Personal' | 'Negocio - SnackPaws';
  posibleDuplicado: boolean;
  estadoConciliacion?: 'coincide' | 'faltante' | 'posible_duplicado';
}

export interface GeminiExtractedMsi {
  concepto: string;
  cuotaActual: number;
  plazoTotal: number;
  pagoMensual: number;
  saldoPendiente: number;
  montoOriginal: number;
}

export interface GeminiStatementAnalysis {
  ok: boolean;
  error?: string;
  fileId: string;
  fileName: string;
  viewUrl?: string;
  modelo: string;
  tarjeta: string;
  periodoCorte: string;
  fechaCorte: string;
  fechaLimitePago: string;
  pagoParaNoGenerarIntereses: number;
  pagoMinimo: number;
  saldoTotal: number;
  saldoMsiDetectado: number;
  resumenBreve: string;
  conciliacion?: {
    totalPdf: number;
    coincidentes: number;
    faltantes: number;
    duplicados: number;
  };
  comprasContado: GeminiExtractedCharge[];
  comprasMsi: GeminiExtractedMsi[];
}

export interface IdentifyStatementResult {
  ok: boolean;
  error?: string;
  matched: boolean;
  fileId: string;
  oldName: string;
  fileName: string;
  renamed?: boolean;
  tarjeta: string;
  periodoCorte?: string;
  fechaCorte?: string;
  fechaLimitePago?: string;
  pagoParaNoGenerarIntereses?: number;
  bancoDetectado?: string;
  modelo?: string;
  message: string;
}

export interface SyncGoogleTasksResult {
  ok: boolean;
  error?: string;
  creadas: number;
  actualizadas: number;
  totalPendientes: number;
  tareas?: Array<{
    tarjeta: string;
    dueISO: string;
    fechaLimiteISO: string;
    monto: number;
    estado: string;
  }>;
  message: string;
}

export interface ReceiptScanResult {
  ok: boolean;
  error?: string;
  fecha: string;
  concepto: string;
  monto: number;
  tarjeta: string;
  tipoPago: 'Contado' | 'MSI' | 'Transferencia' | 'Efectivo';
  plazo: number;
  categoria: string;
  cajita: string;
  ambito: 'Personal' | 'Negocio - SnackPaws';
  notas: string;
}

export interface OfflineQueueItem {
  id: string;
  action: 'ticket' | 'pago' | 'ingreso';
  label: string;
  createdAt: string;
  payload: TicketPayload | PagoPayload | IngresoPayload;
}

export interface ApplyStatementExtractPayload {
  tarjeta: string;
  periodoCorte: string;
  fileName: string;
  actualizarTarjeta: boolean;
  actualizarMsiTarjeta: boolean;
  pagoParaNoGenerarIntereses: number;
  saldoMsiDetectado: number;
  fechaCorte: string;
  fechaLimitePago: string;
  ticketsAImportar: Array<{
    fecha: string;
    concepto: string;
    monto: number;
    categoria: string;
    cajita: string;
    ambito: 'Personal' | 'Negocio - SnackPaws';
  }>;
}

export interface AppConfig {
  apiUrl: string;
  apiToken: string;
  demoMode: boolean;
}

export interface TicketPayload {
  ambito: 'Personal' | 'Negocio - SnackPaws';
  fecha: string;
  tarjeta: string;
  concepto: string;
  categoria: string;
  cajita: string;
  monto: number;
  tipoPago: 'Contado' | 'MSI' | 'Transferencia' | 'Efectivo';
  plazo: number;
  notas: string;
  esDevolucion?: boolean;
}

export interface PagoPayload {
  tarjeta: string;
  fecha: string;
  periodo: string;
  monto: number;
  origen: string;
  notas: string;
}

export interface IngresoPayload {
  tipo: 'Nómina Quincenal' | 'Venta SnackPaws' | 'Ingreso Variable / Extra' | 'Recarga Sí Vale';
  fecha: string;
  concepto: string;
  monto: number;
  notas: string;
}

export interface UploadStatementPayload {
  periodo: string;
  tarjeta: string;
  fileName: string;
  mimeType: string;
  base64Data: string;
}

export interface UpdateTicketPayload {
  id: string;
  fecha: string;
  tarjeta: string;
  concepto: string;
  categoria: string;
  cajita: string;
  monto: number;
  ambito: 'Personal' | 'Negocio - SnackPaws';
  notas: string;
}

export interface RecurringExpense {
  id: string;
  nombre: string;
  monto: number;
  diaCobro: number;
  tarjeta: string;
  categoria: string;
  cajita: string;
  ambito: 'Personal' | 'Negocio - SnackPaws';
  frecuencia: 'Mensual' | 'Bimestral';
  keywords: string[];
}

export interface CoachActionItem {
  prioridad: 'alta' | 'media' | 'oportunidad' | string;
  titulo: string;
  detalle: string;
  impactoEstimado: string;
}

export interface FinancialCoachResult {
  ok: boolean;
  error?: string;
  modelo: string;
  generatedAt: string;
  puntajeSalud: number;
  estadoGeneral: string;
  resumenEjecutivo: string;
  accionesSemana: CoachActionItem[];
  alertaBuro: string;
  consejoMsi: string;
}

export interface MonthCloseSnapshot {
  periodo: string;
  closedAt: string;
  tarjetasActivas: number;
  deudaTotal: number;
  saldoMSI: number;
  utilizacionPct: number;
  disponibleBanco: number;
  futuroProteccion: number;
  saldoSiVale: number;
  pagoUltimoCorte: number;
}

export interface CloseMonthPayload {
  periodoCierre: string;
  periodoSiguiente: string;
  actualizarPeriodo: boolean;
  crearCarpetaDrive: boolean;
}

export interface CloseMonthResult {
  ok: boolean;
  error?: string;
  periodoCierre: string;
  periodoSiguiente: string;
  periodoActualizado?: boolean;
  carpetaUrl?: string;
  snapshot?: MonthCloseSnapshot;
  historialCierres?: MonthCloseSnapshot[];
  message: string;
}

export interface PrefillPago {
  tarjeta: string;
  monto: number;
  periodo: string;
}

export type MainNavTab = 'dashboard' | 'diarios' | 'registrar' | 'pagos_pdfs' | 'mas';
export type MoreSubTab = 'deudas' | 'fijos' | 'cierre' | 'contado' | 'balance' | 'snackpaws' | 'tarjetas' | 'ajustes';
export type RegisterSubTab = 'ticket' | 'pago' | 'ingreso';
export type PagosPdfsSubTab = 'recordatorios' | 'flujo' | 'pdfs';
