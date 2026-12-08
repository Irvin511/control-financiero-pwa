import type { RecordatorioPago, SemaforoNivel, Tarjeta } from '../types/finance';

export const NOMINA_PROMEDIO_MENSUAL = 19094.26;
export const PLAN_SALIDA_MSI_FECHA_LIMITE = '2027-03-01';

export const MES_MAP: Record<string, number> = {
  ene: 0, feb: 1, mar: 2, abr: 3, may: 4, jun: 5,
  jul: 6, ago: 7, sep: 8, oct: 9, nov: 10, dic: 11,
};

export const MES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const DIA_CORTO = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
export const DIA_LARGO = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

export function fmtMXN(n: number | undefined | null): string {
  const num = Number(n || 0);
  const abs = Math.abs(num);
  const formatted = '$' + abs.toLocaleString('es-MX', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return num < 0 ? `-${formatted}` : formatted;
}

export function fmtCompactMXN(n: number | undefined | null): string {
  const num = Number(n || 0);
  if (Math.abs(num) >= 1000) {
    return `${num < 0 ? '-' : ''}$${(Math.abs(num) / 1000).toFixed(1)}k`;
  }
  return `${num < 0 ? '-' : ''}$${Math.round(Math.abs(num)).toLocaleString('es-MX')}`;
}

export function fmtFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function hoyLocalISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function periodoActualYYYYMM(): string {
  return hoyLocalISO().slice(0, 7);
}

export function parseISO(s: string): Date {
  const p = String(s || '').split('-').map(Number);
  return new Date(p[0] || 2026, (p[1] || 1) - 1, p[2] || 1);
}

export function addDaysISO(s: string, days: number): string {
  const dt = parseISO(s);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function getMondayISO(dateStr: string): string {
  const dt = parseISO(dateStr);
  const day = dt.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + diff);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function fmtDiaCorto(dateStr: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}/.test(dateStr)) return '—';
  const p = dateStr.slice(0, 10).split('-').map(Number);
  return `${p[2]} ${MES_CORTO[(p[1] || 1) - 1]}`;
}

export function fmtFechaLargaEs(dateStr: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}/.test(dateStr)) return 'Sin fecha';
  const p = dateStr.slice(0, 10).split('-').map(Number);
  return `${String(p[2]).padStart(2, '0')}-${MES_CORTO[(p[1] || 1) - 1]}-${p[0]}`;
}

export function fmtPeriodoCorto(periodo: string): string {
  if (!periodo || !/^\d{4}-\d{2}/.test(periodo)) return periodo || '—';
  const [y, m] = periodo.split('-').map(Number);
  return `${MES_CORTO[(m || 1) - 1]} ${String(y).slice(-2)}`;
}

export function fmtHoraSync(iso: string | null): string {
  if (!iso) return 'Sin sincronizar';
  try {
    const d = new Date(iso);
    return d.toLocaleString('es-MX', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function parseEsDate(str: string): Date | null {
  const m = String(str || '').match(/(\d{1,2})-([a-z]{3})-(\d{4})/i);
  if (!m) return null;
  const mon = MES_MAP[m[2].toLowerCase()];
  if (mon === undefined) return null;
  return new Date(parseInt(m[3], 10), mon, parseInt(m[1], 10));
}

export function parseNotasFechas(notas: string): { corteDt: Date | null; limDt: Date | null; gap: number } {
  const mc = String(notas || '').match(/Corte\s+(\d{1,2}-[a-z]{3}-\d{4})/i);
  const ml = String(notas || '').match(/L[ií]mite\s+pago\s+(\d{1,2}-[a-z]{3}-\d{4})/i);
  const corteDt = mc ? parseEsDate(mc[1]) : null;
  const limDt = ml ? parseEsDate(ml[1]) : null;
  let gap = 20;
  if (corteDt && limDt) {
    const diff = Math.round((limDt.getTime() - corteDt.getTime()) / 86400000);
    if (diff >= 10 && diff <= 35) gap = diff;
  }
  return { corteDt, limDt, gap };
}

export function dateToISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function getEnCurso(t: Tarjeta): number {
  if (typeof t.enCurso === 'number' && !Number.isNaN(t.enCurso)) {
    return Math.max(0, t.enCurso);
  }
  return Math.max(0, Math.round(((Number(t.total) || 0) - (Number(t.pagoCorte) || 0) - (Number(t.msi) || 0)) * 100) / 100);
}

function getMostRecentClosedCorte(hoy: Date, diaCorte: number): Date {
  const y = hoy.getFullYear();
  const m = hoy.getMonth();
  const d = hoy.getDate();
  if (d >= diaCorte) {
    return new Date(y, m, diaCorte);
  }
  return new Date(y, m - 1, diaCorte);
}

export function buildRecordatoriosFromTarjetas(tarjetas: Tarjeta[], apiRecordatorios?: RecordatorioPago[]): RecordatorioPago[] {
  const hoy = parseISO(hoyLocalISO());
  const apiMap = new Map<string, RecordatorioPago>();
  (apiRecordatorios || []).forEach((r) => apiMap.set(r.tarjeta, r));

  return tarjetas
    .filter((t) => (Number(t.pagoCorte) || 0) > 0)
    .map((t) => {
      const fromApi = apiMap.get(t.nombre);
      const pf = parseNotasFechas(t.notas);
      let limDt = fromApi?.fechaLimiteISO ? parseISO(fromApi.fechaLimiteISO) : pf.limDt;
      let corteDt = fromApi?.fechaCorteISO ? parseISO(fromApi.fechaCorteISO) : pf.corteDt;
      let cicloProyectado = Boolean(fromApi?.cicloProyectado);

      // Si las Notas aún tienen fecha de un ciclo anterior (su límite ya quedó antes del corte más reciente),
      // proyectar al ciclo vigente usando el mismo intervalo real corte -> límite de esa tarjeta.
      const mostRecentCorte = getMostRecentClosedCorte(hoy, t.corte || 28);
      if (limDt && limDt.getTime() < mostRecentCorte.getTime()) {
        corteDt = mostRecentCorte;
        limDt = new Date(mostRecentCorte.getTime() + pf.gap * 86400000);
        cicloProyectado = true;
      }

      const diasRestantes = limDt ? Math.round((limDt.getTime() - hoy.getTime()) / 86400000) : 999;

      let semaforo: SemaforoNivel = 'holgado';
      if (diasRestantes <= 0) semaforo = 'vencido';
      else if (diasRestantes <= 5) semaforo = 'urgente';
      else if (diasRestantes <= 10) semaforo = 'proximo';

      const periodoCorte =
        cicloProyectado && corteDt
          ? dateToISO(corteDt).slice(0, 7)
          : fromApi?.periodoCorte ||
            (corteDt ? dateToISO(corteDt).slice(0, 7) : periodoActualYYYYMM());

      return {
        tarjeta: t.nombre,
        montoCorte: Number(t.pagoCorte) || 0,
        diaCorte: t.corte,
        fechaCorteISO: corteDt ? dateToISO(corteDt) : '',
        fechaLimiteISO: limDt ? dateToISO(limDt) : '',
        diasRestantes,
        semaforo,
        periodoCorte,
        estadoCorte: fromApi?.estadoCorte || 'Pendiente',
        notas: t.notas,
        cicloProyectado,
      };
    })
    .sort((a, b) => a.diasRestantes - b.diasRestantes);
}

export function calcularApalancamiento(tarjetas: Tarjeta[]) {
  const hoy = parseISO(hoyLocalISO());
  const y = hoy.getFullYear();
  const m = hoy.getMonth();
  const d = hoy.getDate();

  return tarjetas
    .map((t) => {
      const pf = parseNotasFechas(t.notas);
      const nextCorte = t.corte < d ? new Date(y, m + 1, t.corte) : new Date(y, m, t.corte);
      const estDue = new Date(nextCorte.getTime() + pf.gap * 86400000);
      const dias = Math.round((estDue.getTime() - hoy.getTime()) / 86400000);
      const disp = Math.max(0, (Number(t.limite) || 0) - (Number(t.total) || 0));
      return {
        nombre: t.nombre,
        dias,
        dueTxt: fmtFechaLargaEs(dateToISO(estDue)),
        disp,
        corte: t.corte,
      };
    })
    .sort((a, b) => b.dias - a.dias);
}

/**
 * Genera y descarga un archivo .ics estándar (RFC 5545) compatible con
 * Google Calendar, Apple Calendar y Android con dos alertas:
 * 1) 5 días antes a las 09:00
 * 2) El mismo día límite a las 09:00
 */
export function descargarEventoICS(rec: RecordatorioPago): void {
  const baseISO = rec.fechaLimiteISO || hoyLocalISO();
  const [y, mo, da] = baseISO.split('-').map(Number);
  const pad = (n: number) => String(n).padStart(2, '0');
  const startStr = `${y}${pad(mo)}${pad(da)}T090000`;
  const endStr = `${y}${pad(mo)}${pad(da)}T093000`;
  const now = new Date();
  const dtStamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;
  const uid = `pago-${rec.tarjeta.replace(/[^a-zA-Z0-9]/g, '')}-${baseISO}@control-financiero-irvin`;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Control Financiero Irvin Cano//PWA//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${startStr}`,
    `DTEND:${endStr}`,
    `SUMMARY:Pagar TDC ${rec.tarjeta} (${fmtMXN(rec.montoCorte)})`,
    `DESCRIPTION:Recordatorio de pago al corte.\\nTarjeta: ${rec.tarjeta}\\nMonto exacto: ${fmtMXN(rec.montoCorte)} MXN\\nPeriodo: ${rec.periodoCorte}\\nNotas: ${rec.notas}`,
    'BEGIN:VALARM',
    'TRIGGER:-P5D',
    'ACTION:DISPLAY',
    `DESCRIPTION:Faltan 5 días para pagar ${rec.tarjeta} (${fmtMXN(rec.montoCorte)})`,
    'END:VALARM',
    'BEGIN:VALARM',
    'TRIGGER:PT0S',
    'ACTION:DISPLAY',
    `DESCRIPTION:HOY vence el pago de ${rec.tarjeta} (${fmtMXN(rec.montoCorte)})`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Pago_${rec.tarjeta.replace(/[^a-zA-Z0-9]+/g, '_')}_${baseISO}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function soportaNotificaciones(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export async function programarNotificacionLocal(rec: RecordatorioPago): Promise<{ ok: boolean; message: string }> {
  if (!soportaNotificaciones()) {
    return {
      ok: false,
      message: 'Tu navegador no soporta Web Notifications API. Usa el botón de evento .ics para agendarlo en Google Calendar / iOS.',
    };
  }
  try {
    let perm = Notification.permission;
    if (perm === 'default') {
      perm = await Notification.requestPermission();
    }
    if (perm !== 'granted') {
      return {
        ok: false,
        message: 'Permiso de notificaciones denegado. Puedes descargar el evento .ics para recibir alerta en tu calendario.',
      };
    }

    const title = `Pago TDC: ${rec.tarjeta}`;
    const body = `Monto al corte: ${fmtMXN(rec.montoCorte)} · Límite: ${fmtFechaLargaEs(rec.fechaLimiteISO)} (${
      rec.diasRestantes <= 0 ? 'Vence hoy / vencido' : `faltan ${rec.diasRestantes} días`
    })`;

    new Notification(title, {
      body,
      icon: './icon.svg',
      tag: `tdc-${rec.tarjeta}-${rec.fechaLimiteISO}`,
    });

    return {
      ok: true,
      message: 'Notificación local activada. También puedes descargar el archivo .ics para alertas persistentes 5 días antes.',
    };
  } catch {
    return {
      ok: false,
      message: 'No fue posible mostrar la notificación en este dispositivo. Usa el botón .ics para agendarlo en tu calendario.',
    };
  }
}
