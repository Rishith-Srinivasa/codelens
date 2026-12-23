import React, { useMemo, useRef } from 'react';
import { TOKEN_CLASS_MAP, tokenizeLine } from '../services/syntaxHighlighter';
import {
  LANGUAGE_LABELS,
  SOURCE_LANGUAGES,
  type AnalysisMode,
  type DetectedLanguage,
  type DiagnosticItem,
  type SourceLanguage,
} from '../types/codelens';
import {
  ChevronDownIcon,
  ShieldAuditIcon,
  SparkFlowIcon,
  TranslateIcon,
  TrashIcon,
  UploadIcon,
} from './Icons';

interface CodeEditorPaneProps {
  code: string;
  onChangeCode: (next: string) => void;
  sourceLanguage: SourceLanguage;
  detectedLanguage: DetectedLanguage;
  onChangeLanguage: (lang: SourceLanguage) => void;
  activeMode: AnalysisMode;
  onRunMode: (mode: AnalysisMode) => void;
  isAnalyzing: boolean;
  activeHighlightRange: { start: number; end: number; tone: 'sand' | 'sage' } | null;
  diagnostics: DiagnosticItem[];
  onSelectDiagnosticLine?: (line: number) => void;
}

export const CodeEditorPane: React.FC<CodeEditorPaneProps> = ({
  code,
  onChangeCode,
  sourceLanguage,
  detectedLanguage,
  onChangeLanguage,
  activeMode,
  onRunMode,
  isAnalyzing,
  activeHighlightRange,
  diagnostics,
  onSelectDiagnosticLine,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const highlightRef = useRef<HTMLDivElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const lines = useMemo(() => (code ? code.split('\n') : ['']), [code]);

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
    if (e.key === 'Tab') {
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

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChangeCode(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChangeCode(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const hasCode = code.trim().length > 0;

  return (
    <section
      aria-label="Unified Code Workspace"
      className="flex h-full flex-col rounded-lg border border-editorial-border bg-editorial-surface shadow-flat dark:border-editorial-darkBorder dark:bg-editorial-darkSurface"
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
    >
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-editorial-border px-4 py-2.5 dark:border-editorial-darkBorder">
        <div className="flex items-center gap-2.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-editorial-muted dark:text-editorial-darkMuted">
            Source Editor
          </span>
          <div className="relative">
            <select
              aria-label="Source language"
              value={sourceLanguage}
              onChange={(e) => onChangeLanguage(e.target.value as SourceLanguage)}
              className="appearance-none rounded-md border border-editorial-border bg-editorial-paper py-1 pl-2.5 pr-7 text-xs font-medium text-editorial-ink focus:border-editorial-slate focus:outline-none dark:border-editorial-darkBorder dark:bg-editorial-darkBg dark:text-editorial-darkText"
            >
              {SOURCE_LANGUAGES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
            <ChevronDownIcon className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-editorial-muted" />
          </div>

          {sourceLanguage === 'auto' && hasCode && (
            <span className="rounded border border-editorial-border bg-editorial-stone px-2 py-0.5 font-mono text-[11px] font-medium text-editorial-slate dark:border-editorial-darkBorder dark:bg-editorial-darkElevated dark:text-editorial-darkMuted">
              Detected: {LANGUAGE_LABELS[detectedLanguage]}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".c,.h,.cpp,.hpp,.cc,.py,.js,.jsx,.ts,.tsx,.java,.go,.rs,.sql,.txt"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-md border border-editorial-border bg-editorial-surface px-2.5 py-1 text-xs font-medium text-editorial-slate hover:bg-editorial-stone dark:border-editorial-darkBorder dark:bg-editorial-darkSurface dark:text-editorial-darkMuted dark:hover:bg-editorial-darkElevated"
            title="Load a source file from disk"
          >
            <UploadIcon className="h-3.5 w-3.5" />
            <span>Open File</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeCode('')}
            disabled={!hasCode}
            className="inline-flex items-center gap-1.5 rounded-md border border-editorial-border bg-editorial-surface px-2.5 py-1 text-xs font-medium text-editorial-muted hover:bg-editorial-stone hover:text-editorial-ink disabled:cursor-not-allowed disabled:opacity-40 dark:border-editorial-darkBorder dark:bg-editorial-darkSurface dark:text-editorial-darkMuted dark:hover:bg-editorial-darkElevated"
            title="Clear editor"
          >
            <TrashIcon className="h-3.5 w-3.5" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* Editor Surface */}
      <div className="relative flex min-h-[300px] flex-1 overflow-hidden bg-editorial-surface dark:bg-editorial-darkSurface">
        {/* Line Number Gutter */}
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="w-12 shrink-0 select-none overflow-hidden border-r border-editorial-border bg-editorial-paper/60 py-4 text-right font-mono text-[12px] leading-[22px] text-editorial-muted dark:border-editorial-darkBorder dark:bg-editorial-darkBg/60 dark:text-editorial-darkMuted"
        >
          {lines.map((_, idx) => {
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
              topDiag?.severity === 'Critical Syntax'
                ? 'bg-accent-terracotta'
                : topDiag?.severity === 'Logic Bug'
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
                {topDiag && (
                  <span
                    className={`absolute left-1.5 h-2 w-2 rounded-full ${markerColor}`}
                  />
                )}
                <span>{lineNum}</span>
              </div>
            );
          })}
        </div>

        {/* Syntax Overlay + Transparent Editable Textarea */}
        <div className="relative flex-1 overflow-hidden">
          {!hasCode && (
            <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-start justify-start p-4 font-mono text-[13px] leading-[22px] text-editorial-muted/70 dark:text-editorial-darkMuted/60">
              <span>// Paste or write code in C, C++, Python, JS/TS, Java, Go, Rust, or SQL...</span>
              <span>// Or drag and drop a local file here to inspect, audit, or translate.</span>
            </div>
          )}

          {/* Syntax-highlighted visual layer */}
          <div
            ref={highlightRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden py-4 font-mono text-[13px] leading-[22px]"
          >
            {lines.map((line, idx) => {
              const lineNum = idx + 1;
              const isHighlighted =
                activeHighlightRange &&
                lineNum >= activeHighlightRange.start &&
                lineNum <= activeHighlightRange.end;
              const lineDiagnostics = diagnosticsByLine.get(lineNum);
              const hasError = Boolean(lineDiagnostics && lineDiagnostics.length > 0);
              const tokens = tokenizeLine(line, detectedLanguage);

              const rowBg = isHighlighted
                ? activeHighlightRange.tone === 'sand'
                  ? 'bg-accent-sand/65 dark:bg-amber-950/45'
                  : 'bg-accent-sage/65 dark:bg-emerald-950/45'
                : hasError
                  ? 'bg-accent-terracottaBg/70 dark:bg-red-950/25'
                  : '';

              return (
                <div
                  key={lineNum}
                  className={`min-h-[22px] whitespace-pre px-4 ${rowBg}`}
                >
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

          {/* Interactive transparent textarea */}
          <textarea
            ref={textareaRef}
            value={code}
            onChange={(e) => onChangeCode(e.target.value)}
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

      {/* Bottom Action Bar: 3 Primary Mode Triggers */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-editorial-border bg-editorial-paper/60 px-4 py-3 dark:border-editorial-darkBorder dark:bg-editorial-darkBg/50">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!hasCode || isAnalyzing}
            onClick={() => onRunMode('explain')}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
              activeMode === 'explain'
                ? 'border-editorial-ink bg-editorial-ink text-white dark:border-editorial-darkText dark:bg-editorial-darkText dark:text-editorial-darkBg'
                : 'border-editorial-border bg-editorial-surface text-editorial-ink hover:bg-editorial-stone dark:border-editorial-darkBorder dark:bg-editorial-darkSurface dark:text-editorial-darkText dark:hover:bg-editorial-darkElevated'
            }`}
          >
            <SparkFlowIcon className="h-3.5 w-3.5" />
            <span>Explain &amp; Visualize</span>
          </button>

          <button
            type="button"
            disabled={!hasCode || isAnalyzing}
            onClick={() => onRunMode('audit')}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
              activeMode === 'audit'
                ? 'border-editorial-ink bg-editorial-ink text-white dark:border-editorial-darkText dark:bg-editorial-darkText dark:text-editorial-darkBg'
                : 'border-editorial-border bg-editorial-surface text-editorial-ink hover:bg-editorial-stone dark:border-editorial-darkBorder dark:bg-editorial-darkSurface dark:text-editorial-darkText dark:hover:bg-editorial-darkElevated'
            }`}
          >
            <ShieldAuditIcon className="h-3.5 w-3.5" />
            <span>Audit &amp; Fix Errors</span>
          </button>

          <button
            type="button"
            disabled={!hasCode || isAnalyzing}
            onClick={() => onRunMode('translate')}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
              activeMode === 'translate'
                ? 'border-editorial-ink bg-editorial-ink text-white dark:border-editorial-darkText dark:bg-editorial-darkText dark:text-editorial-darkBg'
                : 'border-editorial-border bg-editorial-surface text-editorial-ink hover:bg-editorial-stone dark:border-editorial-darkBorder dark:bg-editorial-darkSurface dark:text-editorial-darkText dark:hover:bg-editorial-darkElevated'
            }`}
          >
            <TranslateIcon className="h-3.5 w-3.5" />
            <span>Translate Code</span>
          </button>
        </div>

        <span className="font-mono text-[11px] text-editorial-muted dark:text-editorial-darkMuted">
          {lines.length} {lines.length === 1 ? 'line' : 'lines'} · {code.length} chars
        </span>
      </div>
    </section>
  );
};

