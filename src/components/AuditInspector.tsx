import React from 'react';
import type {
  AuditResult,
  DiagnosticConfidence,
  DiagnosticItem,
  DiagnosticSeverity,
  ModeState,
} from '../types/codelens';
import {
  AlertIcon,
  CheckIcon,
  InfoIcon,
  SpinnerIcon,
  UndoIcon,
  WrenchIcon,
} from './Icons';

interface AuditInspectorProps {
  state: ModeState<AuditResult>;
  isLoading: boolean;
  canRun: boolean;
  hasCode: boolean;
  undoCount: number;
  onUndo: () => void;
  onApplyFix: (diagnostic: DiagnosticItem) => void;
  onFocusRange: (start: number, end: number) => void;
  onRun: () => void;
  onOpenSettings: () => void;
}

const SEVERITY_STYLE: Record<DiagnosticSeverity, string> = {
  syntax:
    'border-red-200 bg-accent-terracottaBg text-accent-terracotta dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300',
  logic:
    'border-amber-200 bg-accent-ochreBg text-accent-ochre dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300',
  performance:
    'border-lime-200 bg-accent-oliveBg text-accent-olive dark:border-lime-900/60 dark:bg-lime-950/40 dark:text-lime-300',
};

const SEVERITY_LABEL: Record<DiagnosticSeverity, string> = {
  syntax: 'Syntax',
  logic: 'Logic',
  performance: 'Performance',
};

const CONFIDENCE_LABEL: Record<DiagnosticConfidence, string> = {
  high: 'High confidence',
  medium: 'Medium confidence',
  low: 'Low confidence',
};

export const AuditInspector: React.FC<AuditInspectorProps> = ({
  state,
  isLoading,
  canRun,
  hasCode,
  undoCount,
  onUndo,
  onApplyFix,
  onFocusRange,
  onRun,
  onOpenSettings,
}) => {
  if (isLoading) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
        <SpinnerIcon className="h-6 w-6 animate-spin text-editorial-slate dark:text-editorial-darkMuted" />
        <div className="space-y-1">
          <p className="text-sm font-semibold text-editorial-ink dark:text-editorial-darkText">
            Reviewing code for real, verifiable issues…
          </p>
          <p className="text-xs text-editorial-muted dark:text-editorial-darkMuted">
            Waiting for your configured AI model response.
          </p>
        </div>
      </div>
    );
  }

  if (state.error) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8">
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
    );
  }

  const result = state.result;
  if (!result) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <div className="max-w-sm space-y-2">
          <p className="text-sm font-semibold text-editorial-ink dark:text-editorial-darkText">
            Audit &amp; Fix (AI Review)
          </p>
          <p className="text-xs leading-relaxed text-editorial-muted dark:text-editorial-darkMuted">
            {!canRun
              ? 'Configure an API key and model in Settings, then paste code and click Audit & Fix.'
              : 'Paste or upload code and click Audit & Fix for a conservative AI review. Correct code returns zero diagnostics.'}
          </p>
        </div>
      </div>
    );
  }

  const remaining = result.diagnostics.filter((d) => !d.applied).length;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Stale Banner */}
      {state.stale && (
        <div className="flex items-center justify-between gap-2 border-b border-amber-200 bg-accent-ochreBg px-4 py-2 text-xs text-accent-ochre dark:border-amber-900/60 dark:bg-amber-950/35 dark:text-amber-300">
          <span>Input, language, or model changed — this audit may be outdated.</span>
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

      {/* Audit Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-editorial-border bg-editorial-paper/60 px-4 py-2.5 dark:border-editorial-darkBorder dark:bg-editorial-darkBg/50">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-editorial-ink dark:text-editorial-darkText">
            {result.detectedLanguage} Review
          </span>
          <span className="rounded border border-editorial-border bg-editorial-surface px-2 py-0.5 font-mono text-[11px] text-editorial-slate dark:border-editorial-darkBorder dark:bg-editorial-darkSurface dark:text-editorial-darkMuted">
            {remaining} open
          </span>
          <span className="inline-flex items-center gap-1 rounded border border-editorial-border bg-editorial-paper px-2 py-0.5 text-[10px] font-medium text-editorial-slate dark:border-editorial-darkBorder dark:bg-editorial-darkBg dark:text-editorial-darkMuted">
            <InfoIcon className="h-3 w-3" />
            <span>AI review — not compiler verification</span>
          </span>
        </div>

        {undoCount > 0 && (
          <button
            type="button"
            onClick={onUndo}
            className="inline-flex items-center gap-1.5 rounded-md border border-editorial-border bg-editorial-surface px-2.5 py-1 text-xs font-medium text-editorial-ink hover:bg-editorial-stone focus:outline-none focus:ring-2 focus:ring-editorial-slate/20 dark:border-editorial-darkBorder dark:bg-editorial-darkSurface dark:text-editorial-darkText dark:hover:bg-editorial-darkElevated"
          >
            <UndoIcon className="h-3.5 w-3.5" />
            <span>Undo fix ({undoCount})</span>
          </button>
        )}
      </div>

      {/* Diagnostic Cards */}
      <div className="flex-1 space-y-3.5 overflow-y-auto p-4">
        <p className="text-xs leading-relaxed text-editorial-slate dark:text-editorial-darkMuted">
          {result.healthSummary}
        </p>

        {result.uncertaintyNote && (
          <div className="flex items-start gap-2 rounded-md border border-editorial-border bg-editorial-paper px-3 py-2.5 text-xs text-editorial-slate dark:border-editorial-darkBorder dark:bg-editorial-darkBg dark:text-editorial-darkMuted">
            <InfoIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              <strong className="font-semibold text-editorial-ink dark:text-editorial-darkText">
                Uncertainty:{' '}
              </strong>
              {result.uncertaintyNote}
            </span>
          </div>
        )}

        {result.diagnostics.length === 0 ? (
          <div className="rounded-md border border-emerald-200 bg-accent-sage/45 p-5 dark:border-emerald-900/60 dark:bg-emerald-950/30">
            <div className="flex items-center gap-2 text-accent-sageText dark:text-emerald-300">
              <CheckIcon className="h-4 w-4" />
              <h3 className="text-xs font-semibold">No verifiable problems reported</h3>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-editorial-slate dark:text-editorial-darkMuted">
              This is an AI review, not a compiler or runtime guarantee. Always verify with your
              language’s compiler, type checker, and test suite.
            </p>
          </div>
        ) : (
          result.diagnostics.map((diag) => {
            const canApply = !diag.applied && diag.snippetMatches !== false && !state.stale;

            return (
              <article
                key={diag.id}
                className={`rounded-md border p-4 transition-colors ${
                  diag.applied
                    ? 'border-editorial-border bg-editorial-paper/70 opacity-75 dark:border-editorial-darkBorder dark:bg-editorial-darkBg/60'
                    : 'border-editorial-border bg-editorial-surface dark:border-editorial-darkBorder dark:bg-editorial-darkSurface'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                        SEVERITY_STYLE[diag.severity]
                      }`}
                    >
                      {SEVERITY_LABEL[diag.severity]}
                    </span>
                    <span className="rounded border border-editorial-border bg-editorial-paper px-2 py-0.5 text-[10px] font-medium text-editorial-slate dark:border-editorial-darkBorder dark:bg-editorial-darkBg dark:text-editorial-darkMuted">
                      {CONFIDENCE_LABEL[diag.confidence]}
                    </span>
                    <h3 className="text-xs font-semibold text-editorial-ink dark:text-editorial-darkText">
                      {diag.title}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => onFocusRange(diag.lineStart, diag.lineEnd)}
                    className="rounded border border-editorial-border bg-editorial-paper px-2 py-0.5 font-mono text-[11px] text-editorial-slate hover:bg-editorial-stone focus:outline-none focus:ring-2 focus:ring-editorial-slate/20 dark:border-editorial-darkBorder dark:bg-editorial-darkBg dark:text-editorial-darkMuted dark:hover:bg-editorial-darkElevated"
                  >
                    Line {diag.lineStart}
                    {diag.lineEnd !== diag.lineStart ? `–${diag.lineEnd}` : ''}
                  </button>
                </div>

                {/* Cause */}
                <div className="mt-3">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-editorial-muted dark:text-editorial-darkMuted">
                    Cause
                  </span>
                  <p className="mt-1 text-xs leading-relaxed text-editorial-ink dark:text-editorial-darkText">
                    {diag.cause}
                  </p>
                </div>

                {/* Snippet Diff */}
                <div className="mt-3 space-y-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-editorial-muted dark:text-editorial-darkMuted">
                    Suggested Replacement
                  </span>
                  <div className="overflow-x-auto rounded border border-editorial-border font-mono text-[12px] dark:border-editorial-darkBorder">
                    <div className="border-b border-editorial-border bg-accent-terracottaBg/70 px-3 py-1.5 text-accent-terracotta dark:border-editorial-darkBorder dark:bg-red-950/35 dark:text-red-300">
                      <span className="mr-2 select-none font-bold">-</span>
                      <span className="whitespace-pre">{diag.originalSnippet}</span>
                    </div>
                    <div className="bg-accent-sage/55 px-3 py-1.5 text-accent-sageText dark:bg-emerald-950/35 dark:text-emerald-300">
                      <span className="mr-2 select-none font-bold">+</span>
                      <span className="whitespace-pre">{diag.replacement}</span>
                    </div>
                  </div>
                </div>

                {/* Explanation */}
                <p className="mt-3 text-xs leading-relaxed text-editorial-slate dark:text-editorial-darkMuted">
                  {diag.explanation}
                </p>

                {/* Mismatch notice */}
                {!diag.applied && diag.snippetMatches === false && (
                  <div className="mt-3 flex items-start gap-2 rounded border border-amber-200 bg-accent-ochreBg/70 px-3 py-2 text-[11px] text-accent-ochre dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
                    <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      The quoted snippet does not match lines {diag.lineStart}–{diag.lineEnd}{' '}
                      verbatim in the editor. Apply is disabled so your code is never corrupted.
                    </span>
                  </div>
                )}

                {/* Action Footer */}
                <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                  {diag.applied ? (
                    <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-accent-sage/60 px-2.5 py-1 text-xs font-medium text-accent-sageText dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
                      <CheckIcon className="h-3.5 w-3.5" />
                      <span>Applied</span>
                    </span>
                  ) : canApply ? (
                    <button
                      type="button"
                      onClick={() => onApplyFix(diag)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-editorial-ink px-3 py-1.5 text-xs font-medium text-white hover:bg-editorial-slate focus:outline-none focus:ring-2 focus:ring-editorial-slate/30 dark:bg-editorial-darkText dark:text-editorial-darkBg dark:hover:bg-slate-300"
                    >
                      <WrenchIcon className="h-3.5 w-3.5" />
                      <span>Apply fix</span>
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
};
