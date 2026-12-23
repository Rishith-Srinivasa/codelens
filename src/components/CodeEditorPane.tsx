import React, { useMemo, useRef, useState } from 'react';
import { readAndValidateCodeFile } from '../data/languages';
import { TOKEN_CLASS_MAP, tokenizeLine } from '../services/syntaxHighlighter';
import type { AnalysisMode, DiagnosticItem } from '../types/codelens';
import {
  AlertIcon,
  ShieldAuditIcon,
  SparkFlowIcon,
  SpinnerIcon,
  StopIcon,
  TranslateIcon,
  TrashIcon,
  UploadIcon,
} from './Icons';
import { LanguageCombobox } from './LanguageCombobox';

interface CodeEditorPaneProps {
  code: string;
  onChangeCode: (next: string) => void;
  sourceLanguageId: string;
  customSourceLanguage: string;
  detectedLanguageLabel?: string;
  onChangeSourceLanguage: (id: string) => void;
  onChangeCustomSourceLanguage: (custom: string) => void;
  activeMode: AnalysisMode;
  onRunMode: (mode: AnalysisMode) => void;
  onCancel: () => void;
  isAnalyzing: boolean;
  canRun: boolean;
  onOpenSettings: () => void;
  activeHighlightRange: { start: number; end: number; tone: 'sand' | 'sage' } | null;
  diagnostics: DiagnosticItem[];
  onSelectDiagnosticLine?: (line: number) => void;
  highlightLanguageHint: string;
}

export const CodeEditorPane: React.FC<CodeEditorPaneProps> = ({
  code,
  onChangeCode,
  sourceLanguageId,
  customSourceLanguage,
  detectedLanguageLabel,
  onChangeSourceLanguage,
  onChangeCustomSourceLanguage,
  activeMode,
  onRunMode,
  onCancel,
  isAnalyzing,
  canRun,
  onOpenSettings,
  activeHighlightRange,
  diagnostics,
  onSelectDiagnosticLine,
  highlightLanguageHint,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const highlightRef = useRef<HTMLDivElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [fileWarning, setFileWarning] = useState<string | null>(null);

  const normalizedLines = useMemo(
    () => (code ? code.replace(/\r\n/g, '\n').split('\n') : ['']),
    [code]
  );

  const diagnosticsByLine = useMemo(() => {
    const map = new Map<number, DiagnosticItem[]>();
    if (activeMode !== 'audit') return map;
    for (const d of diagnostics) {
      if (d.applied) continue;
      for (let ln = d.lineStart; ln <= d.lineEnd; ln++) {
        const list = map.get(ln) ?? [];
        list.push(d);
        map.set(ln, list);
      }
    }
    return map;
  }, [diagnostics, activeMode]);

  const handleScroll = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    if (highlightRef.current) {
      highlightRef.current.scrollTop = ta.scrollTop;
      highlightRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const next = code.slice(0, start) + '    ' + code.slice(end);
      onChangeCode(next);
      requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.selectionStart = start + 4;
          textareaRef.current.selectionEnd = start + 4;
        }
      });
    }
  };

  const ingestFile = async (file: File) => {
    setFileError(null);
    setFileWarning(null);
    const result = await readAndValidateCodeFile(file);
    if (!result.ok) {
      setFileError(result.error ?? 'Could not read file.');
      return;
    }
    if (result.warning) {
      setFileWarning(result.warning);
    }
    onChangeCode(result.content ?? '');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void ingestFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    void ingestFile(file);
  };

  const hasCode = code.trim().length > 0;
  const runDisabled = !hasCode || !canRun || isAnalyzing;

  return (
    <section
      aria-label="Source code editor"
      className={`flex h-full flex-col rounded-lg border bg-editorial-surface shadow-flat transition-colors dark:bg-editorial-darkSurface ${
        isDragging
          ? 'border-editorial-ink ring-2 ring-editorial-slate/20 dark:border-editorial-darkText'
          : 'border-editorial-border dark:border-editorial-darkBorder'
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDragging) setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={handleDrop}
    >
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-editorial-border px-4 py-2.5 dark:border-editorial-darkBorder">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-editorial-muted dark:text-editorial-darkMuted">
            Source
          </span>
          <LanguageCombobox
            label="Source language"
            value={sourceLanguageId}
            customValue={customSourceLanguage}
            allowAuto
            onChange={onChangeSourceLanguage}
            onChangeCustom={onChangeCustomSourceLanguage}
          />
          {sourceLanguageId === 'auto' && detectedLanguageLabel && hasCode && (
            <span className="rounded border border-editorial-border bg-editorial-stone px-2 py-0.5 font-mono text-[11px] font-medium text-editorial-slate dark:border-editorial-darkBorder dark:bg-editorial-darkElevated dark:text-editorial-darkMuted">
              AI detected: {detectedLanguageLabel}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-md border border-editorial-border bg-editorial-surface px-2.5 py-1 text-xs font-medium text-editorial-slate hover:bg-editorial-stone focus:outline-none focus:ring-2 focus:ring-editorial-slate/20 dark:border-editorial-darkBorder dark:bg-editorial-darkSurface dark:text-editorial-darkMuted dark:hover:bg-editorial-darkElevated"
            title="Upload a plain-text source file"
          >
            <UploadIcon className="h-3.5 w-3.5" />
            <span>Open File</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeCode('');
              setFileError(null);
              setFileWarning(null);
            }}
            disabled={!hasCode && !fileError && !fileWarning}
            className="inline-flex items-center gap-1.5 rounded-md border border-editorial-border bg-editorial-surface px-2.5 py-1 text-xs font-medium text-editorial-muted hover:bg-editorial-stone hover:text-editorial-ink disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus:ring-2 focus:ring-editorial-slate/20 dark:border-editorial-darkBorder dark:bg-editorial-darkSurface dark:text-editorial-darkMuted dark:hover:bg-editorial-darkElevated"
            title="Clear editor"
          >
            <TrashIcon className="h-3.5 w-3.5" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* File validation notices */}
      {fileError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-2 border-b border-red-200 bg-accent-terracottaBg px-4 py-2 text-xs text-accent-terracotta dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-300"
        >
          <div className="flex items-start gap-2">
            <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{fileError}</span>
          </div>
          <button
            type="button"
            onClick={() => setFileError(null)}
            className="shrink-0 font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {fileWarning && (
        <div
          role="status"
          className="flex items-start justify-between gap-2 border-b border-amber-200 bg-accent-ochreBg px-4 py-2 text-xs text-accent-ochre dark:border-amber-900/60 dark:bg-amber-950/35 dark:text-amber-300"
        >
          <div className="flex items-start gap-2">
            <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{fileWarning}</span>
          </div>
          <button
            type="button"
            onClick={() => setFileWarning(null)}
            className="shrink-0 font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Editor Surface */}
      <div className="relative flex min-h-[280px] flex-1 overflow-hidden bg-editorial-surface dark:bg-editorial-darkSurface">
        {/* Line Number Gutter */}
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="w-12 shrink-0 select-none overflow-hidden border-r border-editorial-border bg-editorial-paper/60 py-4 text-right font-mono text-[12px] leading-[22px] text-editorial-muted dark:border-editorial-darkBorder dark:bg-editorial-darkBg/60 dark:text-editorial-darkMuted"
        >
          {normalizedLines.map((_, idx) => {
            const lineNum = idx + 1;
            const isHighlighted =
              activeHighlightRange &&
              lineNum >= activeHighlightRange.start &&
              lineNum <= activeHighlightRange.end;
            const lineDiagnostics = diagnosticsByLine.get(lineNum);
            const topDiag = lineDiagnostics?.[0];

            const gutterHighlightClass = isHighlighted
              ? activeHighlightRange.tone === 'sand'
                ? 'bg-accent-sand/70 text-accent-sandText font-semibold dark:bg-amber-950/60 dark:text-amber-300'
                : 'bg-accent-sage/70 text-accent-sageText font-semibold dark:bg-emerald-950/60 dark:text-emerald-300'
              : '';

            const markerColor =
              topDiag?.severity === 'syntax'
                ? 'bg-accent-terracotta'
                : topDiag?.severity === 'logic'
                  ? 'bg-accent-ochre'
                  : 'bg-accent-olive';

            return (
              <div
                key={lineNum}
                onClick={() => topDiag && onSelectDiagnosticLine?.(lineNum)}
                title={topDiag ? `${topDiag.severity}: ${topDiag.title}` : undefined}
                className={`relative flex h-[22px] items-center justify-end pr-2.5 ${gutterHighlightClass} ${
                  topDiag ? 'cursor-pointer' : ''
                }`}
              >
                {topDiag && <span className={`absolute left-1.5 h-2 w-2 rounded-full ${markerColor}`} />}
                <span>{lineNum}</span>
              </div>
            );
          })}
        </div>

        {/* Syntax Overlay + Editable Textarea */}
        <div className="relative flex-1 overflow-hidden">
          {!hasCode && (
            <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-start justify-start p-4 font-mono text-[13px] leading-[22px] text-editorial-muted/70 dark:text-editorial-darkMuted/60">
              <span>// Paste code in any programming language…</span>
              <span>// Or drag and drop / upload a plain-text file here.</span>
            </div>
          )}

          {/* Syntax-highlighted visual layer */}
          <div
            ref={highlightRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden py-4 font-mono text-[13px] leading-[22px]"
          >
            {normalizedLines.map((line, idx) => {
              const lineNum = idx + 1;
              const isHighlighted =
                activeHighlightRange &&
                lineNum >= activeHighlightRange.start &&
                lineNum <= activeHighlightRange.end;
              const lineDiagnostics = diagnosticsByLine.get(lineNum);
              const hasError = Boolean(lineDiagnostics && lineDiagnostics.length > 0);
              const tokens = tokenizeLine(line, highlightLanguageHint);

              const rowBg = isHighlighted
                ? activeHighlightRange.tone === 'sand'
                  ? 'bg-accent-sand/65 dark:bg-amber-950/45'
                  : 'bg-accent-sage/65 dark:bg-emerald-950/45'
                : hasError
                  ? 'bg-accent-terracottaBg/70 dark:bg-red-950/25'
                  : '';

              return (
                <div key={lineNum} className={`min-h-[22px] whitespace-pre px-4 ${rowBg}`}>
                  {line.length === 0 ? (
                    ' '
                  ) : (
                    <span className={hasError ? 'error-squiggle' : undefined}>
                      {tokens.map((tok, tIdx) => (
                        <span key={tIdx} className={TOKEN_CLASS_MAP[tok.kind]}>
                          {tok.text}
                        </span>
                      ))}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          <textarea
            ref={textareaRef}
            value={code}
            onChange={(e) => {
              onChangeCode(e.target.value);
              if (fileError) setFileError(null);
            }}
            onScroll={handleScroll}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            aria-label="Code editor input"
            className="relative z-10 h-full w-full resize-none overflow-auto whitespace-pre bg-transparent p-4 font-mono text-[13px] leading-[22px] text-transparent caret-editorial-ink focus:outline-none dark:caret-editorial-darkText"
          />
        </div>
      </div>

      {/* Missing API Key Hint */}
      {!canRun && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-200 bg-accent-ochreBg/70 px-4 py-2 text-xs text-accent-ochre dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
          <span>Add an API key and select a model in Settings to run AI analysis.</span>
          <button
            type="button"
            onClick={onOpenSettings}
            className="font-semibold underline underline-offset-2 hover:opacity-80"
          >
            Open Settings
          </button>
        </div>
      )}

      {/* Bottom Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-editorial-border bg-editorial-paper/60 px-4 py-3 dark:border-editorial-darkBorder dark:bg-editorial-darkBg/50">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={runDisabled}
            onClick={() => onRunMode('explain')}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 focus:outline-none focus:ring-2 focus:ring-editorial-slate/30 ${
              activeMode === 'explain'
                ? 'border-editorial-ink bg-editorial-ink text-white dark:border-editorial-darkText dark:bg-editorial-darkText dark:text-editorial-darkBg'
                : 'border-editorial-border bg-editorial-surface text-editorial-ink hover:bg-editorial-stone dark:border-editorial-darkBorder dark:bg-editorial-darkSurface dark:text-editorial-darkText dark:hover:bg-editorial-darkElevated'
            }`}
          >
            {isAnalyzing && activeMode === 'explain' ? (
              <SpinnerIcon className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <SparkFlowIcon className="h-3.5 w-3.5" />
            )}
            <span>Explain &amp; Visualize</span>
          </button>

          <button
            type="button"
            disabled={runDisabled}
            onClick={() => onRunMode('audit')}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 focus:outline-none focus:ring-2 focus:ring-editorial-slate/30 ${
              activeMode === 'audit'
                ? 'border-editorial-ink bg-editorial-ink text-white dark:border-editorial-darkText dark:bg-editorial-darkText dark:text-editorial-darkBg'
                : 'border-editorial-border bg-editorial-surface text-editorial-ink hover:bg-editorial-stone dark:border-editorial-darkBorder dark:bg-editorial-darkSurface dark:text-editorial-darkText dark:hover:bg-editorial-darkElevated'
            }`}
          >
            {isAnalyzing && activeMode === 'audit' ? (
              <SpinnerIcon className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ShieldAuditIcon className="h-3.5 w-3.5" />
            )}
            <span>Audit &amp; Fix</span>
          </button>

          <button
            type="button"
            disabled={runDisabled}
            onClick={() => onRunMode('translate')}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 focus:outline-none focus:ring-2 focus:ring-editorial-slate/30 ${
              activeMode === 'translate'
                ? 'border-editorial-ink bg-editorial-ink text-white dark:border-editorial-darkText dark:bg-editorial-darkText dark:text-editorial-darkBg'
                : 'border-editorial-border bg-editorial-surface text-editorial-ink hover:bg-editorial-stone dark:border-editorial-darkBorder dark:bg-editorial-darkSurface dark:text-editorial-darkText dark:hover:bg-editorial-darkElevated'
            }`}
          >
            {isAnalyzing && activeMode === 'translate' ? (
              <SpinnerIcon className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <TranslateIcon className="h-3.5 w-3.5" />
            )}
            <span>Translate</span>
          </button>

          {isAnalyzing && (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-accent-terracottaBg px-2.5 py-1.5 text-xs font-medium text-accent-terracotta hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-red-300 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              <StopIcon className="h-3 w-3" />
              <span>Cancel</span>
            </button>
          )}
        </div>

        <span className="font-mono text-[11px] text-editorial-muted dark:text-editorial-darkMuted">
          {normalizedLines.length} {normalizedLines.length === 1 ? 'line' : 'lines'} · {code.length.toLocaleString()} chars
        </span>
      </div>
    </section>
  );
};
