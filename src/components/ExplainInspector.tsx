import React from 'react';
import type { ExplainResult, FlowNode, ModeState } from '../types/codelens';
import { FlowGraphSvg } from './FlowGraphSvg';
import {
  AlertIcon,
  InfoIcon,
  PauseIcon,
  PlayIcon,
  SpinnerIcon,
  StepBackIcon,
  StepForwardIcon,
} from './Icons';

interface ExplainInspectorProps {
  state: ModeState<ExplainResult>;
  isLoading: boolean;
  canRun: boolean;
  hasCode: boolean;
  activeStepIndex: number;
  onSelectStep: (idx: number) => void;
  onSelectLineRange: (start: number, end: number) => void;
  isAutoPlaying: boolean;
  onToggleAutoPlay: () => void;
  onRun: () => void;
  onOpenSettings: () => void;
}

export const ExplainInspector: React.FC<ExplainInspectorProps> = ({
  state,
  isLoading,
  canRun,
  hasCode,
  activeStepIndex,
  onSelectStep,
  onSelectLineRange,
  isAutoPlaying,
  onToggleAutoPlay,
  onRun,
  onOpenSettings,
}) => {
  if (isLoading) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
        <SpinnerIcon className="h-6 w-6 animate-spin text-editorial-slate dark:text-editorial-darkMuted" />
        <div className="space-y-1">
          <p className="text-sm font-semibold text-editorial-ink dark:text-editorial-darkText">
            Generating explanation &amp; control-flow graph…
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
            Explain &amp; Visualize
          </p>
          <p className="text-xs leading-relaxed text-editorial-muted dark:text-editorial-darkMuted">
            {!canRun
              ? 'Configure an API key and model in Settings, then paste code and run Explain & Visualize.'
              : 'Paste or upload code and click Explain & Visualize to generate an overview, complexity note, interactive SVG flow graph, and illustrative step trace.'}
          </p>
        </div>
      </div>
    );
  }

  const steps = result.steps;
  const currentStep = steps[activeStepIndex] ?? steps[0];
  const totalSteps = steps.length;

  const handleNodeClick = (node: FlowNode) => {
    const idx = steps.findIndex((s) => s.activeNodeId === node.id);
    if (idx !== -1) {
      onSelectStep(idx);
    } else {
      onSelectLineRange(node.lineStart, node.lineEnd);
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Stale Banner */}
      {state.stale && (
        <div className="flex items-center justify-between gap-2 border-b border-amber-200 bg-accent-ochreBg px-4 py-2 text-xs text-accent-ochre dark:border-amber-900/60 dark:bg-amber-950/35 dark:text-amber-300">
          <span>Input, language, or model changed — this explanation may be outdated.</span>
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

      {/* Playback Controls Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-editorial-border bg-editorial-paper/60 px-4 py-2.5 dark:border-editorial-darkBorder dark:bg-editorial-darkBg/50">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={activeStepIndex <= 0}
            onClick={() => onSelectStep(Math.max(0, activeStepIndex - 1))}
            className="inline-flex items-center gap-1 rounded-md border border-editorial-border bg-editorial-surface px-2.5 py-1 text-xs font-medium text-editorial-ink hover:bg-editorial-stone disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus:ring-2 focus:ring-editorial-slate/20 dark:border-editorial-darkBorder dark:bg-editorial-darkSurface dark:text-editorial-darkText dark:hover:bg-editorial-darkElevated"
          >
            <StepBackIcon className="h-3.5 w-3.5" />
            <span>Prev</span>
          </button>

          <button
            type="button"
            disabled={activeStepIndex >= totalSteps - 1}
            onClick={() => onSelectStep(Math.min(totalSteps - 1, activeStepIndex + 1))}
            className="inline-flex items-center gap-1 rounded-md border border-editorial-border bg-editorial-surface px-2.5 py-1 text-xs font-medium text-editorial-ink hover:bg-editorial-stone disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus:ring-2 focus:ring-editorial-slate/20 dark:border-editorial-darkBorder dark:bg-editorial-darkSurface dark:text-editorial-darkText dark:hover:bg-editorial-darkElevated"
          >
            <span>Next</span>
            <StepForwardIcon className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            disabled={totalSteps <= 1}
            onClick={onToggleAutoPlay}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-40 focus:outline-none focus:ring-2 focus:ring-editorial-slate/20 ${
              isAutoPlaying
                ? 'border-editorial-ink bg-editorial-ink text-white dark:border-editorial-darkText dark:bg-editorial-darkText dark:text-editorial-darkBg'
                : 'border-editorial-border bg-editorial-surface text-editorial-slate hover:bg-editorial-stone dark:border-editorial-darkBorder dark:bg-editorial-darkSurface dark:text-editorial-darkText dark:hover:bg-editorial-darkElevated'
            }`}
          >
            {isAutoPlaying ? (
              <>
                <PauseIcon className="h-3.5 w-3.5" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <PlayIcon className="h-3.5 w-3.5" />
                <span>Auto-Play</span>
              </>
            )}
          </button>
        </div>

        <span className="font-mono text-[11px] font-medium text-editorial-muted dark:text-editorial-darkMuted">
          Step {totalSteps > 0 ? activeStepIndex + 1 : 0} / {totalSteps}
        </span>
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {/* Overview Banner */}
        <div className="rounded-md border border-editorial-border bg-editorial-paper p-3.5 dark:border-editorial-darkBorder dark:bg-editorial-darkBg">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-editorial-ink dark:text-editorial-darkText">
              {result.detectedLanguage} Overview
            </span>
            <span className="rounded border border-editorial-border bg-editorial-surface px-2 py-0.5 font-mono text-[11px] text-editorial-slate dark:border-editorial-darkBorder dark:bg-editorial-darkSurface dark:text-editorial-darkMuted">
              {result.complexity}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-editorial-slate dark:text-editorial-darkMuted">
            {result.overview}
          </p>
        </div>

        {/* SVG Control Flow Graph */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-editorial-muted dark:text-editorial-darkMuted">
              Control-Flow Graph
            </h3>
            <span className="font-mono text-[10px] text-editorial-muted dark:text-editorial-darkMuted">
              Click any node to highlight lines
            </span>
          </div>
          <FlowGraphSvg
            graph={result.flowGraph}
            activeNodeId={currentStep?.activeNodeId}
            onSelectNode={handleNodeClick}
          />
        </div>

        {/* Illustrative Variable Trace Table */}
        <div className="rounded-md border border-editorial-border bg-editorial-surface p-3.5 dark:border-editorial-darkBorder dark:bg-editorial-darkSurface">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-editorial-muted dark:text-editorial-darkMuted">
              Illustrative Trace — Variables
            </h3>
            <span className="inline-flex items-center gap-1 rounded border border-editorial-border bg-editorial-paper px-2 py-0.5 text-[10px] font-medium text-editorial-slate dark:border-editorial-darkBorder dark:bg-editorial-darkBg dark:text-editorial-darkMuted">
              <InfoIcon className="h-3 w-3" />
              <span>Illustrative only — not real execution</span>
            </span>
          </div>

          {!currentStep || currentStep.variables.length === 0 ? (
            <div className="rounded border border-dashed border-editorial-border bg-editorial-paper/50 p-3 text-center text-xs text-editorial-muted dark:border-editorial-darkBorder dark:bg-editorial-darkBg/40 dark:text-editorial-darkMuted">
              No variables shown for Step {currentStep?.stepNumber ?? 1}.
            </div>
          ) : (
            <div className="overflow-x-auto rounded border border-editorial-border dark:border-editorial-darkBorder">
              <table className="w-full border-collapse text-left font-mono text-xs">
                <thead>
                  <tr className="border-b border-editorial-border bg-editorial-paper text-[11px] uppercase text-editorial-muted dark:border-editorial-darkBorder dark:bg-editorial-darkBg dark:text-editorial-darkMuted">
                    <th className="px-3 py-2 font-semibold">Name</th>
                    <th className="px-3 py-2 font-semibold">Type</th>
                    <th className="px-3 py-2 font-semibold">Illustrative Value</th>
                  </tr>
                </thead>
                <tbody>
                  {currentStep.variables.map((v, i) => (
                    <tr
                      key={`${v.name}-${i}`}
                      className={`border-b border-editorial-border last:border-b-0 dark:border-editorial-darkBorder ${
                        v.changed
                          ? 'bg-accent-sage/45 dark:bg-emerald-950/35'
                          : 'bg-editorial-surface dark:bg-editorial-darkSurface'
                      }`}
                    >
                      <td className="px-3 py-2 font-medium text-editorial-ink dark:text-editorial-darkText">
                        {v.name}
                        {v.changed && (
                          <span className="ml-1.5 rounded bg-accent-sage px-1 py-0.5 text-[9px] font-semibold uppercase text-accent-sageText dark:bg-emerald-900 dark:text-emerald-200">
                            updated
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-editorial-slate dark:text-editorial-darkMuted">
                        {v.type}
                      </td>
                      <td className="px-3 py-2 text-editorial-ink dark:text-editorial-darkText">
                        {v.value}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Step Walkthrough List */}
        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-editorial-muted dark:text-editorial-darkMuted">
            Execution Steps
          </h3>
          {steps.map((step, idx) => {
            const isSelected = idx === activeStepIndex;
            return (
              <button
                key={`${step.stepNumber}-${idx}`}
                type="button"
                onClick={() => onSelectStep(idx)}
                className={`w-full rounded-md border p-3.5 text-left transition-colors focus:outline-none focus:ring-2 focus:ring-editorial-slate/25 ${
                  isSelected
                    ? 'border-editorial-ink bg-editorial-paper shadow-flat dark:border-editorial-darkText dark:bg-editorial-darkElevated'
                    : 'border-editorial-border bg-editorial-surface hover:border-editorial-slate dark:border-editorial-darkBorder dark:bg-editorial-darkSurface dark:hover:border-slate-600'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-accent-sand px-2 py-0.5 font-mono text-[11px] font-semibold text-accent-sandText dark:bg-amber-950 dark:text-amber-200">
                      Step {step.stepNumber}
                    </span>
                    <span className="text-xs font-semibold text-editorial-ink dark:text-editorial-darkText">
                      {step.title}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-editorial-muted dark:text-editorial-darkMuted">
                    {step.lineStart === step.lineEnd
                      ? `Line ${step.lineStart}`
                      : `Lines ${step.lineStart}–${step.lineEnd}`}
                  </span>
                </div>
                <p className="mt-1.5 text-xs font-medium text-editorial-slate dark:text-editorial-darkText">
                  {step.summary}
                </p>
                {isSelected && (
                  <p className="mt-1.5 border-t border-editorial-border pt-2 text-xs leading-relaxed text-editorial-muted dark:border-editorial-darkBorder dark:text-editorial-darkMuted">
                    {step.detail}
                  </p>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
