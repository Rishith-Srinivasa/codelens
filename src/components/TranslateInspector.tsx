import React, { useState } from 'react';
import { TOKEN_CLASS_MAP, tokenizeLine } from '../services/syntaxHighlighter';
import {
  LANGUAGE_LABELS,
  TARGET_LANGUAGES,
  type TargetLanguage,
  type TranslateResult,
} from '../types/codelens';
import { CheckIcon, ChevronDownIcon, CopyIcon } from './Icons';

interface TranslateInspectorProps {
  result: TranslateResult | null;
  targetLanguage: TargetLanguage;
  onChangeTargetLanguage: (lang: TargetLanguage) => void;
  hasSourceCode: boolean;
}

export const TranslateInspector: React.FC<TranslateInspectorProps> = ({
  result,
  targetLanguage,
  onChangeTargetLanguage,
  hasSourceCode,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!result?.translatedCode) return;
    try {
      await navigator.clipboard.writeText(result.translatedCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const translatedLines = result ? result.translatedCode.split('\n') : [];

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Target Language Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-editorial-border bg-editorial-paper/60 px-4 py-2.5 dark:border-editorial-darkBorder dark:bg-editorial-darkBg/50">
        <div className="flex items-center gap-2.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-editorial-muted dark:text-editorial-darkMuted">
            Target Language
          </span>
          <div className="relative">
            <select
              aria-label="Target language"
              value={targetLanguage}
              onChange={(e) => onChangeTargetLanguage(e.target.value as TargetLanguage)}
              className="appearance-none rounded-md border border-editorial-border bg-editorial-surface py-1 pl-2.5 pr-7 text-xs font-medium text-editorial-ink focus:border-editorial-slate focus:outline-none dark:border-editorial-darkBorder dark:bg-editorial-darkBg dark:text-editorial-darkText"
            >
              {TARGET_LANGUAGES.map((lang) => (
                <option key={lang.value} value={lang.value}>
                  {lang.label}
                </option>
              ))}
            </select>
            <ChevronDownIcon className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-editorial-muted" />
          </div>

          {result && (
            <span className="font-mono text-[11px] text-editorial-muted dark:text-editorial-darkMuted">
              {LANGUAGE_LABELS[result.sourceLanguage]} → {LANGUAGE_LABELS[result.targetLanguage]}
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={!result?.translatedCode}
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-md border border-editorial-border bg-editorial-surface px-2.5 py-1 text-xs font-medium text-editorial-ink hover:bg-editorial-stone disabled:cursor-not-allowed disabled:opacity-40 dark:border-editorial-darkBorder dark:bg-editorial-darkSurface dark:text-editorial-darkText dark:hover:bg-editorial-darkElevated"
        >
          {copied ? (
            <>
              <CheckIcon className="h-3.5 w-3.5 text-accent-sageText dark:text-emerald-400" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <CopyIcon className="h-3.5 w-3.5" />
              <span>Copy Code</span>
            </>
          )}
        </button>
      </div>

      {/* Body */}
      {!result ? (
        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
          <div className="max-w-sm space-y-2">
            <p className="text-sm font-semibold text-editorial-ink dark:text-editorial-darkText">
              Cross-Language Translation
            </p>
            <p className="text-xs leading-relaxed text-editorial-muted dark:text-editorial-darkMuted">
              {hasSourceCode
                ? 'Choose a target language above or click "Translate Code" in the editor bar to convert your code.'
                : 'Paste code into the editor, select a target language (including C, C++, Python, JS, TS, Go, Rust, Java, or C#), and click "Translate Code".'}
            </p>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* Secondary Read-Only Syntax-Highlighted Editor */}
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

          {/* Idiomatic Translation Notes */}
          <div className="border-t border-editorial-border bg-editorial-paper p-4 dark:border-editorial-darkBorder dark:bg-editorial-darkBg">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-editorial-muted dark:text-editorial-darkMuted">
              Idiomatic Translation Notes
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
        </div>
      )}
    </div>
  );
};

