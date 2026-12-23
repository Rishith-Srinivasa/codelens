import React, { useState } from 'react';
import { getLanguageExtension, resolveLanguageLabel } from '../data/languages';
import { TOKEN_CLASS_MAP, tokenizeLine } from '../services/syntaxHighlighter';
import type { ModeState, TranslateResult } from '../types/codelens';
import {
  AlertIcon,
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  SpinnerIcon,
} from './Icons';
import { LanguageCombobox } from './LanguageCombobox';

interface TranslateInspectorProps {
  state: ModeState<TranslateResult>;
  isLoading: boolean;
  canRun: boolean;
  hasCode: boolean;
  targetLanguageId: string;
  customTargetLanguage: string;
  onChangeTargetLanguage: (id: string) => void;
  onChangeCustomTargetLanguage: (custom: string) => void;
  onRun: () => void;
  onOpenSettings: () => void;
}

export const TranslateInspector: React.FC<TranslateInspectorProps> = ({
  state,
  isLoading,
  canRun,
  hasCode,
  targetLanguageId,
  customTargetLanguage,
  onChangeTargetLanguage,
  onChangeCustomTargetLanguage,
  onRun,
  onOpenSettings,
}) => {
  const [copied, setCopied] = useState(false);

  const result = state.result;
  const translatedLines = result ? result.translatedCode.replace(/\r\n/g, '\n').split('\n') : [];

  const handleCopy = async () => {
    if (!result?.translatedCode) return;
    try {
      await navigator.clipboard.writeText(result.translatedCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleDownload = () => {
    if (!result?.translatedCode) return;
    const ext = getLanguageExtension(result.targetLanguage || resolveLanguageLabel(targetLanguageId, customTargetLanguage));
    const blob = new Blob([result.translatedCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `translated.${ext}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const toolbar = (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-editorial-border bg-editorial-paper/60 px-4 py-2.5 dark:border-editorial-darkBorder dark:bg-editorial-darkBg/50">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-editorial-muted dark:text-editorial-darkMuted">
          Target
        </span>
        <LanguageCombobox
          label="Target language"
          value={targetLanguageId}
          customValue={customTargetLanguage}
          allowAuto={false}
          onChange={onChangeTargetLanguage}
          onChangeCustom={onChangeCustomTargetLanguage}
        />
        {result && (
          <span className="font-mono text-[11px] text-editorial-muted dark:text-editorial-darkMuted">
            {result.sourceLanguage} → {result.targetLanguage}
          </span>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={!result?.translatedCode}
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1.5 rounded-md border border-editorial-border bg-editorial-surface px-2.5 py-1 text-xs font-medium text-editorial-ink hover:bg-editorial-stone disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus:ring-2 focus:ring-editorial-slate/20 dark:border-editorial-darkBorder dark:bg-editorial-darkSurface dark:text-editorial-darkText dark:hover:bg-editorial-darkElevated"
        >
          {copied ? (
            <>
              <CheckIcon className="h-3.5 w-3.5 text-accent-sageText dark:text-emerald-400" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <CopyIcon className="h-3.5 w-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>

        <button
          type="button"
          disabled={!result?.translatedCode}
          onClick={handleDownload}
          className="inline-flex items-center gap-1.5 rounded-md border border-editorial-border bg-editorial-surface px-2.5 py-1 text-xs font-medium text-editorial-ink hover:bg-editorial-stone disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus:ring-2 focus:ring-editorial-slate/20 dark:border-editorial-darkBorder dark:bg-editorial-darkSurface dark:text-editorial-darkText dark:hover:bg-editorial-darkElevated"
        >
          <DownloadIcon className="h-3.5 w-3.5" />
          <span>Download</span>
        </button>
      </div>
    </div>
  );

  if (isLoading) {
    return (
      <div className="flex h-full flex-col overflow-hidden">
        {toolbar}
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
          <SpinnerIcon className="h-6 w-6 animate-spin text-editorial-slate dark:text-editorial-darkMuted" />
          <div className="space-y-1">
            <p className="text-sm font-semibold text-editorial-ink dark:text-editorial-darkText">
              Translating to {resolveLanguageLabel(targetLanguageId, customTargetLanguage)}…
            </p>
            <p className="text-xs text-editorial-muted dark:text-editorial-darkMuted">
              Sending raw code without line numbers to preserve exact structure.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (state.error) {
    return (
      <div className="flex h-full flex-col overflow-hidden">
        {toolbar}
        <div className="flex flex-1 flex-col items-center justify-center p-8">
          <div
            role="alert"
            className="w-full max-w-md space-y-3 rounded-lg border border-red-200 bg-accent-terracottaBg/70 p-5 text-left dark:border-red-900/60 dark:bg-red-950/35"
          >
            <div className="flex items-start gap-2.5 text-accent-terracotta dark:text-red-300">
              <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <h3 className="text-sm font-semibold">{state.error.title}</h3>
                <p className="mt-1 text-xs leading-relaxed">{state.error.message}</p>
              </div>
            </div>
            {state.error.providerMessage && (
              <pre className="max-h-28 overflow-auto whitespace-pre-wrap rounded border border-red-200/80 bg-white/70 p-2 font-mono text-[11px] text-red-900 dark:border-red-900/50 dark:bg-black/30 dark:text-red-200">
                {state.error.providerMessage}
              </pre>
            )}
            <div className="flex items-center gap-2 pt-1">
              {canRun && hasCode && (
                <button
                  type="button"
                  onClick={onRun}
                  className="rounded-md bg-editorial-ink px-3 py-1.5 text-xs font-medium text-white hover:bg-editorial-slate dark:bg-editorial-darkText dark:text-editorial-darkBg"
                >
                  Retry
                </button>
              )}
              <button
                type="button"
                onClick={onOpenSettings}
                className="rounded-md border border-editorial-border bg-editorial-surface px-3 py-1.5 text-xs font-medium text-editorial-ink hover:bg-editorial-stone dark:border-editorial-darkBorder dark:bg-editorial-darkSurface dark:text-editorial-darkText"
              >
                Open Settings
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {toolbar}

      {state.stale && result && (
        <div className="flex items-center justify-between gap-2 border-b border-amber-200 bg-accent-ochreBg px-4 py-2 text-xs text-accent-ochre dark:border-amber-900/60 dark:bg-amber-950/35 dark:text-amber-300">
          <span>Input, language, or model changed — this translation may be outdated.</span>
          {canRun && hasCode && (
            <button
              type="button"
              onClick={onRun}
              className="shrink-0 font-semibold underline underline-offset-2"
            >
              Re-run
            </button>
          )}
        </div>
      )}

      {!result ? (
        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
          <div className="max-w-sm space-y-2">
            <p className="text-sm font-semibold text-editorial-ink dark:text-editorial-darkText">
              Cross-Language Translation
            </p>
            <p className="text-xs leading-relaxed text-editorial-muted dark:text-editorial-darkMuted">
              {!canRun
                ? 'Configure an API key and model in Settings, then select a target language and run Translate.'
                : hasCode
                  ? 'Select your target language above and click Translate to generate complete, idiomatic, runnable code.'
                  : 'Paste or upload code, pick any target language, and click Translate.'}
            </p>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 overflow-auto bg-editorial-surface font-mono text-[13px] leading-[22px] dark:bg-editorial-darkSurface">
            <div className="flex min-w-max py-4">
              <div
                aria-hidden="true"
                className="w-11 shrink-0 select-none border-r border-editorial-border pr-2.5 text-right text-[12px] text-editorial-muted dark:border-editorial-darkBorder dark:text-editorial-darkMuted"
              >
                {translatedLines.map((_, idx) => (
                  <div key={idx + 1} className="h-[22px]">
                    {idx + 1}
                  </div>
                ))}
              </div>
              <div className="flex-1 px-4">
                {translatedLines.map((line, idx) => {
                  const tokens = tokenizeLine(line, result.targetLanguage);
                  return (
                    <div key={idx} className="min-h-[22px] whitespace-pre">
                      {line.length === 0
                        ? ' '
                        : tokens.map((tok, tIdx) => (
                            <span key={tIdx} className={TOKEN_CLASS_MAP[tok.kind]}>
                              {tok.text}
                            </span>
                          ))}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Translation Notes */}
          {result.notes.length > 0 && (
            <div className="max-h-44 overflow-y-auto border-t border-editorial-border bg-editorial-paper p-4 dark:border-editorial-darkBorder dark:bg-editorial-darkBg">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-editorial-muted dark:text-editorial-darkMuted">
                Translation Notes
              </h3>
              <ul className="mt-2 space-y-1.5">
                {result.notes.map((note, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 text-xs leading-relaxed text-editorial-ink dark:text-editorial-darkText"
                  >
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-editorial-slate dark:bg-editorial-darkMuted" />
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
