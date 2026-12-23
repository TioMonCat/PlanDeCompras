import React, { useState } from 'react';
import {
  Download,
  Upload,
  Copy,
  Check,
  Link2,
  GitBranch,
  RefreshCw,
  MessageSquare,
  RotateCcw,
  Globe,
} from 'lucide-react';
import { CurrencyCode, RacingSeries, SeasonPlan } from '../types/iracing';
import {
  CURRENCY_RATES,
  generateDiscordMarkdown,
  getEffectiveRate,
} from '../utils/calculations';
import garagePitwallOpsImg from '../assets/images/garage_pitwall_ops_1797993333259.jpg';
import { ConfirmDialog } from './ConfirmDialog';

interface GithubSyncViewProps {
  plan: SeasonPlan;
  teamId: string;
  activeSeries: RacingSeries | null;
  onReplacePlan: (nextPlan: SeasonPlan) => Promise<void> | void;
  onUpdatePlanMeta: (patch: Partial<SeasonPlan>) => void;
  onResetDefault: () => Promise<void> | void;
}

const OPS_IMAGE = garagePitwallOpsImg;

function normalizeGithubRawUrl(input: string): string {
  const trimmed = input.trim();
  if (trimmed.includes('github.com/') && trimmed.includes('/blob/')) {
    return trimmed
      .replace('https://github.com/', 'https://raw.githubusercontent.com/')
      .replace('/blob/', '/');
  }
  return trimmed;
}

export const GithubSyncView: React.FC<GithubSyncViewProps> = ({
  plan,
  teamId,
  activeSeries,
  onReplacePlan,
  onUpdatePlanMeta,
  onResetDefault,
}) => {
  const [opsImgFailed, setOpsImgFailed] = useState(false);
  const [copiedAction, setCopiedAction] = useState<string | null>(null);
  const [rawUrl, setRawUrl] = useState(plan.githubRepoUrl ?? '');
  const [loadingUrl, setLoadingUrl] = useState(false);
  const [syncMessage, setSyncMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [pasteJson, setPasteJson] = useState('');
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const flashCopied = (key: string) => {
    setCopiedAction(key);
    window.setTimeout(() => setCopiedAction(null), 2200);
  };

  const handleDownloadJson = () => {
    const payload = JSON.stringify(
      { ...plan, updatedAt: new Date().toISOString() },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'season-plan.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setSyncMessage({
      type: 'success',
      text: 'Archivo season-plan.json descargado. Súbelo a public/season-plan.json en tu repositorio de GitHub.',
    });
  };

  const handleCopyJson = async () => {
    const payload = JSON.stringify(plan, null, 2);
    await navigator.clipboard.writeText(payload);
    flashCopied('json');
  };

  const handleCopyShareLink = async () => {
    const url = new URL(window.location.href);
    url.hash = '';
    if (teamId !== 'main-team') {
      url.searchParams.set('team', teamId);
    }
    try {
      await navigator.clipboard.writeText(url.toString());
      flashCopied('link');
      setSyncMessage({
        type: 'success',
        text: 'Enlace permanente copiado. Todo el equipo verá los cambios en tiempo real al abrir esta misma dirección.',
      });
    } catch {
      setSyncMessage({
        type: 'error',
        text: 'No se pudo copiar automáticamente. Copia la dirección de tu navegador para compartirla.',
      });
    }
  };

  const handleCopyDiscord = async () => {
    if (!activeSeries) {
      setSyncMessage({
        type: 'error',
        text: 'Primero crea una serie para generar el resumen de Discord.',
      });
      return;
    }
    const md = generateDiscordMarkdown(plan, activeSeries);
    await navigator.clipboard.writeText(md);
    flashCopied('discord');
  };

  const validateAndApplyJson = async (text: string, sourceLabel: string) => {
    try {
      const parsed = JSON.parse(text) as SeasonPlan;
      if (
        !parsed ||
        !Array.isArray(parsed.drivers) ||
        !Array.isArray(parsed.catalog) ||
        !Array.isArray(parsed.series) ||
        typeof parsed.ownership !== 'object'
      ) {
        throw new Error('Estructura inválida');
      }
      await onReplacePlan(parsed);
      setSyncMessage({
        type: 'success',
        text: `Plan importado y sincronizado en tiempo real desde ${sourceLabel} (${parsed.drivers.length} pilotos, ${parsed.series.length} series).`,
      });
      setPasteJson('');
    } catch {
      setSyncMessage({
        type: 'error',
        text: 'No se pudo importar el JSON. Verifica que el formato sea válido de ApexPlan (season-plan.json) y tengas conexión.',
      });
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        void validateAndApplyJson(reader.result, file.name);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleFetchFromGithub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawUrl.trim()) return;
    setLoadingUrl(true);
    setSyncMessage(null);
    try {
      const normalized = normalizeGithubRawUrl(rawUrl);
      const res = await fetch(normalized, { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const text = await res.text();
      onUpdatePlanMeta({ githubRepoUrl: rawUrl.trim() });
      await validateAndApplyJson(text, 'GitHub');
    } catch {
      setSyncMessage({
        type: 'error',
        text: 'No se pudo leer el JSON desde esa URL de GitHub. Verifica que el repositorio sea público y la ruta apunte a season-plan.json.',
      });
    } finally {
      setLoadingUrl(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Editorial 2-Column Intro Banner */}
      <section className="rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 p-6 md:p-8 flex flex-col justify-between gap-6">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Sincronización en tiempo real · Mismo enlace permanente · Respaldo JSON
            </p>
            <h1 className="mt-1.5 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
              Comparte una sola URL y edita en vivo con tu equipo
            </h1>
            <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              Cualquier compra, piloto o circuito que cambies se guarda en la nube y aparece al instante en las pantallas de todos tus amigos en la sala{' '}
              <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100">
                {teamId}
              </code>
              . También puedes descargar un respaldo JSON cuando lo necesites.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleCopyShareLink}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#E12D39] text-white hover:bg-[#C81E2B] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              {copiedAction === 'link' ? (
                <Check className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Link2 className="w-4 h-4" aria-hidden="true" />
              )}
              <span>
                {copiedAction === 'link' ? 'Enlace copiado' : 'Copiar enlace permanente'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleDownloadJson}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Respaldar JSON</span>
            </button>

            <button
              type="button"
              onClick={handleCopyDiscord}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              {copiedAction === 'discord' ? (
                <Check className="w-4 h-4 text-emerald-600" aria-hidden="true" />
              ) : (
                <MessageSquare className="w-4 h-4" aria-hidden="true" />
              )}
              <span>
                {copiedAction === 'discord'
                  ? 'Resumen copiado'
                  : 'Copiar resumen Discord'}
              </span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[220px] bg-[#0B0E14]">
          {!opsImgFailed ? (
            <img
              src={OPS_IMAGE}
              alt="Volante de fibra de carbono y libreta de ingeniero de pista"
              referrerPolicy="no-referrer"
              onError={() => setOpsImgFailed(true)}
              className="w-full h-full lg:h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-slate-800 to-slate-950" />
          )}
        </div>
      </section>

      {syncMessage && (
        <div
          role="status"
          className={`px-4 py-3 rounded-lg border text-sm ${
            syncMessage.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
          }`}
        >
          {syncMessage.text}
        </div>
      )}

      {/* Team Settings + GitHub Live Pull */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Team Metadata & Currency */}
        <div className="rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Configuración del equipo y temporada
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Los cambios se sincronizan automáticamente para todos los miembros de la sala.
            </p>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Nombre del equipo
                </label>
                <input
                  type="text"
                  value={plan.teamName}
                  onChange={(e) => onUpdatePlanMeta({ teamName: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-[#E12D39]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Temporada
                </label>
                <input
                  type="text"
                  value={plan.seasonName}
                  onChange={(e) => onUpdatePlanMeta({ seasonName: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-[#E12D39]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Moneda de referencia del equipo
                </label>
                <select
                  value={plan.currency}
                  onChange={(e) =>
                    onUpdatePlanMeta({ currency: e.target.value as CurrencyCode })
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-[#E12D39]"
                >
                  {(Object.keys(CURRENCY_RATES) as CurrencyCode[]).map((code) => (
                    <option key={code} value={code}>
                      {CURRENCY_RATES[code].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Última edición por
                </label>
                <input
                  type="text"
                  value={plan.updatedBy}
                  onChange={(e) => onUpdatePlanMeta({ updatedBy: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-[#E12D39]"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Vaciar pilotos, catálogo y series de esta sala
              </span>
              <button
                type="button"
                onClick={() => setConfirmResetOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Limpiar sala</span>
              </button>
            </div>
          </div>
        </div>

        {/* Pull from GitHub Raw URL & Import JSON */}
        <div className="rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Cargar cambios desde GitHub o JSON
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Pega el enlace de <code className="font-mono">season-plan.json</code> en tu repositorio de GitHub para traer la versión más reciente.
            </p>
          </div>

          <form onSubmit={handleFetchFromGithub} className="space-y-3">
            <div className="flex gap-2">
              <input
                type="url"
                value={rawUrl}
                onChange={(e) => setRawUrl(e.target.value)}
                placeholder="https://github.com/usuario/repo/blob/main/public/season-plan.json"
                className="flex-1 min-w-0 px-3 py-2 text-xs font-mono rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-[#E12D39]"
              />
              <button
                type="submit"
                disabled={loadingUrl || !rawUrl.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingUrl ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Sincronizar</span>
              </button>
            </div>
          </form>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Importar o copiar JSON manualmente
              </span>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Subir .json</span>
                  <input
                    type="file"
                    accept="application/json,.json"
                    onChange={handleFileUpload}
                    className="sr-only"
                  />
                </label>

                <button
                  type="button"
                  onClick={handleCopyJson}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {copiedAction === 'json' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{copiedAction === 'json' ? 'Copiado' : 'Copiar JSON'}</span>
                </button>
              </div>
            </div>

            <div className="flex gap-2">
              <textarea
                rows={3}
                value={pasteJson}
                onChange={(e) => setPasteJson(e.target.value)}
                placeholder="Pega aquí el contenido de season-plan.json..."
                className="flex-1 px-3 py-2 text-xs font-mono rounded-lg bg-slate-50 dark:bg-[#0B0E14] border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-[#E12D39]"
              />
              <button
                type="button"
                disabled={!pasteJson.trim()}
                onClick={() => void validateAndApplyJson(pasteJson, 'texto pegado')}
                className="self-end px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#E12D39] text-white hover:bg-[#C81E2B] disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Aplicar
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Team Exchange Rates Table */}
      <section className="rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-[#E12D39]" aria-hidden="true" />
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Tipos de cambio del equipo (por 1 USD)
            </h2>
          </div>
          {plan.customRates && Object.keys(plan.customRates).length > 0 && (
            <button
              type="button"
              onClick={() => onUpdatePlanMeta({ customRates: {} })}
              className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white underline cursor-pointer self-start sm:self-auto"
            >
              Restaurar tasas por defecto
            </button>
          )}
        </div>
        <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
          Los precios oficiales de iRacing se guardan siempre en USD. Ajusta aquí el valor de cada moneda frente al dólar para que todo el equipo vea el estimado actualizado al instante.
        </p>

        <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {(Object.keys(CURRENCY_RATES) as CurrencyCode[])
            .filter((code) => code !== 'USD')
            .map((code) => {
              const cfg = CURRENCY_RATES[code];
              const isCustomized =
                plan.customRates?.[code] !== undefined &&
                plan.customRates[code]! > 0;
              return (
                <div
                  key={code}
                  className="p-3 rounded-lg bg-slate-50 dark:bg-[#0F141D] border border-slate-200/70 dark:border-slate-800"
                >
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {code}
                    </span>
                    <span className="text-slate-400">{cfg.symbol}</span>
                  </div>
                  <input
                    type="number"
                    step="any"
                    min="0.0001"
                    aria-label={`Tipo de cambio ${code} por 1 USD`}
                    value={getEffectiveRate(code, plan.customRates)}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      const next = { ...(plan.customRates ?? {}) };
                      if (!Number.isNaN(val) && val > 0) {
                        next[code] = val;
                      } else {
                        delete next[code];
                      }
                      onUpdatePlanMeta({ customRates: next });
                    }}
                    className={`w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-md bg-white dark:bg-[#0B0E14] border text-slate-900 dark:text-white focus:outline-none focus:border-[#E12D39] ${
                      isCustomized
                        ? 'border-[#E12D39]/60'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  />
                </div>
              );
            })}
        </div>
      </section>

      {/* 3-Step GitHub Workflow Guide */}
      <section className="rounded-xl bg-white dark:bg-[#131822] border border-slate-200 dark:border-slate-800 p-6">
        <div className="flex items-center gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
          <GitBranch className="w-4 h-4 text-[#E12D39]" aria-hidden="true" />
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Cómo colaborar en tiempo real en 3 pasos
          </h2>
        </div>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="space-y-1.5">
            <p className="font-mono text-xs font-semibold text-[#E12D39]">01.</p>
            <h3 className="font-semibold text-sm text-slate-900 dark:text-white">
              Comparte un único enlace
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Envía la URL de tu GitHub Pages a tus amigos. No hace falta generar enlaces nuevos cada vez que alguien hace un cambio.
            </p>
          </div>

          <div className="space-y-1.5">
            <p className="font-mono text-xs font-semibold text-[#E12D39]">02.</p>
            <h3 className="font-semibold text-sm text-slate-900 dark:text-white">
              Inicien sesión con Google
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Cada piloto entra con su cuenta de Google verificada y accede inmediatamente a la misma sala compartida (
              <code className="font-mono">{teamId}</code>).
            </p>
          </div>

          <div className="space-y-1.5">
            <p className="font-mono text-xs font-semibold text-[#E12D39]">03.</p>
            <h3 className="font-semibold text-sm text-slate-900 dark:text-white">
              Edición simultánea en vivo
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Marca circuitos como comprados, añade series o ajusta tasas de cambio: todos los conectados ven el cambio en segundos.
            </p>
          </div>
        </div>
      </section>

      <ConfirmDialog
        open={confirmResetOpen}
        title="¿Limpiar toda la sala?"
        description="Se borrarán todos los pilotos, circuitos, autos, series y estados de compra de esta sala en tiempo real."
        confirmLabel="Limpiar sala"
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={() => {
          setConfirmResetOpen(false);
          Promise.resolve(onResetDefault()).catch(() => {
            setSyncMessage({
              type: 'error',
              text: 'No se pudo limpiar la sala. Revisa tu conexión o permisos e intenta de nuevo.',
            });
          });
        }}
      />
    </div>
  );
};
