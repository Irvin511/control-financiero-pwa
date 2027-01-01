import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownCircle,
  Camera,
  CheckCircle2,
  CreditCard,
  Loader2,
  Mic,
  MicOff,
  Receipt,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type {
  DashboardData,
  IngresoPayload,
  PagoPayload,
  PrefillPago,
  ReceiptScanResult,
  RegisterSubTab,
  TicketPayload,
} from '../types/finance';
import { fmtMXN, hoyLocalISO, periodoActualYYYYMM, PLAN_SALIDA_MSI_FECHA_LIMITE } from '../utils/format';
import { interpretarTextoTicket, sugerirCategoriaDesdeConcepto } from '../utils/parser';
import { Badge, SectionCard } from './ui/Primitives';
import { BestCardTodayCard } from './BestCardTodayCard';

interface RegisterViewProps {
  data: DashboardData;
  subTab: RegisterSubTab;
  onChangeSubTab: (tab: RegisterSubTab) => void;
  prefillPago: PrefillPago | null;
  onSubmitTicket: (payload: TicketPayload) => Promise<{ ok: boolean; message: string }>;
  onSubmitPago: (payload: PagoPayload) => Promise<{ ok: boolean; message: string }>;
  onSubmitIngreso: (payload: IngresoPayload) => Promise<{ ok: boolean; message: string }>;
  onScanReceipt: (file: File) => Promise<{ ok: boolean; result?: ReceiptScanResult; error?: string }>;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const PLAZOS_MSI = [3, 4, 6, 9, 12, 15, 18, 24];

const QUICK_EXAMPLES = [
  { label: 'Chilaquiles BBVA', text: 'Ayer 440 pesos en chilaquiles Katy de contado con BBVA' },
  { label: 'Starbucks Vexi', text: 'Hoy 95 en Starbucks con Vexi de contado' },
  { label: 'Bolsas SnackPaws 4 MSI', text: 'Hoy 561 bolsas para SnackPaws a 4 meses sin intereses con Mercado Pago' },
];

export function RegisterView({
  data,
  subTab,
  onChangeSubTab,
  prefillPago,
  onSubmitTicket,
  onSubmitPago,
  onSubmitIngreso,
  onScanReceipt,
}: RegisterViewProps) {
  // --- Estado Ticket ---
  const [vozInput, setVozInput] = useState('');
  const [listening, setListening] = useState(false);
  const [vozStatus, setVozStatus] = useState<string | null>(null);
  const [scanningReceipt, setScanningReceipt] = useState(false);
  const recogRef = useRef<SpeechRecognitionInstance | null>(null);
  const receiptInputRef = useRef<HTMLInputElement | null>(null);

  const speechSupported = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const w = window as unknown as Record<string, unknown>;
    return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
  }, []);

  const [ambito, setAmbito] = useState<'Personal' | 'Negocio - SnackPaws'>('Personal');
  const [esDevolucion, setEsDevolucion] = useState<boolean>(false);
  const [fecha, setFecha] = useState(hoyLocalISO());
  const [tarjeta, setTarjeta] = useState(data.tarjetas[0]?.nombre || 'BBVA Azul (7114)');
  const [concepto, setConcepto] = useState('');
  const [categoria, setCategoria] = useState('Otros');
  const [cajita, setCajita] = useState('Otros');
  const [monto, setMonto] = useState('');
  const [tipoPago, setTipoPago] = useState<'Contado' | 'MSI' | 'Transferencia' | 'Efectivo'>('Contado');
  const [plazo, setPlazo] = useState<number>(12);
  const [notas, setNotas] = useState('');
  const [smartBadge, setSmartBadge] = useState<string | null>(null);
  const [customRules, setCustomRules] = useState<Record<string, { categoria: string; cajita: string; ambito: 'Personal' | 'Negocio - SnackPaws' }>>(() => {
    try {
      const raw = localStorage.getItem('cf_irvin_cat_rules_v1');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [ruleSavedNotice, setRuleSavedNotice] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [ticketBusy, setTicketBusy] = useState(false);
  const [ticketFeedback, setTicketFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // --- Estado Pago TDC ---
  const [pagoTarjeta, setPagoTarjeta] = useState(prefillPago?.tarjeta || data.tarjetas[0]?.nombre || '');
  const [pagoFecha, setPagoFecha] = useState(hoyLocalISO());
  const [pagoPeriodo, setPagoPeriodo] = useState(prefillPago?.periodo || periodoActualYYYYMM());
  const [pagoMonto, setPagoMonto] = useState(
    prefillPago && prefillPago.monto > 0
      ? prefillPago.monto.toFixed(2)
      : data.tarjetas[0]?.pagoCorte
      ? data.tarjetas[0].pagoCorte.toFixed(2)
      : ''
  );
  const [pagoOrigen, setPagoOrigen] = useState('Ingresos en Banco');
  const [pagoNotas, setPagoNotas] = useState('');
  const [pagoBusy, setPagoBusy] = useState(false);
  const [pagoFeedback, setPagoFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // --- Estado Ingreso ---
  const [ingTipo, setIngTipo] = useState<IngresoPayload['tipo']>('Nómina Quincenal');
  const [ingFecha, setIngFecha] = useState(hoyLocalISO());
  const [ingConcepto, setIngConcepto] = useState('');
  const [ingMonto, setIngMonto] = useState('');
  const [ingNotas, setIngNotas] = useState('');
  const [ingBusy, setIngBusy] = useState(false);
  const [ingFeedback, setIngFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const categoriasFiltradas = useMemo(
    () => (data.categorias || []).filter((c) => c.ambito === ambito),
    [data.categorias, ambito]
  );

  const tarjetasConMetodos = useMemo(
    () => [...(data.tarjetas || []).map((t) => t.nombre), 'Sí Vale (Vales)', 'Efectivo / Débito'],
    [data.tarjetas]
  );

  const alertaMsiAntesMar2027 = tipoPago === 'MSI' && fecha < PLAN_SALIDA_MSI_FECHA_LIMITE;

  const aplicarTextoInteligente = (text: string) => {
    setVozInput(text);
    const parsed = interpretarTextoTicket(text, data.categorias || []);
    if (!parsed) {
      setVozStatus(null);
      return;
    }
    if (parsed.fecha) setFecha(parsed.fecha);
    if (parsed.monto) setMonto(String(parsed.monto));
    setTipoPago(parsed.tipoPago);
    if (parsed.plazo) setPlazo(parsed.plazo);
    if (parsed.tarjeta) setTarjeta(parsed.tarjeta);
    if (parsed.concepto) setConcepto(parsed.concepto);
    if (parsed.ambito) setAmbito(parsed.ambito);
    if (parsed.categoria) setCategoria(parsed.categoria);
    if (parsed.cajita) setCajita(parsed.cajita);
    setSmartBadge(parsed.matchedSmartCategory && parsed.categoria ? parsed.categoria : null);

    setVozStatus(
      `Detectado: ${parsed.monto ? fmtMXN(parsed.monto) : 'sin monto'} · ${parsed.tarjeta || tarjeta} · ${
        parsed.tipoPago === 'MSI' ? `${parsed.plazo || plazo} MSI` : parsed.tipoPago
      } · ${parsed.concepto || '...'}`
    );
  };

  const toggleMic = () => {
    if (!speechSupported) return;
    if (listening && recogRef.current) {
      try {
        recogRef.current.stop();
      } catch {
        // Ignorar
      }
      setListening(false);
      return;
    }
    try {
      const w = window as unknown as Record<string, new () => SpeechRecognitionInstance>;
      const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
      const r = new SR();
      recogRef.current = r;
      r.lang = 'es-MX';
      r.interimResults = true;
      r.continuous = false;
      setListening(true);
      setVozStatus('Escuchando en español (es-MX)... ej. "Hoy 200 pesos en Wingo de contado con BBVA"');

      r.onresult = (ev) => {
        let full = '';
        for (let i = 0; i < ev.results.length; i++) {
          full += ev.results[i][0].transcript + ' ';
        }
        aplicarTextoInteligente(full.trim());
      };
      r.onerror = () => {
        setListening(false);
        setVozStatus('No se pudo usar el micrófono aquí; toca el campo de texto y usa el dictado de tu teclado móvil.');
      };
      r.onend = () => {
        setListening(false);
      };
      r.start();
    } catch {
      setListening(false);
      setVozStatus('No fue posible iniciar el micrófono. Usa el dictado nativo del teclado en el campo de texto.');
    }
  };

  const findCustomRule = (text: string) => {
    const clean = text.trim().toLowerCase();
    if (!clean) return null;
    for (const [kw, rule] of Object.entries(customRules)) {
      if (kw && clean.includes(kw)) return rule;
    }
    return null;
  };

  const handleSaveCustomRule = () => {
    const key = concepto.trim().toLowerCase().split(/\s+/).slice(0, 2).join(' ');
    if (key.length < 2) return;
    const next = { ...customRules, [key]: { categoria, cajita, ambito } };
    setCustomRules(next);
    try {
      localStorage.setItem('cf_irvin_cat_rules_v1', JSON.stringify(next));
    } catch {
      // Ignorar
    }
    setRuleSavedNotice(`Regla guardada: «${key}» → ${categoria}`);
    setTimeout(() => setRuleSavedNotice(null), 3500);
  };

  const handleConceptoChange = (val: string) => {
    setConcepto(val);
    if (val.trim().length < 2) {
      setSmartBadge(null);
      return;
    }
    const custom = findCustomRule(val);
    if (custom) {
      setAmbito(custom.ambito);
      setCategoria(custom.categoria);
      setCajita(custom.cajita);
      setSmartBadge(`${custom.categoria} (tu regla)`);
      return;
    }
    if (val.trim().length < 3) {
      setSmartBadge(null);
      return;
    }
    const smart = sugerirCategoriaDesdeConcepto(val, data.categorias || [], ambito === 'Negocio - SnackPaws');
    setAmbito(smart.ambito);
    setCategoria(smart.categoria);
    setCajita(smart.cajita);
    setSmartBadge(smart.matched ? smart.categoria : null);
  };

  const handleAmbitoChange = (newAmbito: 'Personal' | 'Negocio - SnackPaws') => {
    setAmbito(newAmbito);
    const list = (data.categorias || []).filter((c) => c.ambito === newAmbito);
    const defaultCat =
      newAmbito === 'Personal'
        ? list.find((c) => c.categoria === 'Otros') || list[0]
        : list[0];
    if (defaultCat) {
      setCategoria(defaultCat.categoria);
      setCajita(defaultCat.cajita);
    }
  };

  const handleCategoriaChange = (catName: string) => {
    setCategoria(catName);
    const found = (data.categorias || []).find((c) => c.categoria === catName);
    if (found) {
      setCajita(found.cajita);
      if (
        !esDevolucion &&
        (found.tipoPago === 'MSI' || found.tipoPago === 'Contado' || found.tipoPago === 'Transferencia' || found.tipoPago === 'Efectivo')
      ) {
        setTipoPago(found.tipoPago);
      }
    }
  };

  const handleOpenPreview = () => {
    setTicketFeedback(null);
    const m = parseFloat(monto);
    if (!concepto.trim() || Number.isNaN(m) || m <= 0) {
      setTicketFeedback({ type: 'err', text: 'Completa un Concepto y un Monto mayor a $0.00.' });
      return;
    }
    setShowPreview(true);
  };

  const handleConfirmTicket = async () => {
    const m = parseFloat(monto);
    if (!concepto.trim() || Number.isNaN(m) || m <= 0) return;

    setTicketBusy(true);
    setTicketFeedback(null);
    try {
      const res = await onSubmitTicket({
        ambito,
        fecha: fecha || hoyLocalISO(),
        tarjeta,
        concepto: concepto.trim(),
        categoria,
        cajita,
        monto: m,
        tipoPago: esDevolucion ? 'Contado' : tipoPago,
        plazo: !esDevolucion && tipoPago === 'MSI' ? plazo : 1,
        notas: notas.trim(),
        esDevolucion: esDevolucion || undefined,
      });
      setShowPreview(false);
      setTicketFeedback({ type: res.ok ? 'ok' : 'err', text: res.message });
      if (res.ok) {
        setConcepto('');
        setMonto('');
        setNotas('');
        setVozInput('');
        setVozStatus(null);
        setSmartBadge(null);
        setEsDevolucion(false);
      }
    } finally {
      setTicketBusy(false);
    }
  };

  const handlePagoTarjetaChange = (cardName: string) => {
    setPagoTarjeta(cardName);
    const found = data.tarjetas.find((t) => t.nombre === cardName);
    if (found && found.pagoCorte > 0) {
      setPagoMonto(found.pagoCorte.toFixed(2));
    } else {
      setPagoMonto('');
    }
  };

  const handleSubmitPagoForm = async () => {
    setPagoFeedback(null);
    const m = parseFloat(pagoMonto);
    if (!pagoTarjeta || Number.isNaN(m) || m <= 0) {
      setPagoFeedback({ type: 'err', text: 'Selecciona tarjeta e ingresa un monto válido mayor a $0.' });
      return;
    }
    setPagoBusy(true);
    try {
      const res = await onSubmitPago({
        tarjeta: pagoTarjeta,
        fecha: pagoFecha || hoyLocalISO(),
        periodo: pagoPeriodo.trim() || periodoActualYYYYMM(),
        monto: m,
        origen: pagoOrigen,
        notas: pagoNotas.trim(),
      });
      setPagoFeedback({ type: res.ok ? 'ok' : 'err', text: res.message });
      if (res.ok) {
        setPagoNotas('');
      }
    } finally {
      setPagoBusy(false);
    }
  };

  const handleSubmitIngresoForm = async () => {
    setIngFeedback(null);
    const m = parseFloat(ingMonto);
    if (Number.isNaN(m) || m <= 0) {
      setIngFeedback({ type: 'err', text: 'Ingresa un monto válido mayor a $0.' });
      return;
    }
    setIngBusy(true);
    try {
      const res = await onSubmitIngreso({
        tipo: ingTipo,
        fecha: ingFecha || hoyLocalISO(),
        concepto: ingConcepto.trim() || ingTipo,
        monto: m,
        notas: ingNotas.trim(),
      });
      setIngFeedback({ type: res.ok ? 'ok' : 'err', text: res.message });
      if (res.ok) {
        setIngConcepto('');
        setIngMonto('');
        setIngNotas('');
      }
    } finally {
      setIngBusy(false);
    }
  };

  const handleReceiptPhotoSelected = async (file: File | null) => {
    if (!file) return;
    setScanningReceipt(true);
    setTicketFeedback(null);
    setVozStatus('Gemini está leyendo tu ticket / captura bancaria...');
    try {
      const res = await onScanReceipt(file);
      if (!res.ok || !res.result) {
        setTicketFeedback({ type: 'err', text: res.error || 'No se pudo leer la imagen del ticket.' });
        setVozStatus(null);
        return;
      }
      const r = res.result;
      if (r.fecha) setFecha(r.fecha);
      if (r.concepto) setConcepto(r.concepto);
      if (r.monto > 0) setMonto(String(r.monto));
      if (r.tarjeta) setTarjeta(r.tarjeta);
      if (r.tipoPago) setTipoPago(r.tipoPago);
      if (r.plazo > 1) setPlazo(r.plazo);
      if (r.ambito) setAmbito(r.ambito);
      if (r.categoria) setCategoria(r.categoria);
      if (r.cajita) setCajita(r.cajita);
      if (r.notas) setNotas(r.notas);
      setSmartBadge(`Gemini OCR · ${r.categoria}`);
      setVozStatus(`Ticket escaneado con Gemini: ${r.concepto} · ${fmtMXN(r.monto)} · Revisa y confirma.`);
      setShowPreview(true);
    } finally {
      setScanningReceipt(false);
      if (receiptInputRef.current) receiptInputRef.current.value = '';
    }
  };

  const inputCls =
    'w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20';

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      {/* 3 pestañas internas */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-slate-200/75 dark:bg-slate-900 p-1.5 border border-slate-200 dark:border-slate-800">
        {[
          { id: 'ticket' as const, label: 'Gasto / Ticket', icon: Receipt },
          { id: 'pago' as const, label: 'Pago Tarjeta', icon: CreditCard },
          { id: 'ingreso' as const, label: 'Ingreso / Recarga', icon: ArrowDownCircle },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeSubTab(tab.id)}
              className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 px-2 text-xs font-bold transition cursor-pointer ${
                active
                  ? 'bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* PESTAÑA 1: GASTO / TICKET */}
      {subTab === 'ticket' && (
        <BestCardTodayCard data={data} onSelectCard={(cardName) => setTarjeta(cardName)} />
      )}
      {subTab === 'ticket' && (
        <SectionCard
          title="Registro Ultra-Rápido de Gasto / Ticket"
          subtitle="Dicta por voz, escanea foto del ticket con Gemini o escribe una frase natural"
        >
          {/* Bloque Voz + Foto Ticket Gemini + Texto Inteligente */}
          <div className="rounded-2xl border border-teal-200/90 dark:border-teal-900/70 bg-teal-50/60 dark:bg-teal-950/30 p-4 mb-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="flex items-center gap-2 shrink-0">
                {speechSupported ? (
                  <button
                    type="button"
                    onClick={toggleMic}
                    className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-xs font-extrabold text-white shadow-sm transition cursor-pointer ${
                      listening
                        ? 'bg-red-600 hover:bg-red-500 animate-pulse-ring'
                        : 'bg-gradient-to-r from-teal-700 to-sky-600 hover:from-teal-600 hover:to-sky-500'
                    }`}
                  >
                    {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                    {listening ? 'Detener' : 'Voz'}
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5 rounded-xl bg-amber-100/80 dark:bg-amber-950/60 px-2.5 py-2 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                    <MicOff className="h-3.5 w-3.5 shrink-0" />
                    <span>Dicta desde tu teclado</span>
                  </div>
                )}

                <input
                  ref={receiptInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => void handleReceiptPhotoSelected(e.target.files?.[0] || null)}
                />
                <button
                  type="button"
                  disabled={scanningReceipt}
                  onClick={() => receiptInputRef.current?.click()}
                  className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 rounded-2xl border border-teal-300 dark:border-teal-700 bg-white dark:bg-slate-900 hover:bg-teal-50 dark:hover:bg-slate-800 disabled:opacity-60 px-3.5 py-3 text-xs font-extrabold text-teal-800 dark:text-teal-200 shadow-xs transition cursor-pointer"
                >
                  {scanningReceipt ? (
                    <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
                  ) : (
                    <Camera className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                  )}
                  <span>{scanningReceipt ? 'Leyendo...' : 'Foto + Gemini'}</span>
                </button>
              </div>

              <div className="flex-1 min-w-0">
                <div className="relative">
                  <Wand2 className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-teal-600 dark:text-teal-400" />
                  <input
                    type="text"
                    value={vozInput}
                    onChange={(e) => aplicarTextoInteligente(e.target.value)}
                    placeholder='Ej. "Ayer 440 en chilaquiles Katy de contado con BBVA"'
                    className="w-full rounded-xl border border-teal-300 dark:border-teal-800 bg-white dark:bg-slate-950 pl-9 pr-3 py-2.5 text-sm text-slate-900 dark:text-white focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  />
                </div>
                {vozStatus && (
                  <p className="mt-1.5 text-[11.5px] font-semibold text-teal-800 dark:text-teal-300">
                    {vozStatus}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Ejemplos rápidos:</span>
              {QUICK_EXAMPLES.map((ex) => (
                <button
                  key={ex.label}
                  type="button"
                  onClick={() => aplicarTextoInteligente(ex.text)}
                  className="rounded-lg bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-800/80 px-2.5 py-1 text-[11px] font-bold text-teal-700 dark:text-teal-300 hover:bg-teal-100/60 dark:hover:bg-teal-900/40 transition cursor-pointer"
                >
                  {ex.label}
                </button>
              ))}
            </div>
          </div>

          {/* Alerta no bloqueante de MSI antes de marzo 2027 */}
          {alertaMsiAntesMar2027 && (
            <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3.5 text-xs text-amber-900 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
              <div>
                <div className="font-extrabold">Regla del Plan de Salida de Deudas (Marzo 2027)</div>
                <p className="mt-0.5 text-amber-800/90 dark:text-amber-300/90">
                  Estás registrando una compra a <strong>{plazo} MSI</strong> antes de <strong>marzo 2027</strong>. Esto desplazará tu punto de equilibrio mensual. Puedes continuar si es indispensable (aviso no bloqueante).
                </p>
              </div>
            </div>
          )}

          {/* Selector Gasto vs. Devolución / Reembolso / Cashback TDC */}
          <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 dark:bg-slate-800/80 p-1 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setEsDevolucion(false)}
              className={`rounded-xl py-2 px-3 text-xs font-extrabold transition cursor-pointer ${
                !esDevolucion
                  ? 'bg-gradient-to-r from-[#635bff] to-[#3b82f6] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Gasto / Compra
            </button>
            <button
              type="button"
              onClick={() => {
                setEsDevolucion(true);
                setTipoPago('Contado');
                setPlazo(1);
              }}
              className={`rounded-xl py-2 px-3 text-xs font-extrabold transition cursor-pointer ${
                esDevolucion
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Devolución / Reembolso
            </button>
          </div>

          {esDevolucion && (
            <div className="mb-4 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/35 p-3 text-xs text-emerald-900 dark:text-emerald-200">
              <strong>Modo Devolución / Reembolso / Cashback:</strong> escribe el monto en positivo (ej. <code>350</code>). Se guardará como <strong>abono negativo (−$350.00)</strong> en la tarjeta para restar de tu saldo en curso y gasto del mes, sin tocar tu banco.
            </div>
          )}

          {/* Formulario estructurado */}
          <div className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Ámbito</label>
                <select
                  value={ambito}
                  onChange={(e) => handleAmbitoChange(e.target.value as 'Personal' | 'Negocio - SnackPaws')}
                  className={inputCls}
                >
                  <option value="Personal">Personal</option>
                  <option value="Negocio - SnackPaws">Negocio - SnackPaws</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Fecha</label>
                <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className={inputCls} />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                Tarjeta / Método de Pago
              </label>
              <select value={tarjeta} onChange={(e) => setTarjeta(e.target.value)} className={inputCls}>
                {tarjetasConMetodos.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300">Concepto / Comercio</label>
                {smartBadge && (
                  <Badge variant="teal">
                    <Sparkles className="h-3 w-3" /> {smartBadge}
                  </Badge>
                )}
              </div>
              <input
                type="text"
                value={concepto}
                onChange={(e) => handleConceptoChange(e.target.value)}
                placeholder={esDevolucion ? 'Ej. Reembolso Amazon, Cashback Plata...' : 'Ej. Starbucks, Wingo, Check up, Cine, Bolsas SnackPaws...'}
                className={inputCls}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Categoría</label>
                <select value={categoria} onChange={(e) => handleCategoriaChange(e.target.value)} className={inputCls}>
                  {categoriasFiltradas.map((c) => (
                    <option key={c.categoria} value={c.categoria}>
                      {c.categoria}
                    </option>
                  ))}
                </select>
                {concepto.trim().length >= 2 && (
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={handleSaveCustomRule}
                      className="text-[11px] font-bold text-[#635bff] dark:text-indigo-300 hover:underline cursor-pointer"
                    >
                      ✨ Recordar regla: «{concepto.trim().split(/\s+/).slice(0, 2).join(' ')}» → {categoria}
                    </button>
                    {ruleSavedNotice && (
                      <span className="text-[10.5px] font-bold text-emerald-600">{ruleSavedNotice}</span>
                    )}
                  </div>
                )}
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Cajita (Apartado)</label>
                <input
                  type="text"
                  value={cajita}
                  readOnly
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/70 px-3 py-2.5 text-sm text-slate-600 dark:text-slate-300"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Monto Total ($ MXN)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0.01"
                  value={monto}
                  onChange={(e) => setMonto(e.target.value)}
                  placeholder="0.00"
                  className={`${inputCls} tabular-nums font-bold`}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Tipo de Pago</label>
                <select
                  value={tipoPago}
                  onChange={(e) => setTipoPago(e.target.value as TicketPayload['tipoPago'])}
                  className={inputCls}
                >
                  <option value="Contado">Contado</option>
                  <option value="MSI">MSI (Meses Sin Intereses)</option>
                  <option value="Transferencia">Transferencia</option>
                  <option value="Efectivo">Efectivo</option>
                </select>
              </div>
            </div>

            {tipoPago === 'MSI' && (
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Plazo en Meses (MSI)
                </label>
                <select
                  value={plazo}
                  onChange={(e) => setPlazo(Number(e.target.value))}
                  className={inputCls}
                >
                  {PLAZOS_MSI.map((p) => (
                    <option key={p} value={p}>
                      {p} meses ({monto ? `${fmtMXN(Number(monto) / p)}/mes` : 'cuota mensual'})
                    </option>
                  ))}
                </select>
                {(() => {
                  const nomina = 19094.26;
                  const meta30 = nomina * 0.3;
                  const cuotasBase = Number(data.kpis?.cuotasDic) || 0;
                  const nuevaCuota = monto && Number(monto) > 0 && plazo > 0 ? Number(monto) / plazo : 0;
                  const cuotasDespues = cuotasBase + nuevaCuota;
                  const pctActual = (cuotasBase / nomina) * 100;
                  const pctDespues = (cuotasDespues / nomina) * 100;
                  const exceso = cuotasDespues > meta30;
                  return (
                    <div className="mt-2.5 rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50/90 dark:bg-amber-950/40 p-3 text-xs space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="font-extrabold text-amber-900 dark:text-amber-200">
                          Freno MSI · Regla del 30% de tu nómina
                        </span>
                        <Badge variant={exceso ? 'bad' : 'ok'} className="tabular-nums">
                          {pctActual.toFixed(0)}% → {pctDespues.toFixed(0)}% (meta ≤30%)
                        </Badge>
                      </div>
                      <p className="text-[11.5px] text-amber-900/90 dark:text-amber-200/90 leading-relaxed">
                        Hoy tus MSI suman <strong className="tabular-nums">{fmtMXN(cuotasBase)}/mes</strong> (meta sana ≤{' '}
                        <strong className="tabular-nums">{fmtMXN(meta30)}/mes</strong>).
                        {nuevaCuota > 0 && (
                          <>
                            {' '}Esta compra añade <strong className="tabular-nums">+{fmtMXN(nuevaCuota)}/mes</strong> durante{' '}
                            <strong>{plazo} meses</strong> (total <strong className="tabular-nums">{fmtMXN(cuotasDespues)}/mes</strong>).
                          </>
                        )}{' '}
                        No te bloquea: si de verdad la necesitas, confirma abajo y se guarda normal.
                      </p>
                    </div>
                  );
                })()}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Notas (opcional)</label>
              <textarea
                rows={2}
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
                placeholder="Detalle adicional..."
                className={inputCls}
              />
            </div>

            {/* Vista Previa de Confirmación Obligatoria */}
            {!showPreview ? (
              <button
                type="button"
                onClick={handleOpenPreview}
                className="w-full rounded-xl bg-gradient-to-r from-teal-700 to-sky-600 hover:from-teal-600 hover:to-sky-500 py-3 px-4 text-sm font-extrabold text-white shadow-sm transition cursor-pointer"
              >
                Revisar Vista Previa antes de Guardar
              </button>
            ) : (
              <div className="rounded-2xl border-2 border-teal-600 dark:border-teal-500 bg-teal-50/40 dark:bg-slate-950 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                    Vista Previa de Confirmación
                  </span>
                  <Badge variant={ambito === 'Negocio - SnackPaws' ? 'warn' : 'teal'}>{ambito}</Badge>
                </div>

                <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-xs">
                  <div>
                    <span className="text-slate-500">Concepto</span>
                    <div className="font-bold text-slate-900 dark:text-white">{concepto}</div>
                  </div>
                  <div>
                    <span className="text-slate-500">Monto y Pago</span>
                    <div className="font-extrabold text-teal-700 dark:text-teal-300 tabular-nums">
                      {fmtMXN(Number(monto))} · {tipoPago === 'MSI' ? `${plazo} MSI (${fmtMXN(Number(monto) / plazo)}/mes)` : tipoPago}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-500">Tarjeta / Cuenta</span>
                    <div className="font-semibold text-slate-800 dark:text-slate-200">{tarjeta}</div>
                  </div>
                  <div>
                    <span className="text-slate-500">Fecha</span>
                    <div className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">{fecha}</div>
                  </div>
                  <div>
                    <span className="text-slate-500">Categoría</span>
                    <div className="font-semibold text-slate-800 dark:text-slate-200">
                      {categoria} ({cajita})
                    </div>
                  </div>
                  {notas.trim() && (
                    <div>
                      <span className="text-slate-500">Notas</span>
                      <div className="font-medium text-slate-700 dark:text-slate-300 truncate">{notas}</div>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    disabled={ticketBusy}
                    onClick={handleConfirmTicket}
                    className="flex items-center justify-center gap-1.5 rounded-xl bg-teal-700 hover:bg-teal-600 disabled:opacity-60 py-2.5 px-3 text-xs font-extrabold text-white transition cursor-pointer"
                  >
                    {ticketBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                    {ticketBusy ? 'Guardando...' : 'Confirmar y Guardar'}
                  </button>
                  <button
                    type="button"
                    disabled={ticketBusy}
                    onClick={() => setShowPreview(false)}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 py-2.5 px-3 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition cursor-pointer"
                  >
                    Corregir
                  </button>
                </div>
              </div>
            )}

            {ticketFeedback && (
              <div
                className={`rounded-xl p-3 text-xs font-semibold ${
                  ticketFeedback.type === 'ok'
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-900'
                    : 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900'
                }`}
              >
                {ticketFeedback.text}
              </div>
            )}
          </div>
        </SectionCard>
      )}

      {/* PESTAÑA 2: PAGO DE TARJETA */}
      {subTab === 'pago' && (
        <SectionCard
          title="Registrar Pago de Tarjeta (Pagos_TDC)"
          subtitle="Descuenta del disponible en banco, actualiza Pago_Último_Corte sin tocar fórmulas y liquida MSI/Resumen del periodo"
        >
          <div className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Tarjeta a Pagar</label>
                <select value={pagoTarjeta} onChange={(e) => handlePagoTarjetaChange(e.target.value)} className={inputCls}>
                  {data.tarjetas.map((t) => (
                    <option key={t.nombre} value={t.nombre}>
                      {t.nombre} (Corte: {fmtMXN(t.pagoCorte)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Fecha de Pago</label>
                <input type="date" value={pagoFecha} onChange={(e) => setPagoFecha(e.target.value)} className={inputCls} />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Periodo de Corte (YYYY-MM)
                </label>
                <input
                  type="text"
                  value={pagoPeriodo}
                  onChange={(e) => setPagoPeriodo(e.target.value)}
                  placeholder="2026-12"
                  className={`${inputCls} tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Monto Pagado ($ MXN)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  value={pagoMonto}
                  onChange={(e) => setPagoMonto(e.target.value)}
                  placeholder="0.00"
                  className={`${inputCls} tabular-nums font-bold`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Origen de Fondos</label>
                <select value={pagoOrigen} onChange={(e) => setPagoOrigen(e.target.value)} className={inputCls}>
                  <option value="Ingresos en Banco">Ingresos en Banco</option>
                  <option value="Nómina">Nómina</option>
                  <option value="Aguinaldo / Extras">Aguinaldo / Extras</option>
                  <option value="Ventas SnackPaws">Ventas SnackPaws</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Notas / Folio</label>
                <input
                  type="text"
                  value={pagoNotas}
                  onChange={(e) => setPagoNotas(e.target.value)}
                  placeholder="Folio SPEI o referencia..."
                  className={inputCls}
                />
              </div>
            </div>

            <button
              type="button"
              disabled={pagoBusy}
              onClick={handleSubmitPagoForm}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-500 hover:to-amber-400 disabled:opacity-60 py-3 px-4 text-sm font-extrabold text-white shadow-sm transition cursor-pointer"
            >
              {pagoBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
              {pagoBusy ? 'Registrando pago...' : 'Registrar Pago de Tarjeta'}
            </button>

            {pagoFeedback && (
              <div
                className={`rounded-xl p-3 text-xs font-semibold ${
                  pagoFeedback.type === 'ok'
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-900'
                    : 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900'
                }`}
              >
                {pagoFeedback.text}
              </div>
            )}
          </div>
        </SectionCard>
      )}

      {/* PESTAÑA 3: INGRESO / RECARGA */}
      {subTab === 'ingreso' && (
        <SectionCard
          title="Registrar Ingreso o Recarga"
          subtitle="Nómina quincenal (Ingresos_Nomina), ventas SnackPaws, extras o recarga Sí Vale (Otros_Ingresos)"
        >
          <div className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Tipo de Ingreso</label>
                <select
                  value={ingTipo}
                  onChange={(e) => setIngTipo(e.target.value as IngresoPayload['tipo'])}
                  className={inputCls}
                >
                  <option value="Nómina Quincenal">Nómina Quincenal</option>
                  <option value="Venta SnackPaws">Venta SnackPaws</option>
                  <option value="Ingreso Variable / Extra">Ingreso Variable / Extra</option>
                  <option value="Recarga Sí Vale">Recarga Sí Vale (Vales)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Fecha</label>
                <input type="date" value={ingFecha} onChange={(e) => setIngFecha(e.target.value)} className={inputCls} />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Concepto / Quincena
                </label>
                <input
                  type="text"
                  value={ingConcepto}
                  onChange={(e) => setIngConcepto(e.target.value)}
                  placeholder="Ej. 2026-12 Q1, Venta 5 bolsas..."
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Monto Recibido ($ MXN)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  value={ingMonto}
                  onChange={(e) => setIngMonto(e.target.value)}
                  placeholder="0.00"
                  className={`${inputCls} tabular-nums font-bold`}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Notas (opcional)</label>
              <input
                type="text"
                value={ingNotas}
                onChange={(e) => setIngNotas(e.target.value)}
                placeholder="Referencia o cuenta destino..."
                className={inputCls}
              />
            </div>

            <button
              type="button"
              disabled={ingBusy}
              onClick={handleSubmitIngresoForm}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-700 to-teal-600 hover:from-sky-600 hover:to-teal-500 disabled:opacity-60 py-3 px-4 text-sm font-extrabold text-white shadow-sm transition cursor-pointer"
            >
              {ingBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowDownCircle className="h-4 w-4" />}
              {ingBusy ? 'Guardando ingreso...' : 'Guardar Ingreso'}
            </button>

            {ingFeedback && (
              <div
                className={`rounded-xl p-3 text-xs font-semibold ${
                  ingFeedback.type === 'ok'
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-900'
                    : 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900'
                }`}
              >
                {ingFeedback.text}
              </div>
            )}
          </div>
        </SectionCard>
      )}
    </div>
  );
}
