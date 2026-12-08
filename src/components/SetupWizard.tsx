import { useState } from 'react';
import { CheckCircle2, KeyRound, Link2, Loader2, PlayCircle, ShieldCheck, AlertTriangle } from 'lucide-react';
import type { AppConfig } from '../types/finance';
import { testConnection } from '../services/api';

interface SetupWizardProps {
  initialConfig: AppConfig;
  onConnected: (cfg: AppConfig) => void;
  onEnterDemo: () => void;
}

export function SetupWizard({ initialConfig, onConnected, onEnterDemo }: SetupWizardProps) {
  const [apiUrl, setApiUrl] = useState(initialConfig.apiUrl || '');
  const [apiToken, setApiToken] = useState(initialConfig.apiToken || '');
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleTestAndConnect = async () => {
    setError(null);
    setSuccessMsg(null);
    const cleanUrl = apiUrl.trim();
    const cleanToken = apiToken.trim();

    if (!cleanUrl || !/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec/i.test(cleanUrl)) {
      setError('Ingresa una URL válida de Google Apps Script terminada en /exec.');
      return;
    }
    if (!cleanToken || cleanToken === '[INSERTAR_TOKEN_SECRETO]') {
      setError('Ingresa el API_TOKEN secreto configurado en tu archivo Codigo_API.gs.');
      return;
    }

    setTesting(true);
    try {
      const res = await testConnection(cleanUrl, cleanToken);
      setSuccessMsg(`Conectado a "${res.spreadsheetName}" y carpeta "${res.statementsFolderName}".`);
      setTimeout(() => {
        onConnected({ apiUrl: cleanUrl, apiToken: cleanToken, demoMode: false });
      }, 650);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo establecer conexión con Apps Script.');
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10 bg-slate-50 dark:bg-slate-950">
      <div className="w-full max-w-lg">
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg overflow-hidden">
          <div className="bg-gradient-to-br from-teal-700 to-sky-600 px-6 py-7 text-white">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur-xs">
              <ShieldCheck className="h-3.5 w-3.5" />
              Conexión directa a Google Workspace
            </div>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight">
              Control Financiero — Irvin Cano
            </h1>
            <p className="mt-1.5 text-sm text-teal-50/90">
              Conecta tu PWA con el puente seguro <code className="rounded bg-white/15 px-1.5 py-0.5 text-xs">Codigo_API.gs</code> para leer y escribir en vivo en tu Google Sheet y Drive.
            </p>
          </div>

          <div className="p-6 space-y-4">
            <div>
              <label htmlFor="setup-api-url" className="block text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300 mb-1.5">
                URL del despliegue Web App (/exec)
              </label>
              <div className="relative">
                <Link2 className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  id="setup-api-url"
                  type="url"
                  value={apiUrl}
                  onChange={(e) => setApiUrl(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2.5 text-sm text-slate-900 dark:text-white focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </div>
            </div>

            <div>
              <label htmlFor="setup-api-token" className="block text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300 mb-1.5">
                Token Secreto (API_TOKEN)
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  id="setup-api-token"
                  type="password"
                  value={apiToken}
                  onChange={(e) => setApiToken(e.target.value)}
                  placeholder="Tu clave secreta configurada en Codigo_API.gs"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2.5 text-sm text-slate-900 dark:text-white focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                Se guarda únicamente en el <code className="font-mono">localStorage</code> de este dispositivo. Nunca se envía a terceros.
              </p>
            </div>

            {error && (
              <div className="space-y-2 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 p-3 text-xs text-red-700 dark:text-red-300">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
                {/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec/i.test(apiUrl.trim()) && apiToken.trim() && (
                  <a
                    href={`${apiUrl.trim()}?api=1&action=ping&token=${encodeURIComponent(apiToken.trim())}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block pl-6 font-bold underline text-red-800 dark:text-red-200"
                  >
                    Abrir prueba directa en pestaña nueva → (debe mostrar JSON &quot;ok&quot;: true)
                  </a>
                )}
              </div>
            )}

            {successMsg && (
              <div className="flex items-start gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/60 p-3 text-xs text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            <button
              type="button"
              disabled={testing}
              onClick={handleTestAndConnect}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-700 to-sky-600 hover:from-teal-600 hover:to-sky-500 disabled:opacity-60 px-4 py-3 text-sm font-bold text-white shadow-sm transition cursor-pointer"
            >
              {testing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Probando conexión...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Probar conexión y conectar en vivo
                </>
              )}
            </button>

            <div className="relative py-1">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200 dark:border-slate-800" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-white dark:bg-slate-900 px-3 text-slate-400">o prueba la interfaz primero</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onEnterDemo}
              className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 transition cursor-pointer"
            >
              <PlayCircle className="h-4 w-4 text-amber-500" />
              Explorar en Modo Demo (datos de ejemplo)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
