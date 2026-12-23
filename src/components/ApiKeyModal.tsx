import React, { useState } from 'react';
import type { LLMConfig } from '../types/codelens';
import { CloseIcon, KeyIcon } from './Icons';

interface ApiKeyModalProps {
  open: boolean;
  config: LLMConfig;
  onClose: () => void;
  onSave: (next: LLMConfig) => void;
}

export const ApiKeyModal: React.FC<ApiKeyModalProps> = ({
  open,
  config,
  onClose,
  onSave,
}) => {
  const [provider, setProvider] = useState<'gemini' | 'openai'>(config.provider);
  const [apiKey, setApiKey] = useState(config.apiKey);
  const [model, setModel] = useState(config.model);
  const [enabled, setEnabled] = useState(config.enabled);

  if (!open) return null;

  const handleProviderChange = (nextProvider: 'gemini' | 'openai') => {
    setProvider(nextProvider);
    setModel(nextProvider === 'openai' ? 'gpt-4o-mini' : 'gemini-2.5-flash');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: LLMConfig = {
      provider,
      apiKey: apiKey.trim(),
      model: model.trim() || (provider === 'openai' ? 'gpt-4o-mini' : 'gemini-2.5-flash'),
      enabled: enabled && Boolean(apiKey.trim()),
    };
    try {
      localStorage.setItem('codelens_llm_config', JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
    onSave(next);
    onClose();
  };

  const handleClear = () => {
    const cleared: LLMConfig = {
      provider: 'gemini',
      apiKey: '',
      model: 'gemini-2.5-flash',
      enabled: false,
    };
    setProvider('gemini');
    setApiKey('');
    setModel('gemini-2.5-flash');
    setEnabled(false);
    try {
      localStorage.removeItem('codelens_llm_config');
    } catch {
      // Ignore storage error
    }
    onSave(cleared);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="llm-modal-title"
    >
      <div className="w-full max-w-md rounded-lg border border-editorial-border bg-editorial-surface shadow-card dark:border-editorial-darkBorder dark:bg-editorial-darkSurface">
        <div className="flex items-center justify-between border-b border-editorial-border px-5 py-4 dark:border-editorial-darkBorder">
          <div className="flex items-center gap-2.5">
            <KeyIcon className="h-4 w-4 text-editorial-slate dark:text-editorial-darkMuted" />
            <h2
              id="llm-modal-title"
              className="text-sm font-semibold text-editorial-ink dark:text-editorial-darkText"
            >
              Analysis Engine & API Key
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-editorial-muted hover:bg-editorial-stone hover:text-editorial-ink dark:text-editorial-darkMuted dark:hover:bg-editorial-darkElevated dark:hover:text-editorial-darkText"
            aria-label="Close modal"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <p className="text-xs leading-relaxed text-editorial-muted dark:text-editorial-darkMuted">
            CodeLens runs out-of-the-box with its built-in deterministic static analyzer. Optionally
            connect a Gemini or OpenAI API key (stored only in your browser) to route{' '}
            <code className="rounded bg-editorial-stone px-1 py-0.5 font-mono text-[11px] dark:bg-editorial-darkElevated">
              analyzeCodeWithLLM
            </code>{' '}
            to a live model.
          </p>

          <label className="flex cursor-pointer items-center justify-between rounded-md border border-editorial-border bg-editorial-paper px-3.5 py-2.5 dark:border-editorial-darkBorder dark:bg-editorial-darkBg">
            <span className="text-xs font-medium text-editorial-ink dark:text-editorial-darkText">
              Enable External LLM Engine
            </span>
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-4 w-4 accent-editorial-slate"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-editorial-slate dark:text-editorial-darkMuted">
                Provider
              </label>
              <select
                value={provider}
                onChange={(e) => handleProviderChange(e.target.value as 'gemini' | 'openai')}
                className="w-full rounded-md border border-editorial-border bg-editorial-surface px-3 py-2 text-xs text-editorial-ink focus:border-editorial-slate focus:outline-none dark:border-editorial-darkBorder dark:bg-editorial-darkBg dark:text-editorial-darkText"
              >
                <option value="gemini">Google Gemini</option>
                <option value="openai">OpenAI</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-editorial-slate dark:text-editorial-darkMuted">
                Model
              </label>
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder={provider === 'openai' ? 'gpt-4o-mini' : 'gemini-2.5-flash'}
                className="w-full rounded-md border border-editorial-border bg-editorial-surface px-3 py-2 font-mono text-xs text-editorial-ink focus:border-editorial-slate focus:outline-none dark:border-editorial-darkBorder dark:bg-editorial-darkBg dark:text-editorial-darkText"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-editorial-slate dark:text-editorial-darkMuted">
              API Key
            </label>
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={provider === 'openai' ? 'sk-...' : 'AIza...'}
              className="w-full rounded-md border border-editorial-border bg-editorial-surface px-3 py-2 font-mono text-xs text-editorial-ink focus:border-editorial-slate focus:outline-none dark:border-editorial-darkBorder dark:bg-editorial-darkBg dark:text-editorial-darkText"
            />
          </div>

          <div className="flex items-center justify-between border-t border-editorial-border pt-4 dark:border-editorial-darkBorder">
            <button
              type="button"
              onClick={handleClear}
              className="rounded-md border border-editorial-border px-3 py-1.5 text-xs font-medium text-editorial-muted hover:bg-editorial-stone hover:text-editorial-ink dark:border-editorial-darkBorder dark:text-editorial-darkMuted dark:hover:bg-editorial-darkElevated"
            >
              Reset to Local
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
                className="rounded-md bg-editorial-ink px-3.5 py-1.5 text-xs font-medium text-white hover:bg-editorial-slate dark:bg-editorial-darkText dark:text-editorial-darkBg dark:hover:bg-slate-300"
              >
                Save Configuration
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

