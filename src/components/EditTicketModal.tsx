import { useMemo, useState } from 'react';
import { CheckCircle2, Loader2, Trash2, X } from 'lucide-react';
import type { DashboardData, MovimientoContado, UpdateTicketPayload } from '../types/finance';
import { fmtMXN } from '../utils/format';

interface EditTicketModalProps {
  ticket: MovimientoContado;
  data: DashboardData;
  onClose: () => void;
  onSave: (payload: UpdateTicketPayload) => Promise<{ ok: boolean; message: string }>;
  onDelete: (id: string) => Promise<{ ok: boolean; message: string }>;
}

export function EditTicketModal({ ticket, data, onClose, onSave, onDelete }: EditTicketModalProps) {
  const [fecha, setFecha] = useState(ticket.fecha);
  const [concepto, setConcepto] = useState(ticket.concepto);
  const [monto, setMonto] = useState(String(ticket.monto));
  const [tarjeta, setTarjeta] = useState(ticket.tarjeta);
  const [ambito, setAmbito] = useState<'Personal' | 'Negocio - SnackPaws'>(
    ticket.ambito === 'Negocio - SnackPaws' ? 'Negocio - SnackPaws' : 'Personal'
  );
  const [categoria, setCategoria] = useState(ticket.categoria || 'Otros');
  const [notas, setNotas] = useState(ticket.notas || '');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tarjetasConMetodos = useMemo(
    () => [...(data.tarjetas || []).map((t) => t.nombre), 'Sí Vale (Vales)', 'Efectivo / Débito'],
    [data.tarjetas]
  );

  const categoriasFiltradas = useMemo(
    () => (data.categorias || []).filter((c) => c.ambito === ambito),
    [data.categorias, ambito]
  );

  const cajitaActual = useMemo(() => {
    const found = (data.categorias || []).find((c) => c.categoria === categoria);
    return found?.cajita || 'Otros';
  }, [data.categorias, categoria]);

  const handleSave = async () => {
    setError(null);
    const m = parseFloat(monto);
    if (!concepto.trim() || Number.isNaN(m) || m <= 0) {
      setError('Ingresa un concepto y un monto válido mayor a $0.');
      return;
    }
    setSaving(true);
    try {
      const res = await onSave({
        id: ticket.id,
        fecha,
        tarjeta,
        concepto: concepto.trim(),
        categoria,
        cajita: cajitaActual,
        monto: m,
        ambito,
        notas: notas.trim(),
      });
      if (res.ok) {
        onClose();
      } else {
        setError(res.message);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setError(null);
    setDeleting(true);
    try {
      const res = await onDelete(ticket.id);
      if (res.ok) {
        onClose();
      } else {
        setError(res.message);
      }
    } finally {
      setDeleting(false);
    }
  };

  const inputCls =
    'w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:border-teal-600 focus:outline-none';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Editar Ticket</h3>
            <p className="text-[11px] text-slate-500 font-mono">{ticket.id}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            aria-label="Cerrar editor"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-3 max-h-[75vh] overflow-y-auto">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Fecha</label>
              <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Monto ($ MXN)</label>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                value={monto}
                onChange={(e) => setMonto(e.target.value)}
                className={`${inputCls} tabular-nums font-bold`}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Concepto</label>
            <input type="text" value={concepto} onChange={(e) => setConcepto(e.target.value)} className={inputCls} />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Tarjeta / Método</label>
            <select value={tarjeta} onChange={(e) => setTarjeta(e.target.value)} className={inputCls}>
              {tarjetasConMetodos.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Ámbito</label>
              <select
                value={ambito}
                onChange={(e) => {
                  const nextAmb = e.target.value as 'Personal' | 'Negocio - SnackPaws';
                  setAmbito(nextAmb);
                  const first = (data.categorias || []).find((c) => c.ambito === nextAmb);
                  if (first) setCategoria(first.categoria);
                }}
                className={inputCls}
              >
                <option value="Personal">Personal</option>
                <option value="Negocio - SnackPaws">Negocio - SnackPaws</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Categoría</label>
              <select value={categoria} onChange={(e) => setCategoria(e.target.value)} className={inputCls}>
                {categoriasFiltradas.map((c) => (
                  <option key={c.categoria} value={c.categoria}>
                    {c.categoria}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Notas</label>
            <input type="text" value={notas} onChange={(e) => setNotas(e.target.value)} className={inputCls} />
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 p-2.5 text-xs font-semibold text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="pt-2 flex flex-col gap-2">
            <button
              type="button"
              disabled={saving || deleting}
              onClick={() => void handleSave()}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-teal-700 hover:bg-teal-600 disabled:opacity-50 py-2.5 px-4 text-xs font-extrabold text-white cursor-pointer"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              {saving ? 'Guardando cambios...' : 'Guardar cambios en Sheets'}
            </button>

            {!confirmDelete ? (
              <button
                type="button"
                disabled={saving || deleting}
                onClick={() => setConfirmDelete(true)}
                className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 py-2 text-xs font-bold cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Eliminar este ticket ({fmtMXN(ticket.monto)})
              </button>
            ) : (
              <div className="rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 p-3 space-y-2 text-xs">
                <p className="font-bold text-red-800 dark:text-red-200">
                  ¿Seguro que deseas eliminar «{ticket.concepto}» ({fmtMXN(ticket.monto)}) de Google Sheets?
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => void handleDelete()}
                    className="flex items-center justify-center gap-1 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-50 py-2 font-extrabold text-white cursor-pointer"
                  >
                    {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                    Sí, eliminar
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 py-2 font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
