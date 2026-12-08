import type { Categoria } from '../types/finance';
import { addDaysISO, hoyLocalISO } from './format';

export interface ParsedVoiceTicket {
  fecha?: string;
  monto?: number;
  tipoPago: 'Contado' | 'MSI' | 'Transferencia' | 'Efectivo';
  plazo?: number;
  tarjeta?: string;
  concepto: string;
  categoria?: string;
  cajita?: string;
  ambito?: 'Personal' | 'Negocio - SnackPaws';
  matchedSmartCategory: boolean;
}

const SMART_CATEGORY_RULES: Array<{ k: string[]; cat: string; amb?: 'Personal' | 'Negocio - SnackPaws' }> = [
  { k: ['starbucks', 'sbux'], cat: 'Starbucks' },
  { k: ['the coffee', 'coffee'], cat: 'The Coffee' },
  {
    k: [
      'raspado', 'michoacana', 'nieve', 'helado', 'paleta', 'chilaquiles', 'wingo',
      'taco', 'barbacoa', 'panda', 'rappi', 'uber eats', 'didi food', 'pizza', 'sushi',
      'hamburguesa', 'restaurante', 'santa clara', 'mora mora', 'cafe', 'desayuno',
      'comida', 'cena', 'alitas', 'dulceria', 'elote', 'esquite', 'churro', 'crepa',
      'pastel', 'postre', 'torta', 'gordita', 'quesadilla', 'pozole', 'tamal',
      'oxxo', 'seven', '7 eleven', 'jugo', 'smoothie', 'antojo',
    ],
    cat: 'Restaurantes y Antojos',
  },
  {
    k: [
      'check up', 'medico', 'doctor', 'farmacia', 'dentista', 'analisis', 'laboratorio',
      'consulta', 'salud', 'gym', 'fitstore', 'proteina', 'creatina', 'medicina', 'pastilla',
    ],
    cat: 'Salud y Bienestar',
  },
  {
    k: [
      'cine', 'cinepolis', 'cinemex', 'boletos', 'netflix', 'spotify', 'youtube',
      'disney', 'hbo', 'meli+', 'melimas', 'google one', 'amazon prime', 'juego',
      'videojuego', 'clash',
    ],
    cat: 'Entretenimiento y Suscripciones',
  },
  { k: ['pase', 'caseta', 'tag', 'autopista'], cat: 'PASE / Casetas' },
  { k: ['electroluz', 'carga electrica', 'bateria'], cat: 'Electroluz' },
  {
    k: ['parquimetro', 'metrobus', 'metro', 'uber', 'didi', 'gasolina', 'estacionamiento', 'camion', 'taxi'],
    cat: 'Transporte',
  },
  {
    k: ['super', 'walmart', 'costco', 'soriana', 'chedraui', 'despensa', 'esperanza', 'pan', 'mercado', 'verdura', 'fruta'],
    cat: 'Comida / Súper',
  },
  { k: ['movistar', 'telcel', 'at&t', 'celular', 'recarga'], cat: 'Movistar' },
  { k: ['internet', 'totalplay', 'telmex', 'izzi', 'cfe', 'luz', 'agua'], cat: 'Internet' },
  { k: ['regalo', 'hermano', 'mama', 'papa', 'cumple', 'amazon', 'mercado libre'], cat: 'Regalos y Compras' },
  { k: ['pollo', 'patas', 'higado', 'molleja', 'res', 'carne', 'deshidratador', 'insumo'], cat: 'Insumos SnackPaws', amb: 'Negocio - SnackPaws' },
  { k: ['bolsa', 'empaque', 'etiqueta', 'sticker', 'caja'], cat: 'Empaque y Etiquetas', amb: 'Negocio - SnackPaws' },
  { k: ['envio', 'paqueteria', 'comision snackpaws'], cat: 'Envíos y Comisiones', amb: 'Negocio - SnackPaws' },
  { k: ['muestra', 'publicidad', 'marketing', 'volante'], cat: 'Marketing y Muestras', amb: 'Negocio - SnackPaws' },
];

const CARD_RULES: Array<{ k: string[]; name: string }> = [
  { k: ['costco', '8749'], name: 'Costco Banamex (8749)' },
  { k: ['banamex oro', 'oro banamex', 'banamex', '8773'], name: 'Banamex Oro (8773)' },
  { k: ['hsbc zero', 'zero', '8553'], name: 'HSBC Zero (8553)' },
  { k: ['hsbc viva', 'viva', '2806'], name: 'HSBC Viva (2806)' },
  { k: ['invex', 'volaris', '7074'], name: 'Volaris INVEX 0 (7074)' },
  { k: ['bbva', 'bancomer', 'azul', '7114'], name: 'BBVA Azul (7114)' },
  { k: ['mercado pago', 'mercadopago', '4199'], name: 'Mercado Pago (4199)' },
  { k: ['vexi', 'amex', 'american', '7032'], name: 'Vexi Amex (7032)' },
  { k: ['rappi', 'rappicard', '8710'], name: 'RappiCard (8710)' },
  { k: ['nu oro', 'nubank', 'nu', '0211'], name: 'Nu Oro (0211)' },
  { k: ['plata', '6898'], name: 'Plata Card (6898)' },
  { k: ['f_credit', 'f credit', 'fcredit', '2074'], name: 'F_Credit (2074)' },
  { k: ['openbank', 'open bank', '0997'], name: 'Openbank (0997)' },
  { k: ['si vale', 'sivale', 'vales', 'vale'], name: 'Sí Vale (Vales)' },
  { k: ['efectivo', 'debito', 'débito', 'banco'], name: 'Efectivo / Débito' },
];

const VALID_PLAZOS = [3, 4, 6, 9, 12, 15, 18, 24];

export function sugerirCategoriaDesdeConcepto(
  conceptoRaw: string,
  categorias: Categoria[],
  forzarSnackPaws = false
): { categoria: string; cajita: string; ambito: 'Personal' | 'Negocio - SnackPaws'; matched: boolean } {
  const txt = String(conceptoRaw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

  if (txt.length >= 2) {
    const esSnackTexto = forzarSnackPaws || txt.includes('snackpaws') || txt.includes('snack paws');
    for (const rule of SMART_CATEGORY_RULES) {
      if (rule.k.some((kw) => txt.includes(kw))) {
        const found = categorias.find((c) => c.categoria === rule.cat);
        if (found) {
          return {
            categoria: found.categoria,
            cajita: found.cajita,
            ambito: esSnackTexto && rule.amb ? rule.amb : found.ambito,
            matched: true,
          };
        }
      }
    }

    if (esSnackTexto) {
      const fallbackSp = categorias.find((c) => c.ambito === 'Negocio - SnackPaws');
      if (fallbackSp) {
        return {
          categoria: fallbackSp.categoria,
          cajita: fallbackSp.cajita,
          ambito: 'Negocio - SnackPaws',
          matched: true,
        };
      }
    }
  }

  const otros = categorias.find((c) => c.categoria === 'Otros');
  return {
    categoria: otros ? otros.categoria : 'Otros',
    cajita: otros ? otros.cajita : 'Otros',
    ambito: 'Personal',
    matched: false,
  };
}

export function interpretarTextoTicket(rawInput: string, categorias: Categoria[]): ParsedVoiceTicket | null {
  const raw = String(rawInput || '').trim();
  if (raw.length < 3) return null;

  let work = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const mencionaSnackPaws = /snack\s*paws|snackpaws/.test(work);

  // 1. Fecha
  let fecha: string | undefined;
  if (/\bantier\b|\banteayer\b/.test(work)) {
    fecha = addDaysISO(hoyLocalISO(), -2);
    work = work.replace(/\b(antier|anteayer)\b/g, ' ');
  } else if (/\bayer\b/.test(work)) {
    fecha = addDaysISO(hoyLocalISO(), -1);
    work = work.replace(/\bayer\b/g, ' ');
  } else if (/\bhoy\b/.test(work)) {
    fecha = hoyLocalISO();
    work = work.replace(/\bhoy\b/g, ' ');
  }

  // 2. Tipo de pago y plazo
  let tipoPago: 'Contado' | 'MSI' | 'Transferencia' | 'Efectivo' = 'Contado';
  let plazo: number | undefined;
  const mMes =
    work.match(/\ba\s*(\d{1,2})\s*(?:meses(?:\s+sin\s+intereses)?|msi)\b/) ||
    work.match(/\b(\d{1,2})\s*(?:meses\s+sin\s+intereses|msi)\b/);

  if (mMes) {
    tipoPago = 'MSI';
    const parsedPlazo = parseInt(mMes[1], 10);
    plazo = VALID_PLAZOS.includes(parsedPlazo) ? parsedPlazo : 12;
    work = work.replace(mMes[0], ' ');
  } else if (/\bmsi\b|meses sin intereses|\ba meses\b/.test(work)) {
    tipoPago = 'MSI';
    plazo = 12;
    work = work.replace(/meses sin intereses|\bmsi\b|\ba meses\b/g, ' ');
  } else if (/\btransferencia\b|\bspei\b/.test(work)) {
    tipoPago = 'Transferencia';
    work = work.replace(/\b(por )?(transferencia|spei)\b/g, ' ');
  } else if (/\befectivo\b/.test(work)) {
    tipoPago = 'Efectivo';
  } else if (/\bcontado\b/.test(work)) {
    tipoPago = 'Contado';
    work = work.replace(/\b(de )?contado\b/g, ' ');
  }

  // 3. Tarjeta / Método (priorizar mención explícita "con <tarjeta>" sobre comercios como Costco)
  let tarjeta: string | undefined;
  for (const rule of CARD_RULES) {
    for (const kw of rule.k) {
      const esc = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const explicitRe = new RegExp(`\\bcon(?:\\s+la)?(?:\\s+tarjeta)?(?:\\s+de)?\\s+${esc}\\b`);
      if (explicitRe.test(work)) {
        tarjeta = rule.name;
        work = work.replace(new RegExp(explicitRe.source, 'g'), ' ');
        break;
      }
    }
    if (tarjeta) break;
  }
  if (!tarjeta) {
    for (const rule of CARD_RULES) {
      for (const kw of rule.k) {
        const esc = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (new RegExp(`\\b${esc}\\b`).test(work)) {
          tarjeta = rule.name;
          work = work.replace(new RegExp(`\\b${esc}\\b`, 'g'), ' ');
          break;
        }
      }
      if (tarjeta) break;
    }
  }

  if (tipoPago === 'Efectivo' && !tarjeta) {
    tarjeta = 'Efectivo / Débito';
  }

  // 4. Monto MXN (soporta comas de miles como 1,250.50 o decimales 440.50)
  let monto: number | undefined;
  const mAmt = work.match(/(?:\$\s*|mxn\s*)?(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\s*(?:pesos|mxn|varos)?/i);
  if (mAmt) {
    const cleanNum = mAmt[1].replace(/,/g, '');
    const parsed = parseFloat(cleanNum);
    if (!Number.isNaN(parsed) && parsed > 0) {
      monto = parsed;
      work = work.replace(mAmt[0], ' ');
    }
  }

  // 5. Concepto limpio + Categoría inteligente
  let concepto = work
    .replace(/\b(gaste|pague|compre|hice un gasto|fue|fueron|en|para|de|por|con|la|el|los|las|tarjeta|pesos|mxn)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (concepto) {
    concepto = concepto.charAt(0).toUpperCase() + concepto.slice(1);
  }

  const smart = sugerirCategoriaDesdeConcepto(
    mencionaSnackPaws ? `${concepto} snackpaws` : concepto,
    categorias,
    mencionaSnackPaws
  );

  return {
    fecha,
    monto,
    tipoPago,
    plazo,
    tarjeta,
    concepto,
    categoria: smart.categoria,
    cajita: smart.cajita,
    ambito: mencionaSnackPaws ? 'Negocio - SnackPaws' : smart.ambito,
    matchedSmartCategory: smart.matched,
  };
}
