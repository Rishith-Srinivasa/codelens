import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  clearSavedProviderConfig,
  createProviderAdapter,
  getEmptyConfig,
  PROVIDER_LIST,
  PROVIDER_META,
  suggestProviderFromKey,
  testProviderConnection,
} from '../services/providers';
import { ProviderError } from '../services/providers/errors';
import type { ProviderConfig, ProviderId, ProviderModel } from '../types/codelens';
import {
  AlertIcon,
  CheckIcon,
  CloseIcon,
  EyeIcon,
  EyeOffIcon,
  InfoIcon,
  KeyIcon,
  RefreshIcon,
  SpinnerIcon,
} from './Icons';

interface SettingsModalProps {
  open: boolean;
  config: ProviderConfig;
  onClose: () => void;
  onSave: (next: ProviderConfig) => void;
  onClear: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  config,
  onClose,
  onSave,
  onClear,
}) => {
  const [provider, setProvider] = useState<ProviderId>(config.provider);
  const [apiKey, setApiKey] = useState(config.apiKey);
  const [model, setModel] = useState(config.model);
  const [customBaseUrl, setCustomBaseUrl] = useState(config.customBaseUrl);
  const [rememberOnDevice, setRememberOnDevice] = useState(config.rememberOnDevice);
  const [showKey, setShowKey] = useState(false);

  const [models, setModels] = useState<ProviderModel[]>([]);
  const [modelFilter, setModelFilter] = useState('');
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const [modelsError, setModelsError] = useState<string | null>(null);

  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const datalistId = useId();
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    setProvider(config.provider);
    setApiKey(config.apiKey);
    setModel(config.model);
    setCustomBaseUrl(config.customBaseUrl);
    setRememberOnDevice(config.rememberOnDevice);
    setShowKey(false);
    setModelsError(null);
    setTestResult(null);
    return () => {
      abortRef.current?.abort();
    };
  }, [open, config]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const suggestedProvider = useMemo(() => suggestProviderFromKey(apiKey), [apiKey]);
  const meta = PROVIDER_META[provider];

  const filteredModels = useMemo(() => {
    const q = modelFilter.trim().toLowerCase();
    if (!q) return models;
    return models.filter(
      (m) => m.id.toLowerCase().includes(q) || m.label.toLowerCase().includes(q)
    );
  }, [models, modelFilter]);

  if (!open) return null;

  const currentDraft: ProviderConfig = {
    provider,
    apiKey: apiKey.trim(),
    model: model.trim(),
    customBaseUrl: customBaseUrl.trim(),
    rememberOnDevice,
  };

  const handleProviderChange = (nextProvider: ProviderId) => {
    setProvider(nextProvider);
    setModels([]);
    setModelFilter('');
    setModel('');
    setModelsError(null);
    setTestResult(null);
  };

  const canLoadModels =
    provider === 'custom' ? Boolean(customBaseUrl.trim()) : Boolean(apiKey.trim());

  const handleLoadModels = async () => {
    if (!canLoadModels) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoadingModels(true);
    setModelsError(null);
    setTestResult(null);

    try {
      const adapter = createProviderAdapter(currentDraft);
      const fetched = await adapter.listModels(controller.signal);
      setModels(fetched);
      if (fetched.length === 0) {
        setModelsError('No models were returned by this endpoint. You can type a model ID manually.');
      }
    } catch (err) {
      if (err instanceof ProviderError && err.kind === 'aborted') return;
      setModelsError(err instanceof Error ? err.message : 'Failed to load models.');
    } finally {
      setIsLoadingModels(false);
    }
  };

  const handleTestConnection = async () => {
    if (!canLoadModels) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsTesting(true);
    setTestResult(null);
    setModelsError(null);

    try {
      const outcome = await testProviderConnection(currentDraft, controller.signal);
      setModels(outcome.models);
      setTestResult({ ok: true, message: outcome.message });
    } catch (err) {
      if (err instanceof ProviderError && err.kind === 'aborted') return;
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Connection test failed.',
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(currentDraft);
    onClose();
  };

  const handleClear = () => {
    abortRef.current?.abort();
    clearSavedProviderConfig();
    const empty = getEmptyConfig();
    setProvider(empty.provider);
    setApiKey('');
    setModel('');
    setCustomBaseUrl('');
    setRememberOnDevice(false);
    setModels([]);
    setModelFilter('');
    setModelsError(null);
    setTestResult(null);
    onClear();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-lg border border-editorial-border bg-editorial-surface shadow-card dark:border-editorial-darkBorder dark:bg-editorial-darkSurface">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-editorial-border px-5 py-4 dark:border-editorial-darkBorder">
          <div className="flex items-center gap-2.5">
            <KeyIcon className="h-4 w-4 text-editorial-slate dark:text-editorial-darkMuted" />
            <h2
              id={titleId}
              className="text-sm font-semibold text-editorial-ink dark:text-editorial-darkText"
            >
              API Provider &amp; Model Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-editorial-muted hover:bg-editorial-stone hover:text-editorial-ink focus:outline-none focus:ring-2 focus:ring-editorial-slate/30 dark:text-editorial-darkMuted dark:hover:bg-editorial-darkElevated dark:hover:text-editorial-darkText"
            aria-label="Close settings"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-5">
          <p className="text-xs leading-relaxed text-editorial-muted dark:text-editorial-darkMuted">
            CodeLens sends requests directly from your browser only to the provider you select.
            Your key stays in memory unless you choose to remember it on this device.
          </p>

          {/* Provider */}
          <div>
            <label
              htmlFor="codelens-provider"
              className="mb-1.5 block text-xs font-medium text-editorial-slate dark:text-editorial-darkMuted"
            >
              Provider
            </label>
            <select
              id="codelens-provider"
              value={provider}
              onChange={(e) => handleProviderChange(e.target.value as ProviderId)}
              className="w-full rounded-md border border-editorial-border bg-editorial-paper px-3 py-2 text-xs text-editorial-ink focus:border-editorial-slate focus:outline-none focus:ring-2 focus:ring-editorial-slate/20 dark:border-editorial-darkBorder dark:bg-editorial-darkBg dark:text-editorial-darkText"
            >
              {PROVIDER_LIST.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            {meta.browserNote && (
              <div className="mt-2 flex items-start gap-2 rounded-md border border-editorial-border bg-editorial-paper px-3 py-2 text-[11px] leading-relaxed text-editorial-slate dark:border-editorial-darkBorder dark:bg-editorial-darkBg dark:text-editorial-darkMuted">
                <InfoIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{meta.browserNote}</span>
              </div>
            )}
          </div>

          {/* Custom Base URL */}
          {provider === 'custom' && (
            <div>
              <label
                htmlFor="codelens-base-url"
                className="mb-1.5 block text-xs font-medium text-editorial-slate dark:text-editorial-darkMuted"
              >
                OpenAI-compatible Base URL
              </label>
              <input
                id="codelens-base-url"
                type="url"
                value={customBaseUrl}
                onChange={(e) => {
                  setCustomBaseUrl(e.target.value);
                  setTestResult(null);
                }}
                placeholder="http://localhost:11434/v1"
                className="w-full rounded-md border border-editorial-border bg-editorial-paper px-3 py-2 font-mono text-xs text-editorial-ink placeholder:text-editorial-muted focus:border-editorial-slate focus:outline-none focus:ring-2 focus:ring-editorial-slate/20 dark:border-editorial-darkBorder dark:bg-editorial-darkBg dark:text-editorial-darkText"
              />
            </div>
          )}

          {/* API Key */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="codelens-api-key"
                className="text-xs font-medium text-editorial-slate dark:text-editorial-darkMuted"
              >
                API Key {provider === 'custom' ? '(optional)' : ''}
              </label>
              {meta.keyDocsUrl && (
                <a
                  href={meta.keyDocsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] font-medium text-editorial-slate underline underline-offset-2 hover:text-editorial-ink dark:text-editorial-darkMuted dark:hover:text-editorial-darkText"
                >
                  Get a key
                </a>
              )}
            </div>
            <div className="relative">
              <input
                id="codelens-api-key"
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => {
                  setApiKey(e.target.value);
                  setTestResult(null);
                }}
                placeholder={meta.keyPlaceholder}
                autoComplete="off"
                spellCheck={false}
                className="w-full rounded-md border border-editorial-border bg-editorial-paper py-2 pl-3 pr-9 font-mono text-xs text-editorial-ink placeholder:text-editorial-muted focus:border-editorial-slate focus:outline-none focus:ring-2 focus:ring-editorial-slate/20 dark:border-editorial-darkBorder dark:bg-editorial-darkBg dark:text-editorial-darkText"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-editorial-muted hover:text-editorial-ink dark:hover:text-editorial-darkText"
              >
                {showKey ? <EyeOffIcon className="h-3.5 w-3.5" /> : <EyeIcon className="h-3.5 w-3.5" />}
              </button>
            </div>

            {suggestedProvider && suggestedProvider !== provider && (
              <div className="mt-1.5 flex items-center justify-between gap-2 rounded border border-amber-200 bg-accent-ochreBg px-2.5 py-1.5 text-[11px] text-accent-ochre dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
                <span>
                  This key format looks like <strong>{PROVIDER_META[suggestedProvider].label}</strong>.
                </span>
                <button
                  type="button"
                  onClick={() => handleProviderChange(suggestedProvider)}
                  className="shrink-0 font-semibold underline underline-offset-2"
                >
                  Switch
                </button>
              </div>
            )}
          </div>

          {/* Model loader & manual ID */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="codelens-model"
                className="text-xs font-medium text-editorial-slate dark:text-editorial-darkMuted"
              >
                Model ID
              </label>
              <button
                type="button"
                onClick={() => void handleLoadModels()}
                disabled={!canLoadModels || isLoadingModels}
                className="inline-flex items-center gap-1 rounded border border-editorial-border bg-editorial-paper px-2 py-1 text-[11px] font-medium text-editorial-slate hover:bg-editorial-stone disabled:cursor-not-allowed disabled:opacity-45 dark:border-editorial-darkBorder dark:bg-editorial-darkBg dark:text-editorial-darkMuted dark:hover:bg-editorial-darkElevated"
              >
                {isLoadingModels ? (
                  <SpinnerIcon className="h-3 w-3 animate-spin" />
                ) : (
                  <RefreshIcon className="h-3 w-3" />
                )}
                <span>Load models</span>
              </button>
            </div>

            <input
              id="codelens-model"
              type="text"
              list={datalistId}
              value={model}
              onChange={(e) => {
                setModel(e.target.value);
                setTestResult(null);
              }}
              placeholder="Click Load models or type a model ID manually"
              className="w-full rounded-md border border-editorial-border bg-editorial-paper px-3 py-2 font-mono text-xs text-editorial-ink placeholder:text-editorial-muted focus:border-editorial-slate focus:outline-none focus:ring-2 focus:ring-editorial-slate/20 dark:border-editorial-darkBorder dark:bg-editorial-darkBg dark:text-editorial-darkText"
            />
            <datalist id={datalistId}>
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </datalist>

            {models.length > 0 && (
              <div className="rounded-md border border-editorial-border bg-editorial-paper p-2 dark:border-editorial-darkBorder dark:bg-editorial-darkBg">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-editorial-muted dark:text-editorial-darkMuted">
                    {models.length} model{models.length === 1 ? '' : 's'} loaded
                  </span>
                  <input
                    type="text"
                    value={modelFilter}
                    onChange={(e) => setModelFilter(e.target.value)}
                    placeholder="Filter list…"
                    aria-label="Filter loaded models"
                    className="w-36 rounded border border-editorial-border bg-editorial-surface px-2 py-0.5 text-[11px] text-editorial-ink focus:border-editorial-slate focus:outline-none dark:border-editorial-darkBorder dark:bg-editorial-darkSurface dark:text-editorial-darkText"
                  />
                </div>
                <select
                  aria-label="Choose a loaded model"
                  size={Math.min(5, Math.max(2, filteredModels.length))}
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full rounded border border-editorial-border bg-editorial-surface p-1 font-mono text-[11px] text-editorial-ink focus:border-editorial-slate focus:outline-none dark:border-editorial-darkBorder dark:bg-editorial-darkSurface dark:text-editorial-darkText"
                >
                  {filteredModels.map((m) => (
                    <option key={m.id} value={m.id} className="px-1.5 py-0.5">
                      {m.id}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {modelsError && (
              <div className="flex items-start gap-2 rounded-md border border-red-200 bg-accent-terracottaBg px-3 py-2 text-[11px] text-accent-terracotta dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-300">
                <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{modelsError}</span>
              </div>
            )}
          </div>

          {/* Remember checkbox */}
          <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-editorial-border bg-editorial-paper px-3.5 py-2.5 dark:border-editorial-darkBorder dark:bg-editorial-darkBg">
            <input
              type="checkbox"
              checked={rememberOnDevice}
              onChange={(e) => setRememberOnDevice(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-editorial-slate"
            />
            <span className="space-y-0.5">
              <span className="block text-xs font-medium text-editorial-ink dark:text-editorial-darkText">
                Remember on this device
              </span>
              <span className="block text-[11px] text-editorial-muted dark:text-editorial-darkMuted">
                Unchecked by default (in-memory only). If ticked, saves to this browser’s localStorage.
              </span>
            </span>
          </label>

          {/* Test connection button & feedback */}
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => void handleTestConnection()}
              disabled={!canLoadModels || isTesting}
              className="inline-flex items-center gap-1.5 rounded-md border border-editorial-border bg-editorial-surface px-3 py-1.5 text-xs font-medium text-editorial-ink hover:bg-editorial-stone disabled:cursor-not-allowed disabled:opacity-45 dark:border-editorial-darkBorder dark:bg-editorial-darkElevated dark:text-editorial-darkText dark:hover:bg-slate-700"
            >
              {isTesting ? (
                <SpinnerIcon className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckIcon className="h-3.5 w-3.5" />
              )}
              <span>Test connection</span>
            </button>

            {testResult && (
              <div
                role="status"
                className={`flex items-start gap-2 rounded-md border px-3 py-2 text-[11px] leading-relaxed ${
                  testResult.ok
                    ? 'border-emerald-200 bg-accent-sage/50 text-accent-sageText dark:border-emerald-900/60 dark:bg-emerald-950/35 dark:text-emerald-300'
                    : 'border-red-200 bg-accent-terracottaBg text-accent-terracotta dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-300'
                }`}
              >
                {testResult.ok ? (
                  <CheckIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                ) : (
                  <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                )}
                <span>{testResult.message}</span>
              </div>
            )}
          </div>

          {/* Footer actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-editorial-border pt-4 dark:border-editorial-darkBorder">
            <button
              type="button"
              onClick={handleClear}
              className="rounded-md border border-red-200 bg-accent-terracottaBg/60 px-3 py-1.5 text-xs font-medium text-accent-terracotta hover:bg-accent-terracottaBg dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300 dark:hover:bg-red-950/50"
            >
              Clear key
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-md border border-editorial-border px-3 py-1.5 text-xs font-medium text-editorial-slate hover:bg-editorial-stone dark:border-editorial-darkBorder dark:text-editorial-darkText dark:hover:bg-editorial-darkElevated"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-editorial-ink px-3.5 py-1.5 text-xs font-medium text-white hover:bg-editorial-slate focus:outline-none focus:ring-2 focus:ring-editorial-slate/40 dark:bg-editorial-darkText dark:text-editorial-darkBg dark:hover:bg-slate-300"
              >
                Save settings
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
