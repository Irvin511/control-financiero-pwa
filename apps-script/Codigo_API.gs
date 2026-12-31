/**
 * ============================================================================
 * Control Financiero — Irvin Cano | Backend Puente API (Retrocompatible v2.1)
 * Google Sheets + Google Drive + Gemini AI (Lectura de Estados de Cuenta PDF)
 * ============================================================================
 *
 * PRINCIPIO DE CERO RUPTURA:
 * 1. Única fuente de verdad: Google Sheet "Control_Financiero_Irvin_Cano".
 * 2. Retrocompatibilidad total: si se abre sin `?api=1`, sigue sirviendo
 *    `Formulario.html` exactamente igual que antes.
 * 3. Preservación de fórmulas: nunca sobrescribe celdas con fórmula (ej. Col G
 *    `=E2+F2+I2` ni Col I `=SUMIFS(...)` en Tarjetas) ni borra/sobrescribe PDFs.
 * 4. Cero escaneo de Gmail: NO usa GmailApp ni lee correos.
 *
 * CONFIGURACIÓN ANTES DE PUBLICAR:
 * 1. En Apps Script -> Configuración del proyecto (⚙️) -> Propiedades del script:
 *    - `API_TOKEN`: tu clave secreta compartida con la PWA.
 *    - `GEMINI_API_KEY`: tu API Key de Google AI Studio (https://aistudio.google.com/apikey)
 *      para habilitar el análisis automático de estados de cuenta PDF con Gemini.
 *    (Opcionalmente puedes pegarlas en las constantes DEFAULT_* de abajo.)
 * 2. Implementa como "Aplicación web":
 *    - Ejecutar como: Yo (tu cuenta)
 *    - Quién tiene acceso: Cualquier persona (la seguridad la valida API_TOKEN)
 * 3. Copia la URL `/exec` y tu `API_TOKEN` en la pantalla de Ajustes de la PWA.
 */

var SPREADSHEET_ID = '1tECVkHfVEqOleWbZ_e5O_Z84ZfvU57GzWd9z4WJsvz0';
var V2_CONCILIADO_SHEET_ID = '1-qNKis8co_yBVjAVA4JU1tYV7nx7MPJRdrwICInuBNg';
var STATEMENTS_FOLDER_ID = '13CZMpTvW1s7ND5uHxvgUTy2oDEM5zCiU';
var DEFAULT_API_TOKEN = '[INSERTAR_TOKEN_SECRETO]';
var DEFAULT_GEMINI_API_KEY = '';
var GEMINI_MODEL = 'gemini-3.5-flash-lite';
var GEMINI_FALLBACK_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-2.5-flash-lite'];
var MAX_PDF_BYTES = 15 * 1024 * 1024; // 15 MB límite seguro para base64 en Apps Script

// ----------------------------------------------------------------------------
// HELPERS INTERNOS Y SEGURIDAD
// ----------------------------------------------------------------------------

function getSS_() {
  return SpreadsheetApp.getActiveSpreadsheet() || SpreadsheetApp.openById(SPREADSHEET_ID);
}

function getApiToken_() {
  try {
    var propToken = PropertiesService.getScriptProperties().getProperty('API_TOKEN');
    if (propToken && String(propToken).trim()) {
      return String(propToken).trim();
    }
  } catch (e) {
    // Continuar con DEFAULT_API_TOKEN
  }
  return String(DEFAULT_API_TOKEN || '').trim();
}

function getGeminiApiKey_() {
  try {
    var propKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
    if (propKey && String(propKey).trim()) {
      return String(propKey).trim();
    }
  } catch (e) {
    // Continuar con DEFAULT_GEMINI_API_KEY
  }
  return String(DEFAULT_GEMINI_API_KEY || '').trim();
}

function getGeminiModelsToTry_() {
  var list = [];
  try {
    var propModel = PropertiesService.getScriptProperties().getProperty('GEMINI_MODEL');
    if (propModel && String(propModel).trim()) {
      list.push(String(propModel).trim());
    }
  } catch (e) {}
  for (var i = 0; i < GEMINI_FALLBACK_MODELS.length; i++) {
    if (list.indexOf(GEMINI_FALLBACK_MODELS[i]) === -1) {
      list.push(GEMINI_FALLBACK_MODELS[i]);
    }
  }
  return list;
}

function llamarGeminiConFallback_(apiKey, reqBody) {
  var models = getGeminiModelsToTry_();
  var lastCode = 0;
  var lastText = '';
  for (var i = 0; i < models.length; i++) {
    var model = models[i];
    var endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(apiKey);
    for (var attempt = 0; attempt < 2; attempt++) {
      var response = UrlFetchApp.fetch(endpoint, {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify(reqBody),
        muteHttpExceptions: true
      });
      lastCode = response.getResponseCode();
      lastText = response.getContentText();
      if (lastCode >= 200 && lastCode < 300) {
        return { ok: true, model: model, text: lastText };
      }
      // Si es 503 (alta demanda temporal), esperar 1.5s y reintentar una vez antes de cambiar de modelo
      if (lastCode === 503 && attempt === 0) {
        Utilities.sleep(1500);
        continue;
      }
      break;
    }
    // En 404 (modelo retirado), 503 (saturado) o 429 (límite), probar el siguiente modelo de respaldo
    if (lastCode !== 404 && lastCode !== 503 && lastCode !== 429) {
      return { ok: false, code: lastCode, text: lastText, model: model };
    }
  }
  return { ok: false, code: lastCode, text: lastText, model: models[models.length - 1] };
}

function isTokenValid_(providedToken) {
  var expected = getApiToken_();
  if (!expected || expected === '[INSERTAR_TOKEN_SECRETO]') {
    return false;
  }
  var given = String(providedToken || '').trim();
  if (!given || given.length !== expected.length) return false;
  var diff = 0;
  for (var i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ given.charCodeAt(i);
  }
  return diff === 0;
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function fmtPeriodo_(val, tz) {
  if (!val) return '';
  if (val instanceof Date) return Utilities.formatDate(val, tz, 'yyyy-MM');
  var s = String(val).trim();
  return /^\d{4}-\d{2}/.test(s) ? s.slice(0, 7) : s;
}

function fmtFecha_(val, tz) {
  if (!val) return '';
  if (val instanceof Date) return Utilities.formatDate(val, tz, 'yyyy-MM-dd');
  return String(val).trim().slice(0, 10);
}

function normalizarTexto_(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function sanitizarNombreArchivo_(str) {
  return String(str || 'Tarjeta')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[()]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function parseFechaNotasEs_(str) {
  var map = {
    ene: 0, feb: 1, mar: 2, abr: 3, may: 4, jun: 5,
    jul: 6, ago: 7, sep: 8, oct: 9, nov: 10, dic: 11
  };
  var m = String(str || '').match(/(\d{1,2})-([a-z]{3})-(\d{4})/i);
  if (!m) return null;
  var mes = map[m[2].toLowerCase()];
  if (mes === undefined) return null;
  return new Date(parseInt(m[3], 10), mes, parseInt(m[1], 10));
}

function parseFechaFlexible_(val) {
  if (!val) return null;
  if (val instanceof Date && !isNaN(val.getTime())) {
    return new Date(val.getFullYear(), val.getMonth(), val.getDate());
  }
  var s = String(val).trim();
  var mIso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (mIso) {
    return new Date(parseInt(mIso[1], 10), parseInt(mIso[2], 10) - 1, parseInt(mIso[3], 10));
  }
  return parseFechaNotasEs_(s);
}

function parseNotasTarjeta_(notas) {
  var txt = String(notas || '');
  var mc = txt.match(/Corte\s+(\d{4}-\d{2}-\d{2}|\d{1,2}-[a-z]{3}-\d{4})/i);
  var ml = txt.match(/L[ií]mite\s+pago\s+(\d{4}-\d{2}-\d{2}|\d{1,2}-[a-z]{3}-\d{4})/i);
  return {
    corteDt: mc ? parseFechaFlexible_(mc[1]) : null,
    limiteDt: ml ? parseFechaFlexible_(ml[1]) : null,
    esConciliado: /conciliado|validado/i.test(txt)
  };
}

function leerCortesValidadosV2_(tz) {
  var porDigitos = {};
  if (!V2_CONCILIADO_SHEET_ID) return porDigitos;
  try {
    var ssV2 = SpreadsheetApp.openById(V2_CONCILIADO_SHEET_ID);
    var hoja = ssV2.getSheetByName('Tarjetas');
    if (!hoja) return porDigitos;
    var rows = hoja.getDataRange().getValues();
    var hdrIdx = -1;
    for (var i = 0; i < rows.length; i++) {
      var rowTxt = rows[i].join('|').toLowerCase();
      if (rowTxt.indexOf('terminación') !== -1 || rowTxt.indexOf('terminacion') !== -1) {
        hdrIdx = i;
        break;
      }
    }
    if (hdrIdx === -1) return porDigitos;

    var hdr = rows[hdrIdx].map(function(h) { return String(h || '').trim().toLowerCase(); });
    function idxOf_(needle) {
      for (var c = 0; c < hdr.length; c++) {
        if (hdr[c].indexOf(needle) !== -1) return c;
      }
      return -1;
    }
    var iTerm = idxOf_('terminac');
    var iPer = idxOf_('periodo');
    var iCorte = idxOf_('fecha corte');
    var iLim = idxOf_('fecha l');
    var iPago = idxOf_('pago sin intereses');
    var iMin = idxOf_('pago m');
    var iMsi = idxOf_('msi pendientes');
    var iEst = idxOf_('estado');

    function numV2_(v) {
      if (typeof v === 'number') return Math.round(v * 100) / 100;
      var n = parseFloat(String(v || '').replace(/[$,\s]/g, ''));
      return isNaN(n) ? 0 : Math.round(n * 100) / 100;
    }

    for (var r = hdrIdx + 1; r < rows.length; r++) {
      var row = rows[r];
      var termRaw = iTerm !== -1 ? String(row[iTerm] || '').replace(/\D/g, '') : '';
      if (!termRaw) continue;
      var term4 = ('0000' + termRaw).slice(-4);
      var estTxt = iEst !== -1 ? String(row[iEst] || '').trim() : '';
      if (estTxt && !/conciliado|validado/i.test(estTxt)) continue;

      var corteDt = iCorte !== -1 ? parseFechaFlexible_(row[iCorte]) : null;
      var limDt = iLim !== -1 ? parseFechaFlexible_(row[iLim]) : null;
      if (!corteDt || !limDt) continue;

      porDigitos[term4] = {
        terminacion: term4,
        periodo: iPer !== -1 ? fmtPeriodo_(row[iPer], tz) : fmtPeriodo_(corteDt, tz),
        corteDt: corteDt,
        limiteDt: limDt,
        fechaCorteISO: fmtFecha_(corteDt, tz),
        fechaLimiteISO: fmtFecha_(limDt, tz),
        pagoSinIntereses: iPago !== -1 ? numV2_(row[iPago]) : 0,
        pagoMinimo: iMin !== -1 ? numV2_(row[iMin]) : 0,
        msiPendientes: iMsi !== -1 ? numV2_(row[iMsi]) : 0,
        estado: estTxt || 'Conciliado'
      };
    }
  } catch (e) {
    // Fallback silencioso: si V2 no está disponible, se usa únicamente la hoja maestra
  }
  return porDigitos;
}

// ----------------------------------------------------------------------------
// PUNTOS DE ENTRADA HTTP (RETROCOMPATIBLE + API PWA + GEMINI)
// ----------------------------------------------------------------------------

function doGet(e) {
  var params = (e && e.parameter) ? e.parameter : {};

  // MODO RETROCOMPATIBLE: sin ?api=1, sirve Formulario.html exactamente igual
  if (String(params.api || '') !== '1') {
    return HtmlService.createHtmlOutputFromFile('Formulario')
      .setTitle('Control Financiero - Irvin Cano')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }

  // MODO API JSON PARA PWA
  if (!isTokenValid_(params.token)) {
    return jsonResponse_({
      ok: false,
      code: 401,
      error: 'No autorizado: verifica que API_TOKEN en Ajustes coincida con Codigo_API.gs (y que no sea el placeholder).'
    });
  }

  var action = String(params.action || 'dashboard').trim().toLowerCase();
  try {
    if (action === 'ping' || action === 'health') {
      var ss = getSS_();
      var folder = DriveApp.getFolderById(STATEMENTS_FOLDER_ID);
      return jsonResponse_({
        ok: true,
        status: 'connected',
        version: '2.2-pwa-gemini',
        spreadsheetName: ss.getName(),
        statementsFolderName: folder.getName(),
        geminiConfigured: !!getGeminiApiKey_(),
        geminiModel: GEMINI_MODEL,
        serverTime: new Date().toISOString()
      });
    }

    if (action === 'dashboard') {
      var data = obtenerDatosWebApp();
      if (data && data.error) {
        return jsonResponse_({ ok: false, error: data.error });
      }
      data.ok = true;
      data.geminiConfigured = !!getGeminiApiKey_();
      data.serverTime = new Date().toISOString();
      return jsonResponse_(data);
    }

    if (action === 'list_statements') {
      var resSt = listarEstadosDeCuenta(params.periodo || '');
      resSt.geminiConfigured = !!getGeminiApiKey_();
      return jsonResponse_(resSt);
    }

    if (action === 'catalogos') {
      var cat = obtenerCatalogos();
      if (cat && cat.error) return jsonResponse_({ ok: false, error: cat.error });
      cat.ok = true;
      return jsonResponse_(cat);
    }

    return jsonResponse_({ ok: false, error: 'Acción GET no reconocida: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message || String(err) });
  }
}

function doPost(e) {
  try {
    var rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var payload = JSON.parse(rawBody);

    if (!isTokenValid_(payload.token)) {
      return jsonResponse_({
        ok: false,
        code: 401,
        error: 'No autorizado: API_TOKEN inválido.'
      });
    }

    var action = String(payload.action || '').trim().toLowerCase();
    var data = payload.data || {};

    if (action === 'ticket') {
      return jsonResponse_(registrarTicket(data));
    }
    if (action === 'update_ticket') {
      return jsonResponse_(editarTicket(data));
    }
    if (action === 'delete_ticket') {
      return jsonResponse_(eliminarTicket(data));
    }
    if (action === 'pago') {
      return jsonResponse_(registrarPagoTDC(data));
    }
    if (action === 'ingreso') {
      return jsonResponse_(registrarIngreso(data));
    }
    if (action === 'upload_statement') {
      return jsonResponse_(subirEstadoDeCuenta(data));
    }
    if (action === 'tag_statement') {
      return jsonResponse_(vincularPdfATarjeta(data));
    }
    if (action === 'identify_statement') {
      return jsonResponse_(identificarEstadoCuentaGemini(data));
    }
    if (action === 'analyze_statement') {
      return jsonResponse_(analizarEstadoDeCuentaConGemini(data));
    }
    if (action === 'analyze_receipt') {
      return jsonResponse_(analizarTicketImagenConGemini(data));
    }
    if (action === 'financial_coach') {
      return jsonResponse_(generarDiagnosticoGemini(data));
    }
    if (action === 'apply_statement_extract') {
      return jsonResponse_(aplicarExtraccionEstadoCuenta(data));
    }
    if (action === 'ensure_period_folder') {
      return jsonResponse_(asegurarCarpetaPeriodo(data));
    }
    if (action === 'create_reminder') {
      return jsonResponse_(enviarRecordatorioCorreo(data));
    }
    if (action === 'sync_google_tasks') {
      return jsonResponse_(sincronizarTareasGoogleTasks(data));
    }
    if (action === 'close_month') {
      return jsonResponse_(cerrarYAvanzarMes(data));
    }

    return jsonResponse_({ ok: false, error: 'Acción POST no reconocida: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err.message || String(err) });
  }
}

// ----------------------------------------------------------------------------
// MENÚ NATIVO DE GOOGLE SHEETS (RETROCOMPATIBLE)
// ----------------------------------------------------------------------------

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Control Financiero')
    .addItem('Abrir App Web / Formulario', 'abrirFormulario')
    .addSeparator()
    .addItem('Aplicar Quincena a Rollover', 'aplicarQuincenaRollover')
    .addItem('Marcar Corte como Liquidado', 'marcarCorteLiquidado')
    .addToUi();
}

function abrirFormulario() {
  var html = HtmlService.createHtmlOutputFromFile('Formulario')
    .setWidth(980)
    .setHeight(700)
    .setTitle('Control Financiero - Irvin Cano');
  SpreadsheetApp.getUi().showModalDialog(html, 'Control Financiero - Irvin Cano');
}

// ----------------------------------------------------------------------------
// LECTURA MAESTRA DEL DASHBOARD
// ----------------------------------------------------------------------------

function obtenerDatosWebApp() {
  try {
    var ss = getSS_();
    var tz = ss.getSpreadsheetTimeZone() || 'America/Mexico_City';
    var ahora = new Date();
    var hoySoloFecha = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());

    // 1. TARJETAS (incluyendo Col I: Cargos_En_Curso + prioridad a cortes conciliados V2)
    var cortesV2 = leerCortesValidadosV2_(tz);
    var hojaTarjetas = ss.getSheetByName('Tarjetas');
    var tarjetas = [];
    var pagoUltimoCorteTotal = 0;
    if (hojaTarjetas) {
      var dataT = hojaTarjetas.getDataRange().getValues();
      for (var i = 1; i < dataT.length; i++) {
        var nombre = String(dataT[i][0] || '').trim();
        if (nombre && nombre.toLowerCase().indexOf('total') === -1) {
          var pCorte = Number(dataT[i][4]) || 0;
          var msiVal = Number(dataT[i][5]) || 0;
          var totalVal = Number(dataT[i][6]) || 0;
          var enCurso = Number(dataT[i][8]) || 0;
          var notasVal = String(dataT[i][7] || '');
          var parsedN = parseNotasTarjeta_(notasVal);
          var validadoEC = Boolean(parsedN.esConciliado);

          // Priorizar estado de cuenta conciliado en V2 sobre arrastre de notas previo (sin resucitar tarjetas ya pagadas en $0)
          var mDig = nombre.match(/\((\d{4})\)/);
          var v2Rec = mDig ? cortesV2[mDig[1]] : null;
          if (v2Rec && pCorte > 0) {
            var notasEsAnterior = !parsedN.corteDt || parsedN.corteDt.getTime() <= v2Rec.corteDt.getTime();
            if (notasEsAnterior) {
              if (v2Rec.pagoSinIntereses > 0) {
                var diffCorte = v2Rec.pagoSinIntereses - pCorte;
                pCorte = v2Rec.pagoSinIntereses;
                totalVal = Math.round((totalVal + diffCorte) * 100) / 100;
              }
              if (v2Rec.msiPendientes > 0 && Math.abs(v2Rec.msiPendientes - msiVal) > 0.01) {
                var diffMsi = v2Rec.msiPendientes - msiVal;
                msiVal = v2Rec.msiPendientes;
                totalVal = Math.round((totalVal + diffMsi) * 100) / 100;
              }
              if (!parsedN.corteDt || parsedN.corteDt.getTime() < v2Rec.corteDt.getTime()) {
                notasVal = 'Corte ' + v2Rec.fechaCorteISO + ' | Límite pago ' + v2Rec.fechaLimiteISO +
                  ' | Estado: Conciliado/Validado (V2) | Pago s/i: $' + v2Rec.pagoSinIntereses.toFixed(2);
              }
              validadoEC = true;
            }
          }

          pagoUltimoCorteTotal += pCorte;
          tarjetas.push({
            nombre: nombre,
            corte: Number(dataT[i][2]) || 28,
            limite: Number(dataT[i][3]) || 0,
            pagoCorte: Math.round(pCorte * 100) / 100,
            msi: Math.round(msiVal * 100) / 100,
            total: Math.round(totalVal * 100) / 100,
            enCurso: Math.round(enCurso * 100) / 100,
            notas: notasVal,
            validadoEstadoCuenta: validadoEC
          });
        }
      }
    }

    // 2. CATÁLOGOS
    var hojaCatalogos = ss.getSheetByName('Catálogos');
    var categorias = [];
    var cajitaPresupuesto = {};
    if (hojaCatalogos) {
      var dataC = hojaCatalogos.getDataRange().getValues();
      for (var j = 1; j < dataC.length; j++) {
        var cat = String(dataC[j][0] || '').trim();
        if (cat && cat.toLowerCase() !== 'total') {
          var cajita = String(dataC[j][1] || 'Otros').trim();
          var presMes = Number(dataC[j][3]) || 0;
          var esNegocio = cat.toLowerCase().indexOf('snackpaws') !== -1 || cajita.toLowerCase().indexOf('snackpaws') !== -1;
          categorias.push({
            categoria: cat,
            cajita: cajita,
            presupuesto: presMes,
            tipoPago: String(dataC[j][5] || 'Contado').trim(),
            ambito: esNegocio ? 'Negocio - SnackPaws' : 'Personal'
          });
          cajitaPresupuesto[cajita] = (cajitaPresupuesto[cajita] || 0) + presMes;
        }
      }
    }

    // 3. TICKETS
    var hojaTickets = ss.getSheetByName('Tickets');
    var cajitaGasto = {};
    var snackCatGasto = {};
    var movimientosContado = [];
    var ticketMeta = {};
    var totalContado = 0;
    var gastosBancoDirecto = 0;
    var snackGastos = 0;
    var comprasMSIActivas = 0;
    if (hojaTickets) {
      var dataTk = hojaTickets.getDataRange().getValues();
      for (var k = 1; k < dataTk.length; k++) {
        var idT = String(dataTk[k][0] || '').trim();
        if (!idT) continue;
        var tarjetaTk = String(dataTk[k][2] || '').trim();
        var catTk = String(dataTk[k][4] || '').trim();
        var montoTk = Number(dataTk[k][5]) || 0;
        var tipoPagoTk = String(dataTk[k][6] || '').trim();
        var cajitaTk = String(dataTk[k][9] || 'Otros').trim();
        var ambitoTk = String(dataTk[k][12] || 'Personal').trim();
        if (tarjetaTk === 'Efectivo / Débito') gastosBancoDirecto += montoTk;
        ticketMeta[idT] = { monto: montoTk, plazo: Number(dataTk[k][7]) || 1 };
        if (tipoPagoTk === 'MSI') {
          comprasMSIActivas++;
        } else {
          totalContado += montoTk;
          movimientosContado.push({
            id: idT,
            fecha: fmtFecha_(dataTk[k][1], tz),
            tarjeta: tarjetaTk,
            concepto: String(dataTk[k][3] || '').trim(),
            categoria: catTk,
            monto: Math.round(montoTk * 100) / 100,
            tipoPago: tipoPagoTk,
            periodo: fmtPeriodo_(dataTk[k][8], tz),
            ambito: ambitoTk,
            notas: String(dataTk[k][10] || '').trim()
          });
        }
        if (ambitoTk === 'Negocio - SnackPaws') {
          snackGastos += montoTk;
          snackCatGasto[catTk] = (snackCatGasto[catTk] || 0) + montoTk;
        } else {
          cajitaGasto[cajitaTk] = (cajitaGasto[cajitaTk] || 0) + montoTk;
        }
      }
    }
    movimientosContado.reverse();

    // 4. MSI_CUOTAS
    var hojaMSI = ss.getSheetByName('MSI_Cuotas');
    var msiPorMes = {};
    var msiPorTicket = {};
    var cuotasMSIPendientesCount = 0;
    if (hojaMSI) {
      var dataM = hojaMSI.getDataRange().getValues();
      for (var m = 1; m < dataM.length; m++) {
        if (String(dataM[m][6] || '').trim() !== 'Pendiente') continue;
        cuotasMSIPendientesCount++;
        var idM = String(dataM[m][0] || '').trim();
        var montoM = Number(dataM[m][4]) || 0;
        var periodoM = fmtPeriodo_(dataM[m][5], tz);
        if (periodoM) msiPorMes[periodoM] = (msiPorMes[periodoM] || 0) + montoM;
        if (!msiPorTicket[idM]) {
          var metaTk = ticketMeta[idM] || {};
          msiPorTicket[idM] = {
            idTicket: idM,
            concepto: String(dataM[m][2] || '').trim(),
            tarjeta: String(dataM[m][1] || '').trim(),
            cuotas: 0,
            plazoTotal: metaTk.plazo || 0,
            pagoMensual: Math.round(montoM * 100) / 100,
            saldo: 0,
            montoOriginal: Math.round((metaTk.monto || 0) * 100) / 100,
            fin: periodoM
          };
        }
        msiPorTicket[idM].cuotas += 1;
        msiPorTicket[idM].saldo = Math.round((msiPorTicket[idM].saldo + montoM) * 100) / 100;
        if (periodoM > msiPorTicket[idM].fin) msiPorTicket[idM].fin = periodoM;
      }
    }

    var periodos = Object.keys(msiPorMes).sort().slice(0, 12);
    var msiMensual = [];
    for (var p = 0; p < periodos.length; p++) {
      msiMensual.push({
        mes: periodos[p].slice(2),
        periodo: periodos[p],
        monto: Math.round(msiPorMes[periodos[p]] * 100) / 100
      });
    }

    var bolaDeNieve = [];
    for (var key in msiPorTicket) {
      if (msiPorTicket.hasOwnProperty(key)) bolaDeNieve.push(msiPorTicket[key]);
    }
    bolaDeNieve.sort(function(a, b) { return (a.cuotas - b.cuotas) || (a.saldo - b.saldo); });

    // 5. FONDO_Y_ROLLOVER
    var hojaFondo = ss.getSheetByName('Fondo_y_Rollover');
    var futuroProteccion = 0, fondoEmergencia = 0, pprPagado = 0, finsusTotal = 0, saldoSiVale = 0;
    if (hojaFondo) {
      var dataF = hojaFondo.getDataRange().getValues();
      for (var f = 1; f < dataF.length; f++) {
        var idR = String(dataF[f][0] || '').trim();
        var acum = Number(dataF[f][8]) || 0;
        if (String(dataF[f][2] || '').trim() === 'Futuro y Protección') futuroProteccion += acum;
        if (idR === 'ROL-001') fondoEmergencia = acum;
        if (idR === 'ROL-002') pprPagado = acum;
        if (idR === 'ROL-004') finsusTotal = acum;
        if (idR === 'ROL-005') saldoSiVale = acum;
      }
    }

    // 6. OTROS_INGRESOS
    var hojaOI = ss.getSheetByName('Otros_Ingresos');
    var ventasSnackPaws = 0;
    var otrosIngresosTotal = 0;
    if (hojaOI) {
      var dataOI = hojaOI.getDataRange().getValues();
      for (var oi = 1; oi < dataOI.length; oi++) {
        var tipoOI = String(dataOI[oi][2] || '').trim();
        var montoOI = Number(dataOI[oi][4]) || 0;
        if (tipoOI === 'Venta SnackPaws') ventasSnackPaws += montoOI;
        if (tipoOI === 'Ingreso Variable / Extra') otrosIngresosTotal += montoOI;
      }
    }

    // 7. PAGOS_TDC
    var hojaPT = ss.getSheetByName('Pagos_TDC');
    var pagosTDCTotal = 0;
    if (hojaPT) {
      var dataPT = hojaPT.getDataRange().getValues();
      for (var pt = 1; pt < dataPT.length; pt++) {
        pagosTDCTotal += Number(dataPT[pt][4]) || 0;
      }
    }

    // 8. PRESUPUESTOS Y DISPONIBLE REAL EN BANCO
    var hojaPres = ss.getSheetByName('Presupuestos');
    var nominaMes = hojaPres ? (Number(hojaPres.getRange('C3').getValue()) || 0) : 0;
    var otrosIngresosMesPres = hojaPres ? (Number(hojaPres.getRange('C5').getValue()) || 0) : 0;
    var ingresoTotalPres = hojaPres ? (Number(hojaPres.getRange('C6').getValue()) || 0) : 0;

    var c6YaIncluyeOtros = (otrosIngresosMesPres > 0 && Math.abs(ingresoTotalPres - (nominaMes + otrosIngresosMesPres)) < 0.05);
    var ingresoNeto = ingresoTotalPres;
    var otrosIngresosParaBanco = c6YaIncluyeOtros ? 0 : otrosIngresosTotal;
    var disponibleBanco = ingresoNeto + ventasSnackPaws + otrosIngresosParaBanco - pagosTDCTotal - gastosBancoDirecto;

    // 9. RESUMEN_CORTES + RECORDATORIOS INTELIGENTES
    var hojaResumen = ss.getSheetByName('Resumen_Cortes');
    var resumenPendientePorTarjeta = {};
    if (hojaResumen) {
      var dataR = hojaResumen.getDataRange().getValues();
      for (var r = 1; r < dataR.length; r++) {
        var perR = fmtPeriodo_(dataR[r][0], tz);
        var tarR = String(dataR[r][1] || '').trim();
        var estR = String(dataR[r][5] || '').trim();
        if (!tarR) continue;
        if (estR === 'Pendiente' && !resumenPendientePorTarjeta[tarR]) {
          resumenPendientePorTarjeta[tarR] = {
            periodo: perR,
            totalResumen: Math.round((Number(dataR[r][4]) || 0) * 100) / 100,
            estado: estR
          };
        }
      }
    }

    var recordatorios = [];
    for (var ti = 0; ti < tarjetas.length; ti++) {
      var tCard = tarjetas[ti];
      if ((Number(tCard.pagoCorte) || 0) <= 0) continue;
      var parsed = parseNotasTarjeta_(tCard.notas);
      var limDt = parsed.limiteDt;
      var corteDt = parsed.corteDt;
      var validadoEC = Boolean(tCard.validadoEstadoCuenta || parsed.esConciliado);
      var cicloProyectado = false;

      // Calcular intervalo real corte -> límite de esta tarjeta (default 20 días)
      var gapDias = 20;
      if (corteDt && limDt) {
        var diffGap = Math.round((limDt.getTime() - corteDt.getTime()) / 86400000);
        if (diffGap >= 10 && diffGap <= 35) gapDias = diffGap;
      }

      // Solo proyectar si NO hay estado de cuenta validado y la fecha límite quedó antes del corte más reciente
      var corteReciente = hoySoloFecha.getDate() >= (tCard.corte || 28)
        ? new Date(hoySoloFecha.getFullYear(), hoySoloFecha.getMonth(), tCard.corte || 28)
        : new Date(hoySoloFecha.getFullYear(), hoySoloFecha.getMonth() - 1, tCard.corte || 28);
      var yaEsCicloVigente = corteDt && corteDt.getTime() >= corteReciente.getTime();
      if (!validadoEC && !yaEsCicloVigente && limDt && limDt.getTime() < corteReciente.getTime()) {
        corteDt = corteReciente;
        limDt = new Date(corteReciente.getTime() + gapDias * 86400000);
        cicloProyectado = true;
      }

      var diasRestantes = limDt ? Math.round((limDt.getTime() - hoySoloFecha.getTime()) / 86400000) : 999;
      var semaforo = 'holgado';
      if (diasRestantes <= 0) semaforo = 'vencido';
      else if (diasRestantes <= 5) semaforo = 'urgente';
      else if (diasRestantes <= 10) semaforo = 'proximo';

      var resInfo = resumenPendientePorTarjeta[tCard.nombre] || null;
      var periodoCorteRec = (validadoEC || cicloProyectado) && corteDt
        ? fmtPeriodo_(corteDt, tz)
        : (resInfo ? resInfo.periodo : (corteDt ? fmtPeriodo_(corteDt, tz) : Utilities.formatDate(ahora, tz, 'yyyy-MM')));

      recordatorios.push({
        tarjeta: tCard.nombre,
        montoCorte: tCard.pagoCorte,
        diaCorte: tCard.corte,
        fechaCorteISO: corteDt ? fmtFecha_(corteDt, tz) : '',
        fechaLimiteISO: limDt ? fmtFecha_(limDt, tz) : '',
        diasRestantes: diasRestantes,
        semaforo: semaforo,
        periodoCorte: periodoCorteRec,
        estadoCorte: validadoEC ? 'Conciliado' : (resInfo ? resInfo.estado : 'Pendiente'),
        notas: tCard.notas,
        cicloProyectado: cicloProyectado,
        validadoEstadoCuenta: validadoEC
      });
    }
    recordatorios.sort(function(a, b) { return a.diasRestantes - b.diasRestantes; });

    // 10. CAJITAS Y SNACKPAWS
    var cajitasOrden = [
      'Casa y Servicios', 'Comunicación', 'Despensa y Comida',
      'Gustos y Café', 'Transporte', 'Deudas y MSI', 'Futuro y Protección'
    ];
    var cajitas = [];
    for (var c = 0; c < cajitasOrden.length; c++) {
      var nc = cajitasOrden[c];
      cajitas.push({
        nombre: nc,
        presupuesto: Math.round((cajitaPresupuesto[nc] || 0) * 100) / 100,
        gasto: Math.round((cajitaGasto[nc] || 0) * 100) / 100
      });
    }

    var snackCats = [];
    var snackPresTotal = 0;
    for (var sc = 0; sc < categorias.length; sc++) {
      if (categorias[sc].ambito === 'Negocio - SnackPaws') {
        var ncat = categorias[sc].categoria;
        snackPresTotal += categorias[sc].presupuesto;
        snackCats.push({
          nombre: ncat,
          presupuesto: categorias[sc].presupuesto,
          gastado: Math.round((snackCatGasto[ncat] || 0) * 100) / 100
        });
      }
    }
    if (!snackPresTotal) snackPresTotal = 2000;

    var mesActualKey = Utilities.formatDate(ahora, tz, 'yyyy-MM');
    var cuotasMesActual = msiPorMes[mesActualKey] || msiPorMes['2026-12'] || (msiMensual[0] ? msiMensual[0].monto : 0);
    var cuotasJun27 = msiPorMes['2027-06'] || 0;

    var hojaCC = ss.getSheetByName('Calculos_Cortes');
    var periodoCortesActivo = mesActualKey;
    if (hojaCC) {
      var rawPerCC = hojaCC.getRange('B2').getValue();
      var parsedPerCC = fmtPeriodo_(rawPerCC, tz);
      if (/^\d{4}-\d{2}$/.test(parsedPerCC)) periodoCortesActivo = parsedPerCC;
    }

    var historialCierres = [];
    try {
      var rawHist = PropertiesService.getScriptProperties().getProperty('HIST_CIERRE_JSON');
      if (rawHist) {
        var parsedHist = JSON.parse(rawHist);
        if (Array.isArray(parsedHist)) historialCierres = parsedHist;
      }
    } catch (e) {}

    return JSON.parse(JSON.stringify({
      tarjetas: tarjetas,
      categorias: categorias,
      msiMensual: msiMensual,
      bolaDeNieve: bolaDeNieve,
      movimientosContado: movimientosContado,
      totalContado: Math.round(totalContado * 100) / 100,
      cajitas: cajitas,
      snackPaws: {
        ventas: Math.round(ventasSnackPaws * 100) / 100,
        gastos: Math.round(snackGastos * 100) / 100,
        presupuesto: snackPresTotal,
        categorias: snackCats
      },
      recordatorios: recordatorios,
      periodoCortesActivo: periodoCortesActivo,
      historialCierres: historialCierres,
      kpis: {
        cuotasDic: Math.round(cuotasMesActual * 100) / 100,
        periodoActual: mesActualKey,
        alivioJun27: Math.round(Math.max(0, cuotasMesActual - cuotasJun27) * 100) / 100,
        pagoUltimoCorte: Math.round(pagoUltimoCorteTotal * 100) / 100,
        ingresoNeto: Math.round(ingresoNeto * 100) / 100,
        nominaMes: Math.round(nominaMes * 100) / 100,
        otrosIngresosMes: Math.round(otrosIngresosMesPres * 100) / 100,
        ventasSnackPaws: Math.round(ventasSnackPaws * 100) / 100,
        pagosTDCTotal: Math.round(pagosTDCTotal * 100) / 100,
        gastosBancoDirecto: Math.round(gastosBancoDirecto * 100) / 100,
        disponibleBanco: Math.round(disponibleBanco * 100) / 100,
        futuroProteccion: Math.round(futuroProteccion * 100) / 100,
        fondoEmergencia: Math.round(fondoEmergencia * 100) / 100,
        pprPagado: Math.round(pprPagado * 100) / 100,
        finsusTotal: Math.round(finsusTotal * 100) / 100,
        saldoSiVale: Math.round(saldoSiVale * 100) / 100,
        otrosIngresos: Math.round(otrosIngresosTotal * 100) / 100,
        comprasMSIActivas: comprasMSIActivas,
        cuotasMSIPendientes: cuotasMSIPendientesCount
      }
    }));
  } catch (e) {
    return { error: e.message || String(e) };
  }
}

function obtenerCatalogos() {
  var d = obtenerDatosWebApp();
  if (d && d.error) return d;
  var tarjetas = d.tarjetas.slice();
  tarjetas.push({ nombre: 'Sí Vale (Vales)', corte: 30 });
  tarjetas.push({ nombre: 'Efectivo / Débito', corte: 28 });
  return { tarjetas: tarjetas, categorias: d.categorias };
}

// ----------------------------------------------------------------------------
// ESCRITURAS SEGURAS AL GOOGLE SHEET (CERO SOBRESCRITURA DE FÓRMULAS)
// ----------------------------------------------------------------------------

function calcularPeriodoCorte(fechaStr, diaCorte) {
  var p = fechaStr.split('-');
  var anio = parseInt(p[0], 10);
  var mes = parseInt(p[1], 10);
  var dia = parseInt(p[2], 10);
  if (dia > diaCorte) {
    mes += 1;
    if (mes > 12) { mes = 1; anio += 1; }
  }
  return anio + '-' + ('0' + mes).slice(-2);
}

function sumarMeses(periodoStr, mesesExtra) {
  var p = periodoStr.split('-');
  var anio = parseInt(p[0], 10);
  var mes = parseInt(p[1], 10) + mesesExtra;
  anio += Math.floor((mes - 1) / 12);
  mes = ((mes - 1) % 12) + 1;
  return anio + '-' + ('0' + mes).slice(-2);
}

function registrarTicket(datos) {
  var ss = getSS_();
  var hojaTickets = ss.getSheetByName('Tickets');
  var hojaMSI = ss.getSheetByName('MSI_Cuotas');
  var hojaTarjetas = ss.getSheetByName('Tarjetas');
  if (!hojaTickets) return { ok: false, error: 'No se encontró la hoja Tickets.' };

  var diaCorte = 28;
  if (hojaTarjetas) {
    var dataT = hojaTarjetas.getDataRange().getValues();
    for (var i = 1; i < dataT.length; i++) {
      if (String(dataT[i][0]).trim() === datos.tarjeta) {
        diaCorte = Number(dataT[i][2]) || 28;
        break;
      }
    }
  }
  var ambito = datos.ambito || 'Personal';
  var esDevolucion = Boolean(datos.esDevolucion) || (parseFloat(datos.monto) || 0) < 0;
  var prefijo = datos.prefijo || (esDevolucion ? 'DEV-' : (ambito === 'Negocio - SnackPaws' ? 'TCK-SP-' : (datos.tipoPago === 'MSI' ? 'TCK-MSI-' : 'TCK-')));
  var idTicket = prefijo + Math.floor(100000 + Math.random() * 900000);
  var rawMonto = Math.round((parseFloat(datos.monto) || 0) * 100) / 100;
  var monto = esDevolucion ? -Math.abs(rawMonto) : rawMonto;
  if (!esDevolucion && monto <= 0) return { ok: false, error: 'El monto debe ser mayor a 0.' };
  if (esDevolucion && monto >= 0) return { ok: false, error: 'El monto de la devolución debe ser mayor a 0.' };
  var tipoFinal = esDevolucion ? 'Contado' : (datos.tipoPago || 'Contado');
  var plazo = (!esDevolucion && tipoFinal === 'MSI') ? (parseInt(datos.plazo, 10) || 1) : 1;
  var fecha = String(datos.fecha || Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone() || 'America/Mexico_City', 'yyyy-MM-dd')).slice(0, 10);
  var periodoCorte = datos.periodoCorte || calcularPeriodoCorte(fecha, diaCorte);
  var notasFinal = String(datos.notas || '').trim();
  if (esDevolucion && notasFinal.toLowerCase().indexOf('devoluci') === -1 && notasFinal.toLowerCase().indexOf('reembolso') === -1) {
    notasFinal = ('[Devolución / Reembolso TDC] ' + notasFinal).trim();
  }

  hojaTickets.appendRow([
    idTicket, fecha, datos.tarjeta, datos.concepto, datos.categoria,
    monto, tipoFinal, plazo, periodoCorte, datos.cajita || 'Otros',
    notasFinal, '', ambito
  ]);

  if (!esDevolucion && tipoFinal === 'MSI' && plazo > 1 && hojaMSI) {
    var cuota = Math.round((monto / plazo) * 100) / 100;
    for (var m = 0; m < plazo; m++) {
      hojaMSI.appendRow([
        idTicket, datos.tarjeta, datos.concepto, (m + 1) + ' de ' + plazo,
        cuota, sumarMeses(periodoCorte, m), 'Pendiente', datos.cajita || 'Deudas y MSI', notasFinal
      ]);
    }
  }
  return { ok: true, idTicket: idTicket, periodoCorte: periodoCorte, ambito: ambito, esDevolucion: esDevolucion };
}

function editarTicket(datos) {
  var ss = getSS_();
  var hojaTickets = ss.getSheetByName('Tickets');
  var hojaTarjetas = ss.getSheetByName('Tarjetas');
  if (!hojaTickets) return { ok: false, error: 'No se encontró la hoja Tickets.' };

  var idBuscar = String((datos && datos.id) || '').trim();
  if (!idBuscar) return { ok: false, error: 'Falta ID del ticket a editar.' };

  var monto = Math.round((parseFloat(datos.monto) || 0) * 100) / 100;
  var esDevId = idBuscar.indexOf('DEV-') === 0;
  if (!esDevId && monto <= 0) return { ok: false, error: 'El monto debe ser mayor a 0.' };
  if (esDevId && monto === 0) return { ok: false, error: 'El monto no puede ser 0.' };
  if (esDevId && monto > 0) monto = -monto;

  var dataTk = hojaTickets.getDataRange().getValues();
  for (var i = 1; i < dataTk.length; i++) {
    if (String(dataTk[i][0] || '').trim() === idBuscar) {
      var rowNum = i + 1;
      var fecha = String(datos.fecha || '').slice(0, 10);
      var tarjeta = String(datos.tarjeta || '').trim();
      var concepto = String(datos.concepto || '').trim();
      var categoria = String(datos.categoria || 'Otros').trim();
      var cajita = String(datos.cajita || 'Otros').trim();
      var notas = String(datos.notas || '').trim();
      var ambito = String(datos.ambito || 'Personal').trim();

      var diaCorte = 28;
      if (hojaTarjetas) {
        var dataT = hojaTarjetas.getDataRange().getValues();
        for (var t = 1; t < dataT.length; t++) {
          if (String(dataT[t][0]).trim() === tarjeta) {
            diaCorte = Number(dataT[t][2]) || 28;
            break;
          }
        }
      }
      var periodoCorte = fecha ? calcularPeriodoCorte(fecha, diaCorte) : String(dataTk[i][8] || '');

      if (fecha) hojaTickets.getRange(rowNum, 2).setValue(fecha);
      if (tarjeta) hojaTickets.getRange(rowNum, 3).setValue(tarjeta);
      if (concepto) hojaTickets.getRange(rowNum, 4).setValue(concepto);
      hojaTickets.getRange(rowNum, 5).setValue(categoria);
      hojaTickets.getRange(rowNum, 6).setValue(monto);
      if (periodoCorte) hojaTickets.getRange(rowNum, 9).setValue(periodoCorte);
      hojaTickets.getRange(rowNum, 10).setValue(cajita);
      hojaTickets.getRange(rowNum, 11).setValue(notas);
      hojaTickets.getRange(rowNum, 13).setValue(ambito);

      return { ok: true, id: idBuscar, periodoCorte: periodoCorte, message: 'Ticket ' + idBuscar + ' actualizado en Google Sheets.' };
    }
  }
  return { ok: false, error: 'No se encontró el ticket ' + idBuscar + ' en la hoja Tickets.' };
}

function eliminarTicket(datos) {
  var ss = getSS_();
  var hojaTickets = ss.getSheetByName('Tickets');
  if (!hojaTickets) return { ok: false, error: 'No se encontró la hoja Tickets.' };

  var idBuscar = String((datos && datos.id) || '').trim();
  if (!idBuscar) return { ok: false, error: 'Falta ID del ticket a eliminar.' };

  var dataTk = hojaTickets.getDataRange().getValues();
  for (var i = 1; i < dataTk.length; i++) {
    if (String(dataTk[i][0] || '').trim() === idBuscar) {
      var tipoPago = String(dataTk[i][6] || '').trim();
      if (tipoPago === 'MSI') {
        return { ok: false, error: 'Por seguridad, los tickets a MSI con cuotas activas deben editarse directamente en Sheets.' };
      }
      hojaTickets.deleteRow(i + 1);
      return { ok: true, id: idBuscar, message: 'Ticket ' + idBuscar + ' eliminado de Tickets.' };
    }
  }
  return { ok: false, error: 'No se encontró el ticket ' + idBuscar + '.' };
}

function registrarIngreso(datos) {
  var ss = getSS_();
  var tz = ss.getSpreadsheetTimeZone() || 'America/Mexico_City';
  var tipo = datos.tipo || 'Nómina Quincenal';
  var fecha = String(datos.fecha || Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd')).slice(0, 10);
  var monto = Math.round((parseFloat(datos.monto) || 0) * 100) / 100;
  if (monto <= 0) return { ok: false, error: 'El monto debe ser mayor a 0.' };
  var concepto = datos.concepto || tipo;
  var notas = datos.notas || '';

  if (tipo === 'Nómina Quincenal') {
    var hojaNom = ss.getSheetByName('Ingresos_Nomina');
    if (hojaNom) hojaNom.appendRow([fecha, concepto, 13600, monto, notas || 'Registro desde PWA']);
    return { ok: true, id: 'NOM', tipo: tipo, monto: monto };
  }
  var hojaOI = ss.getSheetByName('Otros_Ingresos');
  var idIng = 'ING-' + Math.floor(100000 + Math.random() * 900000);
  if (hojaOI) {
    hojaOI.appendRow([
      idIng, fecha, tipo, concepto, monto,
      tipo === 'Recarga Sí Vale' ? 'Sí Vale (Vales)' : 'Cuenta Bancaria',
      notas
    ]);
  }
  return { ok: true, id: idIng, tipo: tipo, monto: monto };
}

function registrarPagoTDC(datos) {
  var ss = getSS_();
  var tz = ss.getSpreadsheetTimeZone() || 'America/Mexico_City';
  var fecha = String(datos.fecha || Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd')).slice(0, 10);
  var tarjeta = String(datos.tarjeta || '').trim();
  var periodo = String(datos.periodo || '').trim();
  var monto = Math.round((parseFloat(datos.monto) || 0) * 100) / 100;
  if (!tarjeta || monto <= 0) return { ok: false, error: 'Tarjeta y monto válidos son obligatorios.' };

  var origen = String(datos.origen || 'Ingresos en Banco').trim();
  var notas = String(datos.notas || '').trim();
  var idPago = 'PAG-' + Math.floor(100000 + Math.random() * 900000);

  var hojaPagos = ss.getSheetByName('Pagos_TDC');
  if (hojaPagos) hojaPagos.appendRow([idPago, fecha, tarjeta, periodo, monto, origen, notas]);

  // Actualizar Tarjetas SIN sobrescribir fórmulas existentes (ej. Col G `=E2+F2+I2`)
  var hojaTarjetas = ss.getSheetByName('Tarjetas');
  if (hojaTarjetas) {
    var dataT = hojaTarjetas.getDataRange().getValues();
    for (var i = 1; i < dataT.length; i++) {
      if (String(dataT[i][0]).trim() === tarjeta) {
        var pagoAct = Number(dataT[i][4]) || 0;
        var deudaAct = Number(dataT[i][6]) || 0;
        var cellE = hojaTarjetas.getRange(i + 1, 5);
        var cellG = hojaTarjetas.getRange(i + 1, 7);
        if (!cellE.getFormula()) {
          cellE.setValue(Math.max(0, Math.round((pagoAct - monto) * 100) / 100));
        }
        if (!cellG.getFormula()) {
          cellG.setValue(Math.max(0, Math.round((deudaAct - monto) * 100) / 100));
        }
        break;
      }
    }
  }

  var hojaMSI = ss.getSheetByName('MSI_Cuotas');
  if (hojaMSI && periodo) {
    var dM = hojaMSI.getDataRange().getValues();
    for (var m = 1; m < dM.length; m++) {
      if (String(dM[m][1]).trim() === tarjeta && fmtPeriodo_(dM[m][5], tz) === periodo) {
        hojaMSI.getRange(m + 1, 7).setValue('Pagado');
      }
    }
  }

  var hojaResumen = ss.getSheetByName('Resumen_Cortes');
  if (hojaResumen && periodo) {
    var dR = hojaResumen.getDataRange().getValues();
    for (var r = 1; r < dR.length; r++) {
      if (fmtPeriodo_(dR[r][0], tz) === periodo && String(dR[r][1]).trim() === tarjeta) {
        hojaResumen.getRange(r + 1, 6).setValue('Liquidado');
      }
    }
  }

  return { ok: true, idPago: idPago, tarjeta: tarjeta, monto: monto, periodo: periodo };
}

// ----------------------------------------------------------------------------
// GESTIÓN DE ESTADOS DE CUENTA EN GOOGLE DRIVE (CERO BORRADO / CERO SOBRESCRITURA)
// ----------------------------------------------------------------------------

function obtenerTarjetasActivas_() {
  var ss = getSS_();
  var hojaTarjetas = ss.getSheetByName('Tarjetas');
  var list = [];
  if (hojaTarjetas) {
    var dataT = hojaTarjetas.getDataRange().getValues();
    for (var i = 1; i < dataT.length; i++) {
      var nom = String(dataT[i][0] || '').trim();
      if (nom && nom.toLowerCase().indexOf('total') === -1) {
        list.push(nom);
      }
    }
  }
  return list;
}

function obtenerKeywordsTarjeta_(nombreTarjeta) {
  var norm = normalizarTexto_(nombreTarjeta);
  var digitsMatch = nombreTarjeta.match(/\((\d{4})\)/);
  var digits = digitsMatch ? digitsMatch[1] : '';
  var keys = [];
  if (digits) keys.push(digits);

  if (norm.indexOf('costco') !== -1) keys.push('costco');
  else if (norm.indexOf('banamex oro') !== -1) keys.push('banamex oro', 'oro 8773', 'citibanamex oro');
  else if (norm.indexOf('volaris') !== -1 || norm.indexOf('invex') !== -1) keys.push('invex', 'volaris');
  else if (norm.indexOf('bbva') !== -1) keys.push('bbva', 'bancomer');
  else if (norm.indexOf('mercado pago') !== -1) keys.push('mercado pago', 'mercadopago');
  else if (norm.indexOf('vexi') !== -1) keys.push('vexi');
  else if (norm.indexOf('rappi') !== -1) keys.push('rappi', 'rappicard');
  else if (norm.indexOf('nu oro') !== -1) keys.push('nu oro', 'nu_oro', 'nubank', ' nu ');
  else if (norm.indexOf('plata') !== -1) keys.push('plata');
  else if (norm.indexOf('hsbc zero') !== -1) keys.push('hsbc zero', 'hsbc_zero', 'zero');
  else if (norm.indexOf('hsbc viva') !== -1) keys.push('hsbc viva', 'hsbc_viva', 'viva');
  else if (norm.indexOf('f credit') !== -1 || norm.indexOf('f_credit') !== -1) keys.push('f credit', 'f_credit', 'fcredit');
  else if (norm.indexOf('openbank') !== -1) keys.push('openbank', 'open bank');

  keys.push(sanitizarNombreArchivo_(nombreTarjeta).toLowerCase());
  return keys;
}

function archivoCorrespondeATarjeta_(fileName, nombreTarjeta) {
  var rawLower = ' ' + String(fileName || '').toLowerCase() + ' ';
  var normFile = ' ' + normalizarTexto_(fileName) + ' ';
  var keys = obtenerKeywordsTarjeta_(nombreTarjeta);
  for (var i = 0; i < keys.length; i++) {
    var kw = keys[i];
    if (!kw) continue;
    if (rawLower.indexOf(kw) !== -1 || normFile.indexOf(kw) !== -1) {
      return true;
    }
  }
  return false;
}

function listarEstadosDeCuenta(periodoSolicitado) {
  var rootFolder = DriveApp.getFolderById(STATEMENTS_FOLDER_ID);
  var subFoldersIt = rootFolder.getFolders();
  var carpetas = [];

  while (subFoldersIt.hasNext()) {
    var folder = subFoldersIt.next();
    var fname = folder.getName();
    var filesIt = folder.getFiles();
    var archivos = [];

    while (filesIt.hasNext()) {
      var file = filesIt.next();
      if (file.isTrashed()) continue;
      var mime = file.getMimeType();
      var name = file.getName();
      if (mime === 'application/pdf' || /\.pdf$/i.test(name)) {
        var desc = '';
        try { desc = String(file.getDescription() || '').trim(); } catch (e) {}
        archivos.push({
          id: file.getId(),
          name: name,
          description: desc,
          url: file.getUrl(),
          size: file.getSize(),
          mimeType: mime,
          updated: file.getLastUpdated().toISOString()
        });
      }
    }
    archivos.sort(function(a, b) { return b.updated.localeCompare(a.updated); });

    carpetas.push({
      id: folder.getId(),
      periodo: fname,
      url: folder.getUrl(),
      totalArchivos: archivos.length,
      archivos: archivos
    });
  }

  carpetas.sort(function(a, b) { return b.periodo.localeCompare(a.periodo); });

  var periodoActivo = String(periodoSolicitado || '').trim();
  if (!periodoActivo && carpetas.length > 0) {
    periodoActivo = carpetas[0].periodo;
  }
  if (!periodoActivo) {
    periodoActivo = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'America/Mexico_City', 'yyyy-MM');
  }

  var carpetaActiva = null;
  for (var c = 0; c < carpetas.length; c++) {
    if (carpetas[c].periodo === periodoActivo) {
      carpetaActiva = carpetas[c];
      break;
    }
  }
  var archivosPeriodo = carpetaActiva ? carpetaActiva.archivos : [];
  var tarjetasActivas = obtenerTarjetasActivas_();
  var cobertura = [];
  var cubiertas = 0;

  for (var t = 0; t < tarjetasActivas.length; t++) {
    var tName = tarjetasActivas[t];
    var matchedFile = null;
    for (var a = 0; a < archivosPeriodo.length; a++) {
      var candidateText = archivosPeriodo[a].name + ' ' + (archivosPeriodo[a].description || '');
      if (archivoCorrespondeATarjeta_(candidateText, tName)) {
        matchedFile = archivosPeriodo[a];
        break;
      }
    }
    if (matchedFile) cubiertas++;
    cobertura.push({
      tarjeta: tName,
      cubierto: !!matchedFile,
      archivo: matchedFile
    });
  }

  return {
    ok: true,
    rootFolderId: STATEMENTS_FOLDER_ID,
    rootFolderUrl: rootFolder.getUrl(),
    periodoActivo: periodoActivo,
    carpetas: carpetas,
    cobertura: cobertura,
    resumenCobertura: {
      totalTarjetas: tarjetasActivas.length,
      cubiertas: cubiertas,
      faltantes: Math.max(0, tarjetasActivas.length - cubiertas)
    }
  };
}

function vincularPdfATarjeta(datos) {
  var fileId = String((datos && datos.fileId) || '').trim();
  var tarjeta = String((datos && datos.tarjeta) || '').trim();
  var renombrar = Boolean(datos && datos.renombrar);
  var periodo = String((datos && datos.periodo) || '').trim();
  if (!fileId || !tarjeta) {
    return { ok: false, error: 'Falta fileId o tarjeta para vincular el PDF.' };
  }
  var file = DriveApp.getFileById(fileId);
  var oldName = file.getName();
  file.setDescription('Tarjeta: ' + tarjeta);

  var finalName = oldName;
  var renamed = false;
  if (renombrar) {
    var per = /^\d{4}-\d{2}$/.test(periodo)
      ? periodo
      : Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'America/Mexico_City', 'yyyy-MM');
    var baseName = sanitizarNombreArchivo_(tarjeta) + '_' + per;
    var candidate = baseName + '.pdf';

    if (oldName !== candidate) {
      var parents = file.getParents();
      var parentFolder = parents.hasNext() ? parents.next() : null;
      if (parentFolder) {
        var suffix = 2;
        while (parentFolder.getFilesByName(candidate).hasNext()) {
          candidate = baseName + '_' + suffix + '.pdf';
          suffix++;
        }
      }
      file.setName(candidate);
      finalName = candidate;
      renamed = true;
    }
  }

  return {
    ok: true,
    fileId: fileId,
    oldName: oldName,
    fileName: finalName,
    tarjeta: tarjeta,
    renamed: renamed,
    message: renamed
      ? 'Renombrado a ' + finalName + ' y vinculado a ' + tarjeta + '.'
      : 'PDF vinculado a ' + tarjeta + ' (sin modificar ni borrar el archivo).'
  };
}

function obtenerOCrearSubcarpeta_(periodo) {
  var rootFolder = DriveApp.getFolderById(STATEMENTS_FOLDER_ID);
  var it = rootFolder.getFoldersByName(periodo);
  if (it.hasNext()) {
    return it.next();
  }
  return rootFolder.createFolder(periodo);
}

function asegurarCarpetaPeriodo(datos) {
  var periodo = String((datos && datos.periodo) || '').trim();
  if (!/^\d{4}-\d{2}$/.test(periodo)) {
    return { ok: false, error: 'Formato de periodo inválido. Usa YYYY-MM (ej. 2026-12).' };
  }
  var folder = obtenerOCrearSubcarpeta_(periodo);
  return { ok: true, id: folder.getId(), periodo: periodo, url: folder.getUrl() };
}

function subirEstadoDeCuenta(datos) {
  var periodo = String(datos.periodo || '').trim();
  var tarjeta = String(datos.tarjeta || 'AUTO').trim();
  var mimeType = String(datos.mimeType || 'application/pdf').trim();
  var base64Data = String(datos.base64Data || '').trim();
  var origFileName = String(datos.fileName || 'EstadoCuenta.pdf').trim();

  if (!/^\d{4}-\d{2}$/.test(periodo)) {
    return { ok: false, error: 'Periodo inválido. Debe tener formato YYYY-MM.' };
  }
  if (!tarjeta) {
    tarjeta = 'AUTO';
  }
  if (mimeType !== 'application/pdf' && !/\.pdf$/i.test(origFileName)) {
    return { ok: false, error: 'Solo se permiten archivos PDF.' };
  }
  if (!base64Data) {
    return { ok: false, error: 'No se recibió contenido del archivo PDF.' };
  }

  var commaIdx = base64Data.indexOf(',');
  if (commaIdx !== -1) {
    base64Data = base64Data.slice(commaIdx + 1);
  }

  var bytes = Utilities.base64Decode(base64Data);
  if (bytes.length > MAX_PDF_BYTES) {
    return { ok: false, error: 'El archivo PDF supera el límite seguro de 15 MB.' };
  }

  var folder = obtenerOCrearSubcarpeta_(periodo);
  var isAuto = tarjeta.toUpperCase() === 'AUTO';
  var cleanOrig = origFileName.replace(/\.pdf$/i, '');
  var baseName = isAuto
    ? sanitizarNombreArchivo_(cleanOrig || ('Estado_Cuenta_' + periodo))
    : (sanitizarNombreArchivo_(tarjeta) + '_' + periodo);
  var finalName = baseName + '.pdf';

  // NUNCA borrar ni sobrescribir: agregar sufijo incremental si ya existe
  var suffix = 2;
  while (folder.getFilesByName(finalName).hasNext()) {
    finalName = baseName + '_' + suffix + '.pdf';
    suffix++;
  }

  var blob = Utilities.newBlob(bytes, 'application/pdf', finalName);
  var created = folder.createFile(blob);

  if (!isAuto) {
    try {
      created.setDescription('Tarjeta: ' + tarjeta);
    } catch (e) {}
    return {
      ok: true,
      fileId: created.getId(),
      fileName: created.getName(),
      viewUrl: created.getUrl(),
      size: created.getSize(),
      periodo: periodo,
      tarjeta: tarjeta,
      autoDetected: false
    };
  }

  // Modo AUTO: usar Gemini para identificar la tarjeta, etiquetarla y renombrar limpio en Drive
  var idRes = identificarEstadoCuentaGemini({
    fileId: created.getId(),
    periodo: periodo,
    renombrar: true
  });

  if (idRes && idRes.ok && idRes.matched && idRes.tarjeta) {
    return {
      ok: true,
      fileId: created.getId(),
      fileName: idRes.fileName || created.getName(),
      viewUrl: created.getUrl(),
      size: created.getSize(),
      periodo: periodo,
      tarjeta: idRes.tarjeta,
      autoDetected: true,
      message: 'Subido y detectado automáticamente como ' + idRes.tarjeta + ' (' + (idRes.fileName || created.getName()) + ').'
    };
  }

  return {
    ok: true,
    fileId: created.getId(),
    fileName: created.getName(),
    viewUrl: created.getUrl(),
    size: created.getSize(),
    periodo: periodo,
    tarjeta: '',
    autoDetected: false,
    message: 'Subido a Drive como ' + created.getName() + '. No se pudo detectar la tarjeta automáticamente; puedes asignarla o reintentar con Gemini.'
  };
}

function identificarEstadoCuentaGemini(datos) {
  var apiKey = getGeminiApiKey_();
  if (!apiKey) {
    return {
      ok: false,
      error: 'GEMINI_API_KEY no está configurada en Propiedades del script de Apps Script.'
    };
  }

  var fileId = String((datos && datos.fileId) || '').trim();
  var periodo = String((datos && datos.periodo) || '').trim();
  var renombrar = (datos && datos.renombrar === false) ? false : true;
  if (!fileId) return { ok: false, error: 'Falta fileId del PDF.' };

  var file = DriveApp.getFileById(fileId);
  var oldName = file.getName();
  var bytes = file.getBlob().getBytes();
  if (bytes.length > MAX_PDF_BYTES) {
    return { ok: false, error: 'El PDF excede 15 MB para identificación automática con Gemini.' };
  }

  var base64Pdf = Utilities.base64Encode(bytes);
  var tarjetasActivas = obtenerTarjetasActivas_();

  var prompt = [
    'Identifica a cuál de estas tarjetas de crédito mexicanas pertenece este estado de cuenta PDF.',
    'Lista EXACTA de tarjetas válidas:',
    tarjetasActivas.join(' | '),
    '',
    'Instrucciones:',
    '1. Busca el banco/emisor (BBVA, Banamex, Costco, Volaris INVEX, Mercado Pago, Vexi Amex, RappiCard, Nu, Plata Card, HSBC Zero, HSBC Viva, F_Credit/Falabella, Openbank) y los últimos 4 dígitos del número de tarjeta o cuenta.',
    '2. Devuelve EXACTAMENTE el nombre de la lista que corresponde, o "Desconocida" si no corresponde a ninguna.',
    '3. Extrae también periodoCorte (YYYY-MM basado en fecha de corte), fechaCorte (dd-mmm-yyyy), fechaLimitePago (dd-mmm-yyyy) y pagoParaNoGenerarIntereses (número MXN).',
    '4. Responde ÚNICAMENTE JSON válido sin markdown:',
    '{"tarjeta":"","periodoCorte":"","fechaCorte":"","fechaLimitePago":"","pagoParaNoGenerarIntereses":0,"bancoDetectado":""}'
  ].join('\n');

  var reqBody = {
    contents: [
      {
        parts: [
          {
            inline_data: {
              mime_type: 'application/pdf',
              data: base64Pdf
            }
          },
          { text: prompt }
        ]
      }
    ],
    generationConfig: {
      temperature: 0.0,
      responseMimeType: 'application/json'
    }
  };

  var callRes = llamarGeminiConFallback_(apiKey, reqBody);
  if (!callRes.ok) {
    return {
      ok: false,
      error: 'Gemini API devolvió HTTP ' + callRes.code + ' (' + callRes.model + '): ' + String(callRes.text || '').slice(0, 260)
    };
  }

  var parsedApi = JSON.parse(callRes.text);
  var modeloUsado = callRes.model || GEMINI_MODEL;
  var txt = '';
  if (parsedApi.candidates && parsedApi.candidates[0] && parsedApi.candidates[0].content && parsedApi.candidates[0].content.parts) {
    txt = String(parsedApi.candidates[0].content.parts[0].text || '').trim();
  }
  if (!txt) {
    return { ok: false, error: 'Gemini no devolvió respuesta para ' + oldName };
  }

  txt = txt.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  var res = JSON.parse(txt);
  var rawCard = String(res.tarjeta || '').trim();

  // Resolver coincidencia exacta o por dígitos / texto
  var tarjetaMatch = '';
  if (tarjetasActivas.indexOf(rawCard) !== -1) {
    tarjetaMatch = rawCard;
  } else if (rawCard && rawCard.toLowerCase() !== 'desconocida') {
    var probe = rawCard + ' ' + String(res.bancoDetectado || '');
    for (var i = 0; i < tarjetasActivas.length; i++) {
      if (archivoCorrespondeATarjeta_(probe, tarjetasActivas[i])) {
        tarjetaMatch = tarjetasActivas[i];
        break;
      }
    }
  }

  var periodoFinal = /^\d{4}-\d{2}$/.test(periodo)
    ? periodo
    : (/^\d{4}-\d{2}$/.test(String(res.periodoCorte || '')) ? String(res.periodoCorte) : '');

  var finalName = oldName;
  var renamed = false;
  if (tarjetaMatch) {
    var tagRes = vincularPdfATarjeta({
      fileId: fileId,
      tarjeta: tarjetaMatch,
      renombrar: renombrar,
      periodo: periodoFinal
    });
    if (tagRes && tagRes.ok) {
      finalName = tagRes.fileName || oldName;
      renamed = Boolean(tagRes.renamed);
    }
  }

  return {
    ok: true,
    matched: Boolean(tarjetaMatch),
    fileId: fileId,
    oldName: oldName,
    fileName: finalName,
    renamed: renamed,
    tarjeta: tarjetaMatch,
    periodoCorte: String(res.periodoCorte || periodoFinal || '').trim(),
    fechaCorte: String(res.fechaCorte || '').trim(),
    fechaLimitePago: String(res.fechaLimitePago || '').trim(),
    pagoParaNoGenerarIntereses: Math.round((Number(res.pagoParaNoGenerarIntereses) || 0) * 100) / 100,
    bancoDetectado: String(res.bancoDetectado || '').trim(),
    modelo: modeloUsado,
    message: tarjetaMatch
      ? 'Identificado como ' + tarjetaMatch + (renamed ? ' y ordenado como ' + finalName : '') + '.'
      : 'No se pudo identificar a cuál de tus ' + tarjetasActivas.length + ' tarjetas activas corresponde ' + oldName + '.'
  };
}

// ----------------------------------------------------------------------------
// INTEGRACIÓN GEMINI AI: ANÁLISIS DE ESTADOS DE CUENTA PDF + IMPORTACIÓN SEGURA
// ----------------------------------------------------------------------------

function obtenerMapaCatalogos_() {
  var ss = getSS_();
  var hoja = ss.getSheetByName('Catálogos');
  var lista = [];
  var mapa = {};
  if (hoja) {
    var data = hoja.getDataRange().getValues();
    for (var i = 1; i < data.length; i++) {
      var cat = String(data[i][0] || '').trim();
      if (!cat || cat.toLowerCase() === 'total') continue;
      var cajita = String(data[i][1] || 'Otros').trim();
      var esNegocio = cat.toLowerCase().indexOf('snackpaws') !== -1 || cajita.toLowerCase().indexOf('snackpaws') !== -1;
      lista.push(cat);
      mapa[cat] = { cajita: cajita, ambito: esNegocio ? 'Negocio - SnackPaws' : 'Personal' };
    }
  }
  return { lista: lista, mapa: mapa };
}

function obtenerFirmasTicketsExistentes_(tarjetaFiltro) {
  var ss = getSS_();
  var tz = ss.getSpreadsheetTimeZone() || 'America/Mexico_City';
  var hoja = ss.getSheetByName('Tickets');
  var firmas = {};
  if (!hoja) return firmas;
  var data = hoja.getDataRange().getValues();
  for (var i = 1; i < data.length; i++) {
    var tarj = String(data[i][2] || '').trim();
    if (tarjetaFiltro && tarj !== tarjetaFiltro) continue;
    var fecha = fmtFecha_(data[i][1], tz);
    var monto = (Math.round((Number(data[i][5]) || 0) * 100) / 100).toFixed(2);
    firmas[tarj + '|' + fecha + '|' + monto] = true;
  }
  return firmas;
}

function analizarEstadoDeCuentaConGemini(datos) {
  var apiKey = getGeminiApiKey_();
  if (!apiKey) {
    return {
      ok: false,
      error: 'GEMINI_API_KEY no está configurada en Apps Script. Agrégala en Configuración del proyecto -> Propiedades del script con clave GEMINI_API_KEY.'
    };
  }

  var fileId = String(datos.fileId || '').trim();
  var tarjetaSugerida = String(datos.tarjeta || '').trim();
  var periodoSugerido = String(datos.periodo || '').trim();

  if (!fileId) {
    return { ok: false, error: 'Falta fileId del archivo PDF en Google Drive.' };
  }

  var file = DriveApp.getFileById(fileId);
  var blob = file.getBlob();
  var bytes = blob.getBytes();
  if (bytes.length > MAX_PDF_BYTES) {
    return { ok: false, error: 'El PDF excede 15 MB para análisis directo con Gemini.' };
  }

  var base64Pdf = Utilities.base64Encode(bytes);
  var tarjetasActivas = obtenerTarjetasActivas_();
  var catInfo = obtenerMapaCatalogos_();

  var prompt = [
    'Eres un auditor financiero experto en estados de cuenta de tarjetas de crédito en México (MXN).',
    'Analiza el PDF adjunto y extrae ÚNICAMENTE datos verificables presentes en el documento.',
    'Tarjetas válidas del usuario: ' + tarjetasActivas.join(', ') + '.',
    'Categorías válidas del usuario: ' + catInfo.lista.join(', ') + ' (si no coincide claramente, usa "Otros").',
    'Tarjeta sugerida por el usuario: "' + tarjetaSugerida + '". Periodo sugerido: "' + periodoSugerido + '".',
    '',
    'Devuelve EXCLUSIVAMENTE un objeto JSON válido (sin markdown ni texto extra) con esta estructura exacta:',
    '{',
    '  "tarjetaDetectada": "nombre exacto de la lista de tarjetas válidas",',
    '  "periodoCorte": "YYYY-MM",',
    '  "fechaCorte": "DD-mmm-YYYY en español minúsculas ej. 26-nov-2026 o vacío",',
    '  "fechaLimitePago": "DD-mmm-YYYY en español minúsculas ej. 16-dic-2026 o vacío",',
    '  "pagoParaNoGenerarIntereses": 0.00,',
    '  "pagoMinimo": 0.00,',
    '  "saldoTotal": 0.00,',
    '  "saldoMsiDetectado": 0.00,',
    '  "resumenBreve": "1-2 frases cortas resumiendo el corte y hallazgos clave",',
    '  "comprasContado": [',
    '    { "fecha": "YYYY-MM-DD", "concepto": "comercio limpio", "monto": 0.00, "categoria": "categoría válida" }',
    '  ],',
    '  "comprasMsi": [',
    '    { "concepto": "comercio", "cuotaActual": 1, "plazoTotal": 12, "pagoMensual": 0.00, "saldoPendiente": 0.00, "montoOriginal": 0.00 }',
    '  ]',
    '}',
    'Reglas importantes:',
    '- En comprasContado incluye únicamente cargos/compras de contado del periodo (NO incluyas pagos/abonos recibidos ni cuotas de MSI ya diferidas).',
    '- Todos los montos deben ser números positivos en MXN (sin símbolo $ ni comas).',
    '- Si un dato no aparece en el PDF, deja 0 o cadena vacía "".'
  ].join('\n');

  var reqBody = {
    contents: [
      {
        parts: [
          {
            inline_data: {
              mime_type: 'application/pdf',
              data: base64Pdf
            }
          },
          { text: prompt }
        ]
      }
    ],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json'
    }
  };

  var callRes = llamarGeminiConFallback_(apiKey, reqBody);
  if (!callRes.ok) {
    return {
      ok: false,
      error: 'Gemini API devolvió HTTP ' + callRes.code + ' (' + callRes.model + '): ' + String(callRes.text || '').slice(0, 300)
    };
  }

  var parsedApi = JSON.parse(callRes.text);
  var modeloUsado = callRes.model || GEMINI_MODEL;
  var candidateText = '';
  if (parsedApi.candidates && parsedApi.candidates[0] && parsedApi.candidates[0].content && parsedApi.candidates[0].content.parts) {
    candidateText = String(parsedApi.candidates[0].content.parts[0].text || '').trim();
  }
  if (!candidateText) {
    return { ok: false, error: 'Gemini no devolvió contenido analizado para este PDF.' };
  }

  // Limpiar posibles bloques markdown ```json
  candidateText = candidateText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  var extracted = JSON.parse(candidateText);

  var tarjetaFinal = tarjetaSugerida || extracted.tarjetaDetectada || '';
  if (tarjetasActivas.indexOf(tarjetaFinal) === -1 && extracted.tarjetaDetectada && tarjetasActivas.indexOf(extracted.tarjetaDetectada) !== -1) {
    tarjetaFinal = extracted.tarjetaDetectada;
  }

  // Etiquetar automáticamente en Drive (solo metadato description, sin renombrar ni borrar)
  if (tarjetaFinal && tarjetasActivas.indexOf(tarjetaFinal) !== -1) {
    try {
      file.setDescription('Tarjeta: ' + tarjetaFinal);
    } catch (e) {}
  }

  var firmasExistentes = obtenerFirmasTicketsExistentes_(tarjetaFinal);
  var comprasContado = [];
  var rawContado = Array.isArray(extracted.comprasContado) ? extracted.comprasContado : [];
  var coincidentesCount = 0;
  var faltantesCount = 0;
  var vistosEnPdf = {};
  var duplicadosCount = 0;

  for (var i = 0; i < rawContado.length; i++) {
    var item = rawContado[i] || {};
    var mVal = Math.round((Number(item.monto) || 0) * 100) / 100;
    if (mVal <= 0) continue;
    var fechaItem = String(item.fecha || '').slice(0, 10);
    var catItem = catInfo.mapa[item.categoria] ? item.categoria : 'Otros';
    var metaCat = catInfo.mapa[catItem] || { cajita: 'Otros', ambito: 'Personal' };
    var firmaKey = tarjetaFinal + '|' + fechaItem + '|' + mVal.toFixed(2);
    var existeEnSheet = !!firmasExistentes[firmaKey];
    var repetidoEnPdf = !!vistosEnPdf[firmaKey];
    vistosEnPdf[firmaKey] = true;

    var estadoConciliacion = 'faltante';
    if (repetidoEnPdf) {
      estadoConciliacion = 'posible_duplicado';
      duplicadosCount++;
    } else if (existeEnSheet) {
      estadoConciliacion = 'coincide';
      coincidentesCount++;
    } else {
      faltantesCount++;
    }

    comprasContado.push({
      fecha: fechaItem,
      concepto: String(item.concepto || 'Cargo estado de cuenta').trim(),
      monto: mVal,
      categoria: catItem,
      cajita: metaCat.cajita,
      ambito: metaCat.ambito,
      posibleDuplicado: existeEnSheet || repetidoEnPdf,
      estadoConciliacion: estadoConciliacion
    });
  }

  return {
    ok: true,
    fileId: fileId,
    fileName: file.getName(),
    viewUrl: file.getUrl(),
    modelo: modeloUsado,
    tarjeta: tarjetaFinal,
    periodoCorte: String(extracted.periodoCorte || periodoSugerido || '').slice(0, 7),
    fechaCorte: String(extracted.fechaCorte || '').trim(),
    fechaLimitePago: String(extracted.fechaLimitePago || '').trim(),
    pagoParaNoGenerarIntereses: Math.round((Number(extracted.pagoParaNoGenerarIntereses) || 0) * 100) / 100,
    pagoMinimo: Math.round((Number(extracted.pagoMinimo) || 0) * 100) / 100,
    saldoTotal: Math.round((Number(extracted.saldoTotal) || 0) * 100) / 100,
    saldoMsiDetectado: Math.round((Number(extracted.saldoMsiDetectado) || 0) * 100) / 100,
    resumenBreve: String(extracted.resumenBreve || '').trim(),
    conciliacion: {
      totalPdf: comprasContado.length,
      coincidentes: coincidentesCount,
      faltantes: faltantesCount,
      duplicados: duplicadosCount
    },
    comprasContado: comprasContado,
    comprasMsi: Array.isArray(extracted.comprasMsi) ? extracted.comprasMsi : []
  };
}

function analizarTicketImagenConGemini(datos) {
  var apiKey = getGeminiApiKey_();
  if (!apiKey) {
    return {
      ok: false,
      error: 'GEMINI_API_KEY no está configurada en Propiedades del script de Apps Script.'
    };
  }

  var mimeType = String(datos.mimeType || 'image/jpeg').trim();
  var base64Data = String(datos.base64Data || '').trim();
  if (!base64Data) return { ok: false, error: 'No se recibió la imagen del ticket.' };
  var commaIdx = base64Data.indexOf(',');
  if (commaIdx !== -1) base64Data = base64Data.slice(commaIdx + 1);

  var tarjetasActivas = obtenerTarjetasActivas_();
  tarjetasActivas.push('Sí Vale (Vales)', 'Efectivo / Débito');
  var catInfo = obtenerMapaCatalogos_();

  var prompt = [
    'Eres un asistente financiero en México. Analiza la foto de ticket o captura de notificación bancaria adjunta.',
    'Tarjetas/métodos válidos: ' + tarjetasActivas.join(', ') + '.',
    'Categorías válidas: ' + catInfo.lista.join(', ') + ' (si no coincide, usa "Otros").',
    'Devuelve EXCLUSIVAMENTE un objeto JSON válido con esta estructura:',
    '{',
    '  "fecha": "YYYY-MM-DD (o vacío si no se ve)",',
    '  "concepto": "nombre corto y limpio del comercio",',
    '  "monto": 0.00,',
    '  "tarjeta": "tarjeta detectada de la lista o vacío",',
    '  "tipoPago": "Contado | MSI | Transferencia | Efectivo",',
    '  "plazo": 1,',
    '  "categoria": "categoría válida",',
    '  "notas": "detalle breve opcional"',
    '}'
  ].join('\n');

  var callRes = llamarGeminiConFallback_(apiKey, {
    contents: [
      {
        parts: [
          { inline_data: { mime_type: mimeType, data: base64Data } },
          { text: prompt }
        ]
      }
    ],
    generationConfig: { temperature: 0.1, responseMimeType: 'application/json' }
  });

  if (!callRes.ok) {
    return { ok: false, error: 'Gemini devolvió HTTP ' + callRes.code + ' (' + callRes.model + '): ' + String(callRes.text || '').slice(0, 260) };
  }

  var parsedApi = JSON.parse(callRes.text);
  var outText = parsedApi.candidates && parsedApi.candidates[0] && parsedApi.candidates[0].content && parsedApi.candidates[0].content.parts
    ? String(parsedApi.candidates[0].content.parts[0].text || '').trim()
    : '';
  outText = outText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  var res = JSON.parse(outText);
  var catFinal = catInfo.mapa[res.categoria] ? res.categoria : 'Otros';
  var metaCat = catInfo.mapa[catFinal] || { cajita: 'Otros', ambito: 'Personal' };

  return {
    ok: true,
    fecha: String(res.fecha || '').slice(0, 10),
    concepto: String(res.concepto || '').trim(),
    monto: Math.round((Number(res.monto) || 0) * 100) / 100,
    tarjeta: tarjetasActivas.indexOf(res.tarjeta) !== -1 ? res.tarjeta : '',
    tipoPago: res.tipoPago || 'Contado',
    plazo: Number(res.plazo) || 1,
    categoria: catFinal,
    cajita: metaCat.cajita,
    ambito: metaCat.ambito,
    notas: String(res.notas || '').trim()
  };
}

function aplicarExtraccionEstadoCuenta(datos) {
  var ss = getSS_();
  var tarjeta = String(datos.tarjeta || '').trim();
  var periodoCorte = String(datos.periodoCorte || '').trim();
  var fileName = String(datos.fileName || 'EstadoCuenta.pdf').trim();
  if (!tarjeta) return { ok: false, error: 'Falta el nombre de la tarjeta.' };

  // Candado anti-duplicados: indexar movimientos existentes de esta tarjeta en Tickets
  var tz = Session.getScriptTimeZone() || 'America/Mexico_City';
  var existCounts = {};
  var hojaTickets = ss.getSheetByName('Tickets');
  if (hojaTickets && hojaTickets.getLastRow() >= 2) {
    var rowsTk = hojaTickets.getDataRange().getValues();
    for (var ex = 1; ex < rowsTk.length; ex++) {
      var tarEx = String(rowsTk[ex][2] || '').trim();
      if (tarEx !== tarjeta) continue;
      var fRaw = rowsTk[ex][1];
      var fIso = (fRaw instanceof Date)
        ? Utilities.formatDate(fRaw, tz, 'yyyy-MM-dd')
        : String(fRaw || '').trim().slice(0, 10);
      var mEx = Math.round((parseFloat(String(rowsTk[ex][5] || '0').replace(/[$,\s]/g, '')) || 0) * 100) / 100;
      if (fIso && mEx > 0) {
        var keyEx = fIso + '|' + mEx.toFixed(2);
        existCounts[keyEx] = (existCounts[keyEx] || 0) + 1;
      }
    }
  }

  var ticketsImportados = 0;
  var duplicadosOmitidos = 0;
  var batchSeen = {};
  var ticketsLista = Array.isArray(datos.ticketsAImportar) ? datos.ticketsAImportar : [];
  for (var i = 0; i < ticketsLista.length; i++) {
    var tk = ticketsLista[i];
    if (!tk || !(Number(tk.monto) > 0)) continue;

    var fechaTk = String(tk.fecha || '').trim().slice(0, 10);
    var montoTk = Math.round((Number(tk.monto) || 0) * 100) / 100;
    var keyTk = fechaTk + '|' + montoTk.toFixed(2);
    batchSeen[keyTk] = (batchSeen[keyTk] || 0) + 1;

    // Si ya existe la misma fecha + tarjeta + monto en Tickets, omitir automáticamente
    if (fechaTk && batchSeen[keyTk] <= (existCounts[keyTk] || 0)) {
      duplicadosOmitidos++;
      continue;
    }

    var resTk = registrarTicket({
      prefijo: 'TCK-PDF-',
      ambito: tk.ambito || 'Personal',
      fecha: fechaTk || tk.fecha,
      tarjeta: tarjeta,
      concepto: tk.concepto,
      categoria: tk.categoria || 'Otros',
      cajita: tk.cajita || 'Otros',
      monto: montoTk,
      tipoPago: 'Contado',
      plazo: 1,
      periodoCorte: periodoCorte || undefined,
      notas: 'Importado con Gemini desde ' + fileName
    });
    if (resTk && resTk.ok) {
      ticketsImportados++;
    }
  }

  var tarjetaActualizada = false;
  if (datos.actualizarTarjeta) {
    var hojaTarjetas = ss.getSheetByName('Tarjetas');
    if (hojaTarjetas) {
      var dataT = hojaTarjetas.getDataRange().getValues();
      for (var r = 1; r < dataT.length; r++) {
        if (String(dataT[r][0]).trim() === tarjeta) {
          // Col E (5): Pago_Último_Corte (solo si no tiene fórmula)
          var cellE = hojaTarjetas.getRange(r + 1, 5);
          if (!cellE.getFormula() && datos.pagoParaNoGenerarIntereses !== undefined && datos.pagoParaNoGenerarIntereses !== null) {
            cellE.setValue(Math.round((Number(datos.pagoParaNoGenerarIntereses) || 0) * 100) / 100);
          }
          // Col F (6): Saldo_MSI_Pendiente (opcional y solo si no tiene fórmula)
          if (datos.actualizarMsiTarjeta && datos.saldoMsiDetectado !== undefined && datos.saldoMsiDetectado !== null) {
            var cellF = hojaTarjetas.getRange(r + 1, 6);
            if (!cellF.getFormula()) {
              cellF.setValue(Math.round((Number(datos.saldoMsiDetectado) || 0) * 100) / 100);
            }
          }
          // Col H (8): Notas (Corte ... | Límite pago ...)
          if (datos.fechaCorte && datos.fechaLimitePago) {
            var cellH = hojaTarjetas.getRange(r + 1, 8);
            if (!cellH.getFormula()) {
              cellH.setValue('Corte ' + datos.fechaCorte + ' | Límite pago ' + datos.fechaLimitePago);
            }
          }
          // Col G (=E+F+I) y Col I (=SUMIFS) NUNCA se tocan: se recalculan solas
          tarjetaActualizada = true;
          break;
        }
      }
    }
  }

  var msg = 'Importados ' + ticketsImportados + ' movimiento(s) en Tickets';
  if (duplicadosOmitidos > 0) {
    msg += ' (' + duplicadosOmitidos + ' duplicado(s) omitidos automáticamente por el candado anti-duplicados)';
  }
  msg += tarjetaActualizada ? ' y actualizado corte en Tarjetas (fórmulas intactas).' : '.';

  return {
    ok: true,
    tarjeta: tarjeta,
    ticketsImportados: ticketsImportados,
    duplicadosOmitidos: duplicadosOmitidos,
    tarjetaActualizada: tarjetaActualizada,
    message: msg
  };
}

function generarDiagnosticoGemini(datos) {
  var apiKey = getGeminiApiKey_();
  if (!apiKey) {
    return {
      ok: false,
      error: 'GEMINI_API_KEY no está configurada en Propiedades del script de Apps Script.'
    };
  }

  var snap = obtenerDatosWebApp();
  if (snap && snap.error) return { ok: false, error: snap.error };

  var totalDeuda = 0, totalMSI = 0, totalLimite = 0;
  var tarjetasAltoUso = [];
  for (var i = 0; i < snap.tarjetas.length; i++) {
    var t = snap.tarjetas[i];
    totalDeuda += Number(t.total) || 0;
    totalMSI += Number(t.msi) || 0;
    totalLimite += Number(t.limite) || 0;
    var uso = t.limite > 0 ? (t.total / t.limite) * 100 : 0;
    if (uso >= 30) {
      tarjetasAltoUso.push(t.nombre + ' (' + uso.toFixed(1) + '%, deuda $' + Math.round(t.total) + ')');
    }
  }

  var catMap = {};
  var hormigaTot = 0, hormigaCount = 0;
  for (var j = 0; j < snap.movimientosContado.length; j++) {
    var m = snap.movimientosContado[j];
    var cat = m.categoria || 'Otros';
    catMap[cat] = (catMap[cat] || 0) + (Number(m.monto) || 0);
    if ((Number(m.monto) || 0) <= 250) {
      hormigaTot += Number(m.monto) || 0;
      hormigaCount++;
    }
  }
  var topCats = Object.keys(catMap)
    .map(function(k) { return k + ': $' + Math.round(catMap[k]); })
    .slice(0, 5);

  var proximosPagos = (snap.recordatorios || []).slice(0, 5).map(function(r) {
    return r.tarjeta + ' ($' + r.montoCorte + ', en ' + r.diasRestantes + ' días)';
  });

  var msiCortos = (snap.bolaDeNieve || []).slice(0, 5).map(function(b) {
    return b.concepto + ' en ' + b.tarjeta + ' (' + b.cuotas + ' cuotas, $' + b.pagoMensual + '/mes, saldo $' + b.saldo + ')';
  });

  var resumenNumerico = {
    nominaMensualPromedio: 19094.26,
    metaEquilibrioMsi: 'marzo 2027',
    deudaTotal: Math.round(totalDeuda),
    saldoMSI: Math.round(totalMSI),
    cuotasMSIMesActual: Math.round(snap.kpis.cuotasDic || 0),
    utilizacionGlobalPct: totalLimite > 0 ? Math.round((totalDeuda / totalLimite) * 1000) / 10 : 0,
    disponibleBanco: Math.round(snap.kpis.disponibleBanco || 0),
    futuroProteccionPprFinsus: Math.round(snap.kpis.futuroProteccion || 0),
    saldoSiVale: Math.round(snap.kpis.saldoSiVale || 0),
    tarjetasSobre30PctBuro: tarjetasAltoUso,
    proximosPagosAlCorte: proximosPagos,
    topCategoriasContado: topCats,
    gastoHormigaTotal: Math.round(hormigaTot),
    gastoHormigaCompras: hormigaCount,
    msiMasCortosBolaDeNieve: msiCortos,
    snackPaws: {
      ventas: snap.snackPaws.ventas,
      gastos: snap.snackPaws.gastos,
      topeMensual: snap.snackPaws.presupuesto
    },
    enfoqueSolicitado: (datos && datos.enfoque) ? String(datos.enfoque) : 'General'
  };

  var prompt = [
    'Eres un asesor financiero personal senior en México (directo, empático, basado en datos reales en MXN).',
    'Analiza este resumen financiero real de Irvin Cano y devuelve EXCLUSIVAMENTE un JSON válido (sin markdown) con acciones muy concretas para esta semana:',
    JSON.stringify(resumenNumerico),
    '',
    'Estructura JSON exacta:',
    '{',
    '  "puntajeSalud": 75,',
    '  "estadoGeneral": "frase corta de 3-5 palabras ej. Liquidez sólida, cuida MSI",',
    '  "resumenEjecutivo": "2 frases claras con números concretos en MXN sobre su situación hoy",',
    '  "accionesSemana": [',
    '    { "prioridad": "alta", "titulo": "acción concreta", "detalle": "explicación práctica con monto y tarjeta", "impactoEstimado": "beneficio concreto en MXN o Buró" },',
    '    { "prioridad": "media", "titulo": "...", "detalle": "...", "impactoEstimado": "..." },',
    '    { "prioridad": "oportunidad", "titulo": "...", "detalle": "...", "impactoEstimado": "..." }',
    '  ],',
    '  "alertaBuro": "1 frase sobre las tarjetas >30% de utilización",',
    '  "consejoMsi": "1 frase sobre cómo proteger o adelantar el punto de equilibrio de marzo 2027"',
    '}'
  ].join('\n');

  var callRes = llamarGeminiConFallback_(apiKey, {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.25, responseMimeType: 'application/json' }
  });

  if (!callRes.ok) {
    return {
      ok: false,
      error: 'Gemini devolvió HTTP ' + callRes.code + ' (' + callRes.model + '): ' + String(callRes.text || '').slice(0, 260)
    };
  }

  var parsedApi = JSON.parse(callRes.text);
  var outText = parsedApi.candidates && parsedApi.candidates[0] && parsedApi.candidates[0].content && parsedApi.candidates[0].content.parts
    ? String(parsedApi.candidates[0].content.parts[0].text || '').trim()
    : '';
  outText = outText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  var coach = JSON.parse(outText);

  return {
    ok: true,
    modelo: callRes.model || GEMINI_MODEL,
    generatedAt: new Date().toISOString(),
    puntajeSalud: Math.max(0, Math.min(100, Math.round(Number(coach.puntajeSalud) || 70))),
    estadoGeneral: String(coach.estadoGeneral || 'Diagnóstico generado').trim(),
    resumenEjecutivo: String(coach.resumenEjecutivo || '').trim(),
    accionesSemana: Array.isArray(coach.accionesSemana) ? coach.accionesSemana.slice(0, 4) : [],
    alertaBuro: String(coach.alertaBuro || '').trim(),
    consejoMsi: String(coach.consejoMsi || '').trim()
  };
}

// ----------------------------------------------------------------------------
// RECORDATORIO POR CORREO SIN DUPLICADOS (SOLO ENVÍO, CERO LECTURA DE GMAIL)
// ----------------------------------------------------------------------------

function enviarRecordatorioCorreo(datos) {
  var tarjeta = String(datos.tarjeta || '').trim();
  var monto = Number(datos.monto) || 0;
  var fechaLimite = String(datos.fechaLimite || '').trim();
  var periodo = String(datos.periodo || '').trim();
  var forzar = !!datos.forzar;

  if (!tarjeta) return { ok: false, error: 'Falta el nombre de la tarjeta.' };

  var props = PropertiesService.getScriptProperties();
  var dedupKey = 'REM_SENT_' + sanitizarNombreArchivo_(tarjeta) + '_' + (fechaLimite || periodo || 'NA');
  if (!forzar && props.getProperty(dedupKey)) {
    return {
      ok: true,
      duplicated: true,
      message: 'Ya se había enviado un recordatorio para ' + tarjeta + ' (' + fechaLimite + ').'
    };
  }

  var email = Session.getEffectiveUser().getEmail();
  if (!email) {
    return { ok: false, error: 'No se pudo determinar el correo del propietario en Apps Script.' };
  }

  var montoFmt = '$' + monto.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  var subject = '[Control Financiero] Recordatorio de pago: ' + tarjeta + ' (' + montoFmt + ')';
  var body = [
    'Hola Irvin,',
    '',
    'Este es tu recordatorio de pago generado desde tu PWA Control Financiero:',
    '',
    '• Tarjeta: ' + tarjeta,
    '• Monto al corte: ' + montoFmt + ' MXN',
    '• Fecha límite de pago: ' + (fechaLimite || 'Revisar estado de cuenta'),
    '• Periodo de corte: ' + (periodo || 'Actual'),
    '',
    'Recuerda registrar el pago en la app una vez realizado para actualizar tu disponible en banco.',
    '',
    '— Control Financiero PWA'
  ].join('\n');

  MailApp.sendEmail(email, subject, body);
  props.setProperty(dedupKey, new Date().toISOString());

  return {
    ok: true,
    duplicated: false,
    sentTo: email,
    message: 'Recordatorio enviado a ' + email + '.'
  };
}

function sincronizarTareasGoogleTasks(datos) {
  if (typeof Tasks === 'undefined' || !Tasks || !Tasks.Tasks) {
    return {
      ok: false,
      error: 'Falta activar Tasks API en Apps Script: abre tu proyecto de Apps Script → menú izquierdo "Servicios (+)" → busca "Tasks API" → clic en Agregar → guarda y publica Versión: Nueva versión.'
    };
  }

  var tarjetaFiltro = String((datos && datos.tarjeta) || '').trim();
  var diasAntes = Number(datos && datos.diasAntes);
  if (isNaN(diasAntes) || diasAntes < 0 || diasAntes > 15) diasAntes = 5;

  var snap = obtenerDatosWebApp();
  if (snap && snap.error) return { ok: false, error: snap.error };

  var recordatorios = Array.isArray(snap.recordatorios) ? snap.recordatorios : [];
  var tarjetasMap = {};
  (snap.tarjetas || []).forEach(function(t) {
    tarjetasMap[t.nombre] = t;
  });

  var pendientes = recordatorios.filter(function(r) {
    if (!r || !(Number(r.montoCorte) > 0) || !r.fechaLimiteISO) return false;
    if (tarjetaFiltro && r.tarjeta !== tarjetaFiltro) return false;
    return true;
  });

  if (pendientes.length === 0) {
    return {
      ok: true,
      creadas: 0,
      actualizadas: 0,
      totalPendientes: 0,
      tareas: [],
      message: tarjetaFiltro
        ? 'La tarjeta ' + tarjetaFiltro + ' no tiene saldo pendiente al corte.'
        : 'No hay tarjetas con pago al corte pendiente por agendar en Google Tasks.'
    };
  }

  // Leer tareas abiertas existentes en @default para evitar duplicados
  var existingByRef = {};
  try {
    var listRes = Tasks.Tasks.list('@default', {
      showCompleted: false,
      showHidden: false,
      maxResults: 100
    });
    var items = (listRes && listRes.items) ? listRes.items : [];
    for (var k = 0; k < items.length; k++) {
      var noteTxt = String(items[k].notes || '');
      var mRef = noteTxt.match(/\[Ref:\s*(CF-TASK-[^\]]+)\]/);
      if (mRef && mRef[1]) {
        existingByRef[mRef[1]] = items[k];
      }
    }
  } catch (e) {
    return {
      ok: false,
      error: 'No se pudo leer Google Tasks. Verifica permisos ejecutando sincronizarTareasGoogleTasks una vez desde el editor de Apps Script. Detalle: ' + (e.message || e)
    };
  }

  var tz = Session.getScriptTimeZone() || 'America/Mexico_City';
  var hoyISO = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  var hoyParts = hoyISO.split('-').map(Number);
  var hoyDate = new Date(hoyParts[0], hoyParts[1] - 1, hoyParts[2]);

  function fmtMoneda_(n) {
    var v = Math.round((Number(n) || 0) * 100) / 100;
    return '$' + v.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  var creadas = 0;
  var actualizadas = 0;
  var resumenTareas = [];

  for (var i = 0; i < pendientes.length; i++) {
    var rec = pendientes[i];
    var card = tarjetasMap[rec.tarjeta] || {};
    var limParts = String(rec.fechaLimiteISO).split('-').map(Number);
    if (limParts.length !== 3) continue;

    var limDate = new Date(limParts[0], limParts[1] - 1, limParts[2]);
    var dueDate = new Date(limDate.getTime());
    dueDate.setDate(dueDate.getDate() - diasAntes);
    if (dueDate.getTime() < hoyDate.getTime()) {
      dueDate = new Date(hoyDate.getTime());
    }
    var dueISO = Utilities.formatDate(dueDate, tz, 'yyyy-MM-dd');
    var dueRFC3339 = dueISO + 'T00:00:00.000Z';

    var refTag = 'CF-TASK-' + sanitizarNombreArchivo_(rec.tarjeta) + '-' + rec.fechaLimiteISO;
    var title = 'Pagar ' + rec.tarjeta + ' — ' + fmtMoneda_(rec.montoCorte);
    var notes = [
      'Tarjeta: ' + rec.tarjeta,
      'Pago para no generar intereses: ' + fmtMoneda_(rec.montoCorte) + ' MXN',
      'Deuda total actual: ' + fmtMoneda_(card.total || rec.montoCorte) + ' MXN' +
        ' (MSI: ' + fmtMoneda_(card.msi || 0) + ' | En curso: ' + fmtMoneda_(card.enCurso || 0) + ')',
      'Fecha límite de pago: ' + rec.fechaLimiteISO,
      'Aviso programado (' + diasAntes + ' días antes): ' + dueISO,
      'Periodo de corte: ' + (rec.periodoCorte || 'Actual'),
      card.notas ? ('Notas: ' + card.notas) : '',
      '',
      'Al pagar, regístralo en tu app Control Financiero para actualizar tu disponible en banco.',
      '[Ref: ' + refTag + ']'
    ].filter(Boolean).join('\n');

    var taskBody = {
      title: title,
      notes: notes,
      due: dueRFC3339
    };

    var existing = existingByRef[refTag];
    if (existing && existing.id) {
      Tasks.Tasks.patch(taskBody, '@default', existing.id);
      actualizadas++;
      resumenTareas.push({
        tarjeta: rec.tarjeta,
        dueISO: dueISO,
        fechaLimiteISO: rec.fechaLimiteISO,
        monto: rec.montoCorte,
        estado: 'actualizada'
      });
    } else {
      Tasks.Tasks.insert(taskBody, '@default');
      creadas++;
      resumenTareas.push({
        tarjeta: rec.tarjeta,
        dueISO: dueISO,
        fechaLimiteISO: rec.fechaLimiteISO,
        monto: rec.montoCorte,
        estado: 'creada'
      });
    }
  }

  var msg = 'Google Tasks sincronizado (' + diasAntes + ' días antes): ';
  if (creadas > 0 && actualizadas > 0) {
    msg += creadas + ' tarea(s) nueva(s) y ' + actualizadas + ' actualizada(s) sin duplicar.';
  } else if (creadas > 0) {
    msg += creadas + ' tarea(s) creada(s) con tarjeta, monto y fecha límite.';
  } else {
    msg += actualizadas + ' tarea(s) ya existente(s) actualizada(s) sin duplicar.';
  }

  return {
    ok: true,
    creadas: creadas,
    actualizadas: actualizadas,
    totalPendientes: pendientes.length,
    tareas: resumenTareas,
    message: msg
  };
}

function cerrarYAvanzarMes(datos) {
  var periodoCierre = String((datos && datos.periodoCierre) || '').trim();
  var periodoSiguiente = String((datos && datos.periodoSiguiente) || '').trim();
  var actualizarPeriodo = (datos && datos.actualizarPeriodo === false) ? false : true;
  var crearCarpetaDrive = (datos && datos.crearCarpetaDrive === false) ? false : true;

  if (!/^\d{4}-\d{2}$/.test(periodoCierre) || !/^\d{4}-\d{2}$/.test(periodoSiguiente)) {
    return { ok: false, error: 'Formato de periodo inválido. Usa YYYY-MM (ej. 2026-12 → 2027-01).' };
  }

  var snap = obtenerDatosWebApp();
  if (snap && snap.error) return { ok: false, error: snap.error };

  var totalDeuda = 0, totalMSI = 0, totalLimite = 0;
  for (var i = 0; i < (snap.tarjetas || []).length; i++) {
    totalDeuda += Number(snap.tarjetas[i].total) || 0;
    totalMSI += Number(snap.tarjetas[i].msi) || 0;
    totalLimite += Number(snap.tarjetas[i].limite) || 0;
  }

  var foto = {
    periodo: periodoCierre,
    closedAt: new Date().toISOString(),
    tarjetasActivas: (snap.tarjetas || []).length,
    deudaTotal: Math.round(totalDeuda * 100) / 100,
    saldoMSI: Math.round(totalMSI * 100) / 100,
    utilizacionPct: totalLimite > 0 ? Math.round((totalDeuda / totalLimite) * 1000) / 10 : 0,
    disponibleBanco: Math.round((Number(snap.kpis && snap.kpis.disponibleBanco) || 0) * 100) / 100,
    futuroProteccion: Math.round((Number(snap.kpis && snap.kpis.futuroProteccion) || 0) * 100) / 100,
    saldoSiVale: Math.round((Number(snap.kpis && snap.kpis.saldoSiVale) || 0) * 100) / 100,
    pagoUltimoCorte: Math.round((Number(snap.kpis && snap.kpis.pagoUltimoCorte) || 0) * 100) / 100
  };

  // 1. Guardar foto histórica en ScriptProperties (sin modificar estructura ni fórmulas del Sheet)
  var props = PropertiesService.getScriptProperties();
  var hist = [];
  try {
    var raw = props.getProperty('HIST_CIERRE_JSON');
    if (raw) {
      var parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) hist = parsed;
    }
  } catch (e) {}
  hist = hist.filter(function(h) { return h && h.periodo !== periodoCierre; });
  hist.unshift(foto);
  if (hist.length > 24) hist = hist.slice(0, 24);
  props.setProperty('HIST_CIERRE_JSON', JSON.stringify(hist));

  // 2. Avanzar Calculos_Cortes!$B$2 al siguiente periodo (preservando formato yyyy-mm y todas las fórmulas)
  var periodoActualizado = false;
  if (actualizarPeriodo) {
    var ss = getSS_();
    var hojaCC = ss.getSheetByName('Calculos_Cortes');
    if (hojaCC) {
      var cellB2 = hojaCC.getRange('B2');
      if (!cellB2.getFormula()) {
        var parts = periodoSiguiente.split('-').map(Number);
        cellB2.setValue(new Date(parts[0], parts[1] - 1, 1));
        cellB2.setNumberFormat('yyyy-mm');
        periodoActualizado = true;
      }
    }
  }

  // 3. Crear subcarpeta YYYY-MM en Estados de Cuenta (Drive)
  var carpetaUrl = '';
  if (crearCarpetaDrive) {
    var folder = obtenerOCrearSubcarpeta_(periodoSiguiente);
    carpetaUrl = folder.getUrl();
  }

  var msg = 'Cierre ' + periodoCierre + ' guardado';
  if (periodoActualizado) msg += ' · Calculos_Cortes actualizado a ' + periodoSiguiente;
  if (carpetaUrl) msg += ' · Carpeta Drive ' + periodoSiguiente + ' lista.';

  return {
    ok: true,
    periodoCierre: periodoCierre,
    periodoSiguiente: periodoSiguiente,
    periodoActualizado: periodoActualizado,
    carpetaUrl: carpetaUrl,
    snapshot: foto,
    historialCierres: hist,
    message: msg
  };
}

// ----------------------------------------------------------------------------
// AUTOMATIZACIONES EXISTENTES DEL MENÚ SHEETS (INTACTAS)
// ----------------------------------------------------------------------------

function aplicarQuincenaRollover() {
  var ui = SpreadsheetApp.getUi();
  if (ui.alert('Aplicar Quincena a Rollover', 'Deseas sumar la Aportacion Quincenal al Saldo Inicial en Fondo_y_Rollover?', ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  var ss = getSS_();
  var hoja = ss.getSheetByName('Fondo_y_Rollover');
  if (!hoja) return;
  var datos = hoja.getDataRange().getValues();
  var hoy = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  for (var i = 1; i < datos.length; i++) {
    if (String(datos[i][9] || '').trim() === 'Activo') {
      var aport = Number(datos[i][5]) || 0;
      var saldo = Number(datos[i][6]) || 0;
      hoja.getRange(i + 1, 7).setValue(saldo + aport);
      hoja.getRange(i + 1, 8).setValue(aport);
      hoja.getRange(i + 1, 11).setValue(hoy);
    }
  }
  ui.alert('Quincena aplicada correctamente en Fondo_y_Rollover.');
}

function marcarCorteLiquidado() {
  var ui = SpreadsheetApp.getUi();
  var res = ui.prompt('Cerrar Corte de Mes', 'Ingresa el Periodo_Corte a liquidar (ej. 2026-12):', ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return;
  var periodo = res.getResponseText().trim();
  if (!/^\d{4}-\d{2}$/.test(periodo)) {
    ui.alert('Formato invalido. Usa YYYY-MM (ejemplo: 2026-12).');
    return;
  }
  var ss = getSS_();
  var hojaResumen = ss.getSheetByName('Resumen_Cortes');
  var hojaMSI = ss.getSheetByName('MSI_Cuotas');
  var actualizados = 0;
  if (hojaResumen) {
    var dR = hojaResumen.getDataRange().getValues();
    for (var i = 1; i < dR.length; i++) {
      if (String(dR[i][0]).trim() === periodo) {
        hojaResumen.getRange(i + 1, 6).setValue('Liquidado');
        actualizados++;
      }
    }
  }
  if (hojaMSI) {
    var dM = hojaMSI.getDataRange().getValues();
    for (var j = 1; j < dM.length; j++) {
      if (String(dM[j][5]).trim() === periodo) {
        hojaMSI.getRange(j + 1, 7).setValue('Pagado');
      }
    }
  }
  ui.alert('Corte ' + periodo + ' marcado como Liquidado (' + actualizados + ' registros).');
}
