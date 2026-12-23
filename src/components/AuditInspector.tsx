import React from 'react';
import {
  LANGUAGE_LABELS,
  type AuditResult,
  type DiagnosticItem,
  type DiagnosticSeverity,
} from '../types/codelens';
import { CheckIcon, WrenchIcon } from './Icons';

interface AuditInspectorProps {
  result: AuditResult | null;
  onApplyFix: (diagnostic: DiagnosticItem) => void;
  onFocusLine: (line: number) => void;
}

const SEVERITY_BADGE: Record<DiagnosticSeverity, string> = {
  'Critical Syntax':
    'border-red-200 bg-accent-terracottaBg text-accent-terracotta dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300',
  'Logic Bug':
    'border-amber-200 bg-accent-ochreBg text-accent-ochre dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300',
  'Performance Warning':
    'border-lime-200 bg-accent-oliveBg text-accent-olive dark:border-lime-900/60 dark:bg-lime-950/40 dark:text-lime-300',
};

export const AuditInspector: React.FC<AuditInspectorProps> = ({
  result,
  onApplyFix,
  onFocusLine,
}) => {
  if (!result) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <div className="max-w-sm space-y-2">
          <p className="text-sm font-semibold text-editorial-ink dark:text-editorial-darkText">
            Static Audit &amp; Diagnostics
          </p>
          <p className="text-xs leading-relaxed text-editorial-muted dark:text-editorial-darkMuted">
            Paste code into the editor and select{' '}
            <span className="font-medium text-editorial-ink dark:text-editorial-darkText">
              Audit &amp; Fix Errors
            </span>{' '}
            to scan for syntax errors, logic bugs, infinite loops, and performance anti-patterns
            with one-click diff patches.
          </p>
        </div>
      </div>
    );
  }

  const remaining = result.diagnostics.filter((d) => !d.applied).length;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Audit Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-editorial-border bg-editorial-paper/60 px-4 py-2.5 dark:border-editorial-darkBorder dark:bg-editorial-darkBg/50">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-editorial-ink dark:text-editorial-darkText">
            {LANGUAGE_LABELS[result.detectedLanguage]} Diagnostics
          </span>
          <span className="rounded border border-editorial-border bg-editorial-surface px-2 py-0.5 font-mono text-[11px] text-editorial-slate dark:border-editorial-darkBorder dark:bg-editorial-darkSurface dark:text-editorial-darkMuted">
            {remaining} open
          </span>
        </div>
        <span className="text-xs text-editorial-muted dark:text-editorial-darkMuted">
          {result.healthSummary}
        </span>
      </div>

      {/* Diagnostic Cards */}
      <div className="flex-1 space-y-3.5 overflow-y-auto p-4">
        {result.diagnostics.length === 0 ? (
          <div className="rounded-md border border-emerald-200 bg-accent-sage/40 p-5 dark:border-emerald-900/60 dark:bg-emerald-950/30">
            <div className="flex items-center gap-2 text-accent-sageText dark:text-emerald-300">
              <CheckIcon className="h-4 w-4" />
              <h3 className="text-xs font-semibold">No Issues Detected</h3>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-editorial-slate dark:text-editorial-darkMuted">
              {result.healthSummary}
            </p>
          </div>
        ) : (
          result.diagnostics.map((diag) => (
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
                      SEVERITY_BADGE[diag.severity]
                    }`}
                  >
                    {diag.severity}
                  </span>
                  <h3 className="text-xs font-semibold text-editorial-ink dark:text-editorial-darkText">
                    {diag.title}
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={() => onFocusLine(diag.lineStart)}
                  className="rounded border border-editorial-border bg-editorial-paper px-2 py-0.5 font-mono text-[11px] text-editorial-slate hover:bg-editorial-stone dark:border-editorial-darkBorder dark:bg-editorial-darkBg dark:text-editorial-darkMuted dark:hover:bg-editorial-darkElevated"
                >
                  Line {diag.lineStart}
                  {diag.lineEnd !== diag.lineStart ? `–${diag.lineEnd}` : ''}
                </button>
              </div>

              {/* Root Cause */}
              <div className="mt-3">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-editorial-muted dark:text-editorial-darkMuted">
                  Root Cause
                </span>
                <p className="mt-1 text-xs leading-relaxed text-editorial-ink dark:text-editorial-darkText">
                  {diag.rootCause}
                </p>
              </div>

              {/* Diff Preview: Before vs After */}
              <div className="mt-3 space-y-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-editorial-muted dark:text-editorial-darkMuted">
                  Suggested Patch
                </span>
                <div className="overflow-hidden rounded border border-editorial-border font-mono text-[12px] dark:border-editorial-darkBorder">
                  <div className="border-b border-editorial-border bg-accent-terracottaBg/70 px-3 py-1.5 text-accent-terracotta dark:border-editorial-darkBorder dark:bg-red-950/35 dark:text-red-300">
                    <span className="mr-2 select-none font-bold">-</span>
                    <span className="whitespace-pre-wrap">{diag.beforeCode}</span>
                  </div>
                  <div className="bg-accent-sage/55 px-3 py-1.5 text-accent-sageText dark:bg-emerald-950/35 dark:text-emerald-300">
                    <span className="mr-2 select-none font-bold">+</span>
                    <span className="whitespace-pre-wrap">{diag.afterCode}</span>
                  </div>
                </div>
              </div>

              {/* Action Footer */}
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="text-[11px] text-editorial-muted dark:text-editorial-darkMuted">
                  {diag.fixDescription}
                </span>
                {diag.applied ? (
                  <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-accent-sage/60 px-2.5 py-1 text-xs font-medium text-accent-sageText dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
                    <CheckIcon className="h-3.5 w-3.5" />
                    <span>Fix Applied</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onApplyFix(diag)}
                    className="inline-flex items-center gap-1.5 rounded-md bg-editorial-ink px-3 py-1.5 text-xs font-medium text-white hover:bg-editorial-slate dark:bg-editorial-darkText dark:text-editorial-darkBg dark:hover:bg-slate-300"
                  >
                    <WrenchIcon className="h-3.5 w-3.5" />
                    <span>Apply Fix to Editor</span>
                  </button>
                )}
              </div>
            </article>
          ))
        )}
      </div>
    </div>
  );
};

