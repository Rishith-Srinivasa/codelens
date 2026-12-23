import React from 'react';
import { LANGUAGE_LABELS, type ExplainResult, type FlowNode } from '../types/codelens';
import {
  PauseIcon,
  PlayIcon,
  StepBackIcon,
  StepForwardIcon,
} from './Icons';

interface ExplainInspectorProps {
  result: ExplainResult | null;
  activeStepIndex: number;
  onSelectStep: (idx: number) => void;
  isAutoPlaying: boolean;
  onToggleAutoPlay: () => void;
}

const NODE_KIND_LABEL: Record<FlowNode['kind'], string> = {
  start: 'START',
  process: 'OP',
  condition: 'BRANCH',
  loop: 'LOOP',
  call: 'FUNC',
  return: 'OUT',
  end: 'END',
};

export const ExplainInspector: React.FC<ExplainInspectorProps> = ({
  result,
  activeStepIndex,
  onSelectStep,
  isAutoPlaying,
  onToggleAutoPlay,
}) => {
  if (!result) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center">
        <div className="max-w-sm space-y-2">
          <p className="text-sm font-semibold text-editorial-ink dark:text-editorial-darkText">
            Step-by-Step Execution &amp; Logic Flow
          </p>
          <p className="text-xs leading-relaxed text-editorial-muted dark:text-editorial-darkMuted">
            Paste code into the editor and select{' '}
            <span className="font-medium text-editorial-ink dark:text-editorial-darkText">
              Explain &amp; Visualize
            </span>{' '}
            to generate a synchronized execution trace, control-flow diagram, and live variable
            memory table.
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
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Playback Controls Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-editorial-border bg-editorial-paper/60 px-4 py-2.5 dark:border-editorial-darkBorder dark:bg-editorial-darkBg/50">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={activeStepIndex <= 0}
            onClick={() => onSelectStep(Math.max(0, activeStepIndex - 1))}
            className="inline-flex items-center gap-1 rounded-md border border-editorial-border bg-editorial-surface px-2.5 py-1 text-xs font-medium text-editorial-ink hover:bg-editorial-stone disabled:cursor-not-allowed disabled:opacity-40 dark:border-editorial-darkBorder dark:bg-editorial-darkSurface dark:text-editorial-darkText dark:hover:bg-editorial-darkElevated"
          >
            <StepBackIcon className="h-3.5 w-3.5" />
            <span>Previous Step</span>
          </button>

          <button
            type="button"
            disabled={activeStepIndex >= totalSteps - 1}
            onClick={() => onSelectStep(Math.min(totalSteps - 1, activeStepIndex + 1))}
            className="inline-flex items-center gap-1 rounded-md border border-editorial-border bg-editorial-surface px-2.5 py-1 text-xs font-medium text-editorial-ink hover:bg-editorial-stone disabled:cursor-not-allowed disabled:opacity-40 dark:border-editorial-darkBorder dark:bg-editorial-darkSurface dark:text-editorial-darkText dark:hover:bg-editorial-darkElevated"
          >
            <span>Next Step</span>
            <StepForwardIcon className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            disabled={totalSteps <= 1}
            onClick={onToggleAutoPlay}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-40 ${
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
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-editorial-ink dark:text-editorial-darkText">
              {LANGUAGE_LABELS[result.detectedLanguage]} Execution Summary
            </span>
            <span className="rounded border border-editorial-border bg-editorial-surface px-2 py-0.5 font-mono text-[11px] text-editorial-slate dark:border-editorial-darkBorder dark:bg-editorial-darkSurface dark:text-editorial-darkMuted">
              {result.complexityNote}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-editorial-muted dark:text-editorial-darkMuted">
            {result.overview}
          </p>
        </div>

        {/* Visual Diagrams Grid: Control Flow Tree + Variable State Table */}
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {/* Control Flow / Logic Tree */}
          <div className="rounded-md border border-editorial-border bg-editorial-surface p-3.5 dark:border-editorial-darkBorder dark:bg-editorial-darkSurface">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-editorial-muted dark:text-editorial-darkMuted">
                Control Flow / Logic Tree
              </h3>
              <span className="font-mono text-[10px] text-editorial-muted dark:text-editorial-darkMuted">
                Click node to jump
              </span>
            </div>

            <div className="flex flex-col items-center">
              {result.flowNodes.map((node, index) => {
                const isActive = currentStep?.activeNodeId === node.id;
                const isClickable = steps.some((s) => s.activeNodeId === node.id);

                const kindStyle =
                  node.kind === 'condition'
                    ? 'border-amber-300 bg-accent-sand/40 dark:border-amber-800 dark:bg-amber-950/30'
                    : node.kind === 'loop'
                      ? 'border-emerald-300 bg-accent-sage/40 dark:border-emerald-800 dark:bg-emerald-950/30'
                      : node.kind === 'start' || node.kind === 'end'
                        ? 'border-editorial-border bg-editorial-stone/80 dark:border-editorial-darkBorder dark:bg-editorial-darkElevated'
                        : 'border-editorial-border bg-editorial-paper dark:border-editorial-darkBorder dark:bg-editorial-darkBg';

                return (
                  <React.Fragment key={node.id}>
                    <button
                      type="button"
                      disabled={!isClickable}
                      onClick={() => handleNodeClick(node)}
                      className={`group relative w-full max-w-[300px] rounded-md border px-3 py-2 text-left transition-colors ${kindStyle} ${
                        isActive
                          ? 'ring-2 ring-editorial-ink ring-offset-1 dark:ring-editorial-darkText dark:ring-offset-editorial-darkSurface'
                          : ''
                      } ${isClickable ? 'cursor-pointer hover:border-editorial-slate' : 'cursor-default'}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded bg-editorial-surface px-1.5 py-0.5 font-mono text-[10px] font-semibold text-editorial-slate border border-editorial-border dark:bg-editorial-darkSurface dark:border-editorial-darkBorder dark:text-editorial-darkMuted">
                          {NODE_KIND_LABEL[node.kind]}
                        </span>
                        <span className="font-mono text-[10px] text-editorial-muted dark:text-editorial-darkMuted">
                          L{node.lineRange[0]}
                          {node.lineRange[1] !== node.lineRange[0] ? `-${node.lineRange[1]}` : ''}
                        </span>
                      </div>
                      <p className="mt-1 truncate font-mono text-[11px] font-medium text-editorial-ink dark:text-editorial-darkText">
                        {node.label}
                      </p>
                      {node.branchLabel && (
                        <span className="mt-1 inline-block text-[10px] text-editorial-muted dark:text-editorial-darkMuted">
                          ↳ {node.branchLabel}
                        </span>
                      )}
                    </button>

                    {index < result.flowNodes.length - 1 && (
                      <svg
                        width="20"
                        height="22"
                        viewBox="0 0 20 22"
                        className="my-0.5 text-editorial-muted dark:text-editorial-darkMuted"
                        aria-hidden="true"
                      >
                        <line
                          x1="10"
                          y1="0"
                          x2="10"
                          y2="16"
                          stroke="currentColor"
                          strokeWidth="1.5"
                        />
                        <path
                          d="M6 12l4 5 4-5"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </div>

          {/* Live Variable State Table */}
          <div className="rounded-md border border-editorial-border bg-editorial-surface p-3.5 dark:border-editorial-darkBorder dark:bg-editorial-darkSurface">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-editorial-muted dark:text-editorial-darkMuted">
                Variable State Inspector
              </h3>
              {currentStep && (
                <span className="font-mono text-[10px] text-editorial-muted dark:text-editorial-darkMuted">
                  At Step {currentStep.stepNumber}
                </span>
              )}
            </div>

            {!currentStep || currentStep.variables.length === 0 ? (
              <div className="rounded border border-dashed border-editorial-border bg-editorial-paper/50 p-4 text-center text-xs text-editorial-muted dark:border-editorial-darkBorder dark:bg-editorial-darkBg/40 dark:text-editorial-darkMuted">
                No variables initialized at this step yet.
              </div>
            ) : (
              <div className="overflow-x-auto rounded border border-editorial-border dark:border-editorial-darkBorder">
                <table className="w-full border-collapse text-left font-mono text-xs">
                  <thead>
                    <tr className="border-b border-editorial-border bg-editorial-paper text-[11px] uppercase text-editorial-muted dark:border-editorial-darkBorder dark:bg-editorial-darkBg dark:text-editorial-darkMuted">
                      <th className="px-3 py-2 font-semibold">Variable</th>
                      <th className="px-3 py-2 font-semibold">Type</th>
                      <th className="px-3 py-2 font-semibold">Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {currentStep.variables.map((v) => (
                      <tr
                        key={v.name}
                        className={`border-b border-editorial-border last:border-b-0 dark:border-editorial-darkBorder ${
                          v.changed
                            ? 'bg-accent-sage/50 dark:bg-emerald-950/35'
                            : 'bg-editorial-surface dark:bg-editorial-darkSurface'
                        }`}
                      >
                        <td className="px-3 py-2 font-medium text-editorial-ink dark:text-editorial-darkText">
                          {v.name}
                          {v.changed && (
                            <span className="ml-1.5 rounded bg-accent-sage px-1 py-0.5 text-[9px] font-semibold uppercase text-accent-sageText dark:bg-emerald-900 dark:text-emerald-200">
                              mutated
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
        </div>

        {/* Interactive Synchronized Walkthrough Cards */}
        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-editorial-muted dark:text-editorial-darkMuted">
            Execution Walkthrough
          </h3>
          {steps.map((step, idx) => {
            const isSelected = idx === activeStepIndex;
            const toneBadge =
              step.highlightTone === 'sand'
                ? 'bg-accent-sand text-accent-sandText dark:bg-amber-950 dark:text-amber-200'
                : 'bg-accent-sage text-accent-sageText dark:bg-emerald-950 dark:text-emerald-200';

            return (
              <button
                key={step.stepNumber}
                type="button"
                onClick={() => onSelectStep(idx)}
                className={`w-full rounded-md border p-3.5 text-left transition-colors ${
                  isSelected
                    ? 'border-editorial-ink bg-editorial-paper shadow-flat dark:border-editorial-darkText dark:bg-editorial-darkElevated'
                    : 'border-editorial-border bg-editorial-surface hover:border-editorial-slate dark:border-editorial-darkBorder dark:bg-editorial-darkSurface dark:hover:border-slate-600'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded px-2 py-0.5 font-mono text-[11px] font-semibold ${toneBadge}`}
                    >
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

