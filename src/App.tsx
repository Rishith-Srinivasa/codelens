import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AuditInspector } from './components/AuditInspector';
import { CodeEditorPane } from './components/CodeEditorPane';
import { ExplainInspector } from './components/ExplainInspector';
import {
  CodeLensLogo,
  KeyIcon,
  MoonIcon,
  ShieldAuditIcon,
  SparkFlowIcon,
  SunIcon,
  TranslateIcon,
} from './components/Icons';
import { SettingsModal } from './components/SettingsModal';
import { TranslateInspector } from './components/TranslateInspector';
import { AUTO_LANGUAGE_ID } from './data/languages';
import { analyzeCode } from './services/llmService';
import {
  getEmptyConfig,
  isConfigReady,
  loadSavedProviderConfig,
  PROVIDER_META,
  saveProviderConfig,
} from './services/providers';
import { ProviderError } from './services/providers/errors';
import { applyDiagnosticPatch } from './services/responseParser';
import type {
  AnalysisMode,
  AuditResult,
  DiagnosticItem,
  ExplainResult,
  ModeState,
  ProviderConfig,
  TranslateResult,
} from './types/codelens';

interface AuditUndoSnapshot {
  previousCode: string;
  previousAuditState: ModeState<AuditResult>;
}

const EMPTY_MODE_STATE = <T,>(): ModeState<T> => ({
  result: null,
  stale: false,
  error: null,
});

function markStale<T>(prev: ModeState<T>): ModeState<T> {
  if (!prev.result) return prev;
  return { ...prev, stale: true };
}

export function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('codelens_theme') === 'dark';
    } catch {
      return false;
    }
  });

  const [code, setCode] = useState<string>('');
  const [sourceLanguageId, setSourceLanguageId] = useState<string>(AUTO_LANGUAGE_ID);
  const [customSourceLanguage, setCustomSourceLanguage] = useState<string>('');
  const [targetLanguageId, setTargetLanguageId] = useState<string>('python');
  const [customTargetLanguage, setCustomTargetLanguage] = useState<string>('');

  const [activeMode, setActiveMode] = useState<AnalysisMode>('explain');
  const [loadingMode, setLoadingMode] = useState<AnalysisMode | null>(null);

  const [explainState, setExplainState] = useState<ModeState<ExplainResult>>(EMPTY_MODE_STATE);
  const [auditState, setAuditState] = useState<ModeState<AuditResult>>(EMPTY_MODE_STATE);
  const [translateState, setTranslateState] = useState<ModeState<TranslateResult>>(EMPTY_MODE_STATE);
  const [auditUndoStack, setAuditUndoStack] = useState<AuditUndoSnapshot[]>([]);

  const [activeStepIndex, setActiveStepIndex] = useState<number>(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState<boolean>(false);
  const [focusedRange, setFocusedRange] = useState<{ start: number; end: number } | null>(null);

  const [providerConfig, setProviderConfig] = useState<ProviderConfig>(loadSavedProviderConfig);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);

  const [splitPercent, setSplitPercent] = useState<number>(45);
  const containerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef<boolean>(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('codelens_theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage error
    }
  }, [darkMode]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const canRun = useMemo(() => isConfigReady(providerConfig), [providerConfig]);
  const hasCode = code.trim().length > 0;

  const markAllStale = useCallback(() => {
    setExplainState((prev) => markStale(prev));
    setAuditState((prev) => markStale(prev));
    setTranslateState((prev) => markStale(prev));
    setIsAutoPlaying(false);
    setFocusedRange(null);
  }, []);

  const handleCodeChange = (next: string) => {
    setCode(next);
    setFocusedRange(null);
    setIsAutoPlaying(false);
    if (!next.trim()) {
      setExplainState(EMPTY_MODE_STATE());
      setAuditState(EMPTY_MODE_STATE());
      setTranslateState(EMPTY_MODE_STATE());
      setAuditUndoStack([]);
      return;
    }
    setExplainState((prev) => markStale(prev));
    setAuditState((prev) => markStale(prev));
    setTranslateState((prev) => markStale(prev));
  };

  const handleSourceLanguageChange = (id: string) => {
    setSourceLanguageId(id);
    markAllStale();
  };

  const handleCustomSourceLanguageChange = (custom: string) => {
    setCustomSourceLanguage(custom);
    markAllStale();
  };

  const handleTargetLanguageChange = (id: string) => {
    setTargetLanguageId(id);
    setTranslateState((prev) => markStale(prev));
  };

  const handleCustomTargetLanguageChange = (custom: string) => {
    setCustomTargetLanguage(custom);
    setTranslateState((prev) => markStale(prev));
  };

  const handleSaveConfig = (next: ProviderConfig) => {
    const modelOrProviderChanged =
      next.provider !== providerConfig.provider ||
      next.model !== providerConfig.model ||
      next.customBaseUrl !== providerConfig.customBaseUrl;
    saveProviderConfig(next);
    setProviderConfig(next);
    if (modelOrProviderChanged) {
      markAllStale();
    }
  };

  const handleClearConfig = () => {
    setProviderConfig(getEmptyConfig());
    markAllStale();
  };

  const handleCancel = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setLoadingMode(null);
  }, []);

  const runAnalysis = useCallback(
    async (mode: AnalysisMode) => {
      setActiveMode(mode);
      setIsAutoPlaying(false);
      setFocusedRange(null);

      if (!code.trim() || !isConfigReady(providerConfig)) {
        if (!isConfigReady(providerConfig)) {
          setIsSettingsOpen(true);
        }
        return;
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      setLoadingMode(mode);

      if (mode === 'explain') {
        setExplainState((prev) => ({ ...prev, error: null }));
      } else if (mode === 'audit') {
        setAuditState((prev) => ({ ...prev, error: null }));
      } else {
        setTranslateState((prev) => ({ ...prev, error: null }));
      }

      try {
        const response = await analyzeCode({
          mode,
          code,
          sourceLanguageId,
          customSourceLanguage,
          targetLanguageId,
          customTargetLanguage,
          config: providerConfig,
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        if (response.mode === 'explain') {
          setExplainState({ result: response.result, stale: false, error: null });
          setActiveStepIndex(0);
        } else if (response.mode === 'audit') {
          setAuditState({ result: response.result, stale: false, error: null });
        } else {
          setTranslateState({ result: response.result, stale: false, error: null });
        }
      } catch (err) {
        if (controller.signal.aborted) return;

        const mappedError =
          err instanceof ProviderError
            ? {
                kind: err.kind,
                title: err.title,
                message: err.message,
                providerMessage: err.providerMessage,
              }
            : {
                kind: 'unknown' as const,
                title: 'Unexpected error',
                message: err instanceof Error ? err.message : 'Analysis failed.',
              };

        if (mappedError.kind === 'aborted') return;

        if (mode === 'explain') {
          setExplainState({ result: null, stale: false, error: mappedError });
        } else if (mode === 'audit') {
          setAuditState({ result: null, stale: false, error: mappedError });
        } else {
          setTranslateState({ result: null, stale: false, error: mappedError });
        }
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
          setLoadingMode(null);
        }
      }
    },
    [
      code,
      sourceLanguageId,
      customSourceLanguage,
      targetLanguageId,
      customTargetLanguage,
      providerConfig,
    ]
  );

  // Auto-play step progression in Explain mode
  useEffect(() => {
    const steps = explainState.result?.steps;
    if (!isAutoPlaying || activeMode !== 'explain' || !steps || steps.length <= 1) return;

    const timer = window.setInterval(() => {
      setActiveStepIndex((prev) => {
        if (prev + 1 >= steps.length) {
          setIsAutoPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 1700);

    return () => window.clearInterval(timer);
  }, [isAutoPlaying, activeMode, explainState.result]);

  // Apply verified diagnostic fix to ONLY its line range, support Undo, and mark other results stale
  const handleApplyFix = (diag: DiagnosticItem) => {
    const nextCode = applyDiagnosticPatch(code, diag);
    if (nextCode === null) return;

    const snapshot: AuditUndoSnapshot = {
      previousCode: code,
      previousAuditState: auditState,
    };

    const oldSpan = diag.lineEnd - diag.lineStart + 1;
    const newSpan = diag.replacement.replace(/\r\n/g, '\n').split('\n').length;
    const delta = newSpan - oldSpan;

    setAuditUndoStack((prev) => [...prev, snapshot]);
    setCode(nextCode);
    setFocusedRange({ start: diag.lineStart, end: diag.lineStart + newSpan - 1 });

    // Shift subsequent diagnostics so multiple fixes in one review stay aligned
    setAuditState((prev) => {
      if (!prev.result) return prev;
      return {
        ...prev,
        result: {
          ...prev.result,
          diagnostics: prev.result.diagnostics.map((d) => {
            if (d.id === diag.id) {
              return { ...d, applied: true };
            }
            if (!d.applied && d.lineStart > diag.lineEnd) {
              return {
                ...d,
                lineStart: d.lineStart + delta,
                lineEnd: d.lineEnd + delta,
              };
            }
            return d;
          }),
        },
      };
    });

    // Mark other mode results stale because the code changed
    setExplainState((prev) => markStale(prev));
    setTranslateState((prev) => markStale(prev));
  };

  const handleUndoFix = () => {
    setAuditUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setCode(last.previousCode);
      setAuditState(last.previousAuditState);
      setFocusedRange(null);
      setExplainState((e) => markStale(e));
      setTranslateState((t) => markStale(t));
      return prev.slice(0, -1);
    });
  };

  // Resizable desktop divider
  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!draggingRef.current || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      setSplitPercent(Math.min(65, Math.max(30, pct)));
    };
    const onMouseUp = () => {
      draggingRef.current = false;
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  const activeHighlightRange = useMemo(() => {
    if (focusedRange) {
      return { start: focusedRange.start, end: focusedRange.end, tone: 'sand' as const };
    }
    if (
      activeMode === 'explain' &&
      explainState.result &&
      explainState.result.steps[activeStepIndex]
    ) {
      const step = explainState.result.steps[activeStepIndex];
      return {
        start: step.lineStart,
        end: step.lineEnd,
        tone: 'sage' as const,
      };
    }
    return null;
  }, [activeMode, explainState.result, activeStepIndex, focusedRange]);

  const detectedLanguageLabel = useMemo(() => {
    if (activeMode === 'explain' && explainState.result) return explainState.result.detectedLanguage;
    if (activeMode === 'audit' && auditState.result) return auditState.result.detectedLanguage;
    if (activeMode === 'translate' && translateState.result) {
      return translateState.result.sourceLanguage;
    }
    return (
      explainState.result?.detectedLanguage ??
      auditState.result?.detectedLanguage ??
      translateState.result?.sourceLanguage
    );
  }, [activeMode, explainState.result, auditState.result, translateState.result]);

  const highlightLanguageHint =
    sourceLanguageId === AUTO_LANGUAGE_ID
      ? detectedLanguageLabel ?? ''
      : sourceLanguageId === 'other'
        ? customSourceLanguage
        : sourceLanguageId;

  const settingsLabel = canRun
    ? `${PROVIDER_META[providerConfig.provider].label} · ${providerConfig.model}`
    : 'Configure API Key';

  return (
    <div className="flex min-h-screen flex-col bg-editorial-paper text-editorial-ink dark:bg-editorial-darkBg dark:text-editorial-darkText lg:h-screen lg:overflow-hidden">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-editorial-border bg-editorial-surface px-5 py-3 dark:border-editorial-darkBorder dark:bg-editorial-darkSurface">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-md border border-editorial-border bg-editorial-paper text-editorial-ink dark:border-editorial-darkBorder dark:bg-editorial-darkBg dark:text-editorial-darkText">
            <CodeLensLogo className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-tight text-editorial-ink dark:text-editorial-darkText">
              CodeLens
            </h1>
            <p className="text-[11px] text-editorial-muted dark:text-editorial-darkMuted">
              Explain &amp; Visualize · Audit &amp; Fix · Translate
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsSettingsOpen(true)}
            className={`inline-flex max-w-[260px] items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-editorial-slate/25 ${
              canRun
                ? 'border-editorial-border bg-editorial-paper text-editorial-slate hover:bg-editorial-stone dark:border-editorial-darkBorder dark:bg-editorial-darkBg dark:text-editorial-darkMuted dark:hover:bg-editorial-darkElevated'
                : 'border-amber-300 bg-accent-ochreBg text-accent-ochre hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
            }`}
          >
            <KeyIcon className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{settingsLabel}</span>
          </button>

          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
            className="inline-flex items-center gap-1.5 rounded-md border border-editorial-border bg-editorial-surface px-2.5 py-1.5 text-xs font-medium text-editorial-slate hover:bg-editorial-stone focus:outline-none focus:ring-2 focus:ring-editorial-slate/25 dark:border-editorial-darkBorder dark:bg-editorial-darkSurface dark:text-editorial-darkMuted dark:hover:bg-editorial-darkElevated"
          >
            {darkMode ? <SunIcon className="h-3.5 w-3.5" /> : <MoonIcon className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{darkMode ? 'Paper' : 'Slate'}</span>
          </button>
        </div>
      </header>

      {/* Main 45/55 Split Workspace (stacked on mobile) */}
      <main
        ref={containerRef}
        className="flex flex-1 flex-col gap-3 p-3 sm:p-4 lg:flex-row lg:gap-0 lg:overflow-hidden"
      >
        <div
          className="flex min-h-[380px] flex-col lg:h-full lg:min-h-0"
          style={{ flexBasis: `${splitPercent}%` }}
        >
          <CodeEditorPane
            code={code}
            onChangeCode={handleCodeChange}
            sourceLanguageId={sourceLanguageId}
            customSourceLanguage={customSourceLanguage}
            detectedLanguageLabel={detectedLanguageLabel}
            onChangeSourceLanguage={handleSourceLanguageChange}
            onChangeCustomSourceLanguage={handleCustomSourceLanguageChange}
            activeMode={activeMode}
            onRunMode={(mode) => void runAnalysis(mode)}
            onCancel={handleCancel}
            isAnalyzing={loadingMode !== null}
            canRun={canRun}
            onOpenSettings={() => setIsSettingsOpen(true)}
            activeHighlightRange={activeHighlightRange}
            diagnostics={auditState.result?.diagnostics ?? []}
            onSelectDiagnosticLine={(ln) => setFocusedRange({ start: ln, end: ln })}
            highlightLanguageHint={highlightLanguageHint}
          />
        </div>

        {/* Desktop Resizable Divider */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize editor and inspector panes"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') setSplitPercent((p) => Math.max(30, p - 2));
            if (e.key === 'ArrowRight') setSplitPercent((p) => Math.min(65, p + 2));
          }}
          onMouseDown={() => {
            draggingRef.current = true;
          }}
          className="hidden w-3 shrink-0 cursor-col-resize items-center justify-center focus:outline-none lg:flex"
        >
          <div className="h-10 w-1 rounded-full bg-editorial-border transition-colors hover:bg-editorial-muted dark:bg-editorial-darkBorder dark:hover:bg-editorial-darkMuted" />
        </div>

        {/* Right / Bottom Pane: Inspector */}
        <section
          aria-label="Analysis inspector"
          className="flex min-h-[420px] flex-1 flex-col overflow-hidden rounded-lg border border-editorial-border bg-editorial-surface shadow-flat dark:border-editorial-darkBorder dark:bg-editorial-darkSurface lg:h-full lg:min-h-0"
        >
          {/* Inspector Mode Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-editorial-border px-4 py-2 dark:border-editorial-darkBorder">
            <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Studio modes">
              <button
                type="button"
                role="tab"
                aria-selected={activeMode === 'explain'}
                onClick={() => {
                  setActiveMode('explain');
                  setFocusedRange(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-editorial-slate/25 ${
                  activeMode === 'explain'
                    ? 'bg-editorial-stone text-editorial-ink dark:bg-editorial-darkElevated dark:text-editorial-darkText'
                    : 'text-editorial-muted hover:text-editorial-ink dark:text-editorial-darkMuted dark:hover:text-editorial-darkText'
                }`}
              >
                <SparkFlowIcon className="h-3.5 w-3.5" />
                <span>Explain &amp; Visualize</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeMode === 'audit'}
                onClick={() => {
                  setActiveMode('audit');
                  setFocusedRange(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-editorial-slate/25 ${
                  activeMode === 'audit'
                    ? 'bg-editorial-stone text-editorial-ink dark:bg-editorial-darkElevated dark:text-editorial-darkText'
                    : 'text-editorial-muted hover:text-editorial-ink dark:text-editorial-darkMuted dark:hover:text-editorial-darkText'
                }`}
              >
                <ShieldAuditIcon className="h-3.5 w-3.5" />
                <span>Audit &amp; Fix</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeMode === 'translate'}
                onClick={() => {
                  setActiveMode('translate');
                  setFocusedRange(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-editorial-slate/25 ${
                  activeMode === 'translate'
                    ? 'bg-editorial-stone text-editorial-ink dark:bg-editorial-darkElevated dark:text-editorial-darkText'
                    : 'text-editorial-muted hover:text-editorial-ink dark:text-editorial-darkMuted dark:hover:text-editorial-darkText'
                }`}
              >
                <TranslateIcon className="h-3.5 w-3.5" />
                <span>Translate</span>
              </button>
            </div>

            {loadingMode && (
              <span className="font-mono text-[11px] text-editorial-muted dark:text-editorial-darkMuted">
                Running {loadingMode}…
              </span>
            )}
          </div>

          {/* Active Inspector Panel */}
          <div className="flex-1 overflow-hidden">
            {activeMode === 'explain' && (
              <ExplainInspector
                state={explainState}
                isLoading={loadingMode === 'explain'}
                canRun={canRun}
                hasCode={hasCode}
                activeStepIndex={activeStepIndex}
                onSelectStep={(idx) => {
                  setIsAutoPlaying(false);
                  setFocusedRange(null);
                  setActiveStepIndex(idx);
                }}
                onSelectLineRange={(start, end) => {
                  setIsAutoPlaying(false);
                  setFocusedRange({ start, end });
                }}
                isAutoPlaying={isAutoPlaying}
                onToggleAutoPlay={() => setIsAutoPlaying((p) => !p)}
                onRun={() => void runAnalysis('explain')}
                onOpenSettings={() => setIsSettingsOpen(true)}
              />
            )}

            {activeMode === 'audit' && (
              <AuditInspector
                state={auditState}
                isLoading={loadingMode === 'audit'}
                canRun={canRun}
                hasCode={hasCode}
                undoCount={auditUndoStack.length}
                onUndo={handleUndoFix}
                onApplyFix={handleApplyFix}
                onFocusRange={(start, end) => setFocusedRange({ start, end })}
                onRun={() => void runAnalysis('audit')}
                onOpenSettings={() => setIsSettingsOpen(true)}
              />
            )}

            {activeMode === 'translate' && (
              <TranslateInspector
                state={translateState}
                isLoading={loadingMode === 'translate'}
                canRun={canRun}
                hasCode={hasCode}
                targetLanguageId={targetLanguageId}
                customTargetLanguage={customTargetLanguage}
                onChangeTargetLanguage={handleTargetLanguageChange}
                onChangeCustomTargetLanguage={handleCustomTargetLanguageChange}
                onRun={() => void runAnalysis('translate')}
                onOpenSettings={() => setIsSettingsOpen(true)}
              />
            )}
          </div>
        </section>
      </main>

      <SettingsModal
        open={isSettingsOpen}
        config={providerConfig}
        onClose={() => setIsSettingsOpen(false)}
        onSave={handleSaveConfig}
        onClear={handleClearConfig}
      />
    </div>
  );
}

export default App;
