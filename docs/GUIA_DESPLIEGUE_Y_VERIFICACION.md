# Guía de Despliegue y Verificación — Control Financiero (Irvin Cano)

## 1. Principio de Cero Ruptura (Garantías Técnicas)

- **Única fuente de verdad:** `Control_Financiero_Irvin_Cano` (`1tECVkHfVEqOleWbZ_e5O_Z84ZfvU57GzWd9z4WJsvz0`). No existen bases de datos paralelas.
- **Preservación de fórmulas:** `registrarPagoTDC()` valida `!cellG.getFormula()` antes de escribir en la columna `G` (`Saldo_Total_Corte`) de `Tarjetas`, manteniendo intactas las fórmulas `=E2+F2+I2` y `=SUMIFS(...)` en columna `I` (`Cargos_En_Curso`).
- **Preservación de archivos Drive:** `subirEstadoDeCuenta()` nunca borra ni sobrescribe PDFs; si existe `<Tarjeta>_<Periodo>.pdf`, agrega sufijo incremental (`_2.pdf`, `_3.pdf`).
- **Retrocompatibilidad total:** Si se abre la URL `/exec` **sin** `?api=1`, `doGet()` sigue sirviendo `Formulario.html` exactamente igual que antes.
- **Cero escaneo de Gmail:** `Codigo_API.gs` no referencia `GmailApp` ni lee correos.

---

## 2. Paso a Paso para Instalar `Codigo_API.gs` en Google Apps Script

1. Abre tu hoja maestra **Control_Financiero_Irvin_Cano** en Google Sheets.
2. Ve a **Extensiones → Apps Script**.
3. Abre el archivo `Codigo.gs` actual (recomendado: haz primero una copia en tu carpeta `Respaldo Código App` si aún no respaldaste tu última versión).
4. Reemplaza el contenido de `Codigo.gs` por el código completo de [`apps-script/Codigo_API.gs`](../apps-script/Codigo_API.gs).
   - **No borres** tu archivo `Formulario.html` dentro del proyecto de Apps Script: seguirá funcionando como respaldo.
5. **Configura tus secretos (`API_TOKEN` y `GEMINI_API_KEY`):**
   - En Apps Script ve a **Configuración del proyecto (⚙️) → Propiedades del script → Agregar propiedad**:
     - `API_TOKEN`: una clave larga y única que también pegarás en la pantalla de Ajustes de la PWA.
     - `GEMINI_API_KEY`: tu API Key de [Google AI Studio](https://aistudio.google.com/apikey) para que Gemini 2.5 Flash lea automáticamente tus estados de cuenta PDF desde Drive (se guarda de forma privada en Apps Script, nunca expuesta en el navegador).
6. **Autorizar permisos de `SpreadsheetApp`, `DriveApp`, `UrlFetchApp` (Gemini) y `MailApp`:**
   - En el editor de Apps Script, selecciona la función `obtenerDatosWebApp` en la barra superior y haz clic en **Ejecutar**.
   - Acepta la ventana de permisos de Google (Cuenta → Configuración avanzada → Ir al proyecto → Permitir).
   - Luego selecciona `listarEstadosDeCuenta` y haz clic en **Ejecutar** una vez para confirmar permisos de lectura/escritura en `DriveApp`.
7. **Publicar nueva versión de la Web App:**
   - Haz clic en **Implementar → Administrar implementaciones** (o **Nueva implementación**).
   - Tipo: **Aplicación web**.
   - **Ejecutar como:** `Yo (tu cuenta)`.
   - **Quién tiene acceso:** `Cualquier persona` *(necesario para que la PWA en celular/navegador pueda consultar el endpoint sin bloqueo de cookies; toda llamada exige `API_TOKEN`)*.
   - Haz clic en **Implementar** y copia la **URL de la aplicación web** terminada en `/exec`.
8. **Conectar la PWA:**
   - Abre la PWA → ingresa la URL `/exec` y tu `API_TOKEN` en el asistente inicial (o en **Más → Ajustes**).
   - Pulsa **Probar conexión y conectar en vivo** (verás el estado de **Sheets + Drive + Gemini AI**).

---

## 3. Desarrollo Local y Compilación de la PWA

```bash
cd control-financiero-pwa
npm install
npm run dev      # servidor de desarrollo
npm run build    # valida TypeScript (tsc -b) y genera dist/ para producción
npm run preview  # vista previa del bundle de producción
```

Puedes desplegar la carpeta `dist/` en Vercel, Netlify, Cloudflare Pages o Firebase Hosting con HTTPS para habilitar la instalación PWA en Android (Chrome → "Instalar app") e iOS (Safari → Compartir → "Agregar a pantalla de inicio") y la Web Speech API nativa.

---

## 4. Checklist de Verificación Rápida (con `/exec` real)

- [ ] **Retrocompatibilidad:** Abrir `https://script.google.com/macros/s/.../exec` (sin `?api=1`) y confirmar que sigue cargando `Formulario.html`.
- [ ] **Prueba de conexión:** En la PWA (Ajustes), pulsar **Probar conexión** y confirmar nombre de la hoja (`Control_Financiero_Irvin_Cano`) y carpeta (`Estados de Cuenta`).
- [ ] **Lectura Dashboard:** Verificar los 6 KPIs, que `Disponible Real Banco` coincida con tu saldo real, que cada tarjeta muestre `Corte cerrado + En curso + MSI`, y que la proyección MSI destaque el equilibrio en **marzo 2027**.
- [ ] **Alta de Ticket (Voz / Texto):** Dictar o escribir `"Hoy 95 en Starbucks con Vexi de contado"`, verificar que detecte fecha, monto, tarjeta, categoría `Starbucks`, revisar la **Vista Previa de Confirmación**, guardar y confirmar la nueva fila en la pestaña `Tickets`.
- [ ] **Alerta MSI pre-marzo 2027:** Cambiar Tipo de Pago a `MSI` con fecha actual y confirmar que aparece la alerta visual no bloqueante del Plan de Salida.
- [ ] **Alta de Pago TDC:** Desde **Pagos y PDFs → Recordatorios**, pulsar **Registrar Pago** en una tarjeta con corte pendiente, confirmar prellenado exacto, guardar y verificar nueva fila en `Pagos_TDC` **sin sobrescribir la fórmula `=E+F+I`** en columna `G` de `Tarjetas`.
- [ ] **Lectura de carpetas `Estados de Cuenta`:** Abrir **Pagos y PDFs → Estados de Cuenta (PDF)** y verificar que aparezcan `2026-12` y `2026-11` ordenadas de reciente a antigua con el checklist de las 13 tarjetas.
- [ ] **Subida de PDF de prueba:** Seleccionar una tarjeta + mes actual (`2026-12`), subir un PDF pequeño (≤ 15 MB), comprobar barra de progreso, enlace directo a Drive y que el checklist cambie a verde sin sobrescribir archivos previos.
- [ ] **Recordatorio `.ics` / Notificación:** Pulsar **Recordarme (.ics)** en una tarjeta pendiente e importar el archivo en Google Calendar / iOS verificando las dos alarmas (5 días antes y el mismo día límite).
