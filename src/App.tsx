import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiKeyModal } from './components/ApiKeyModal';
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
import { TranslateInspector } from './components/TranslateInspector';
import { detectLanguage } from './services/languageDetector';
import { analyzeCodeWithLLM, getInitialLLMConfig } from './services/llmService';
import type {
  AnalysisMode,
  AuditResult,
  DiagnosticItem,
  ExplainResult,
  LLMConfig,
  SourceLanguage,
  TargetLanguage,
  TranslateResult,
} from './types/codelens';

export function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('codelens_theme') === 'dark';
    } catch {
      return false;
    }
  });

  // No preset codes: editor starts empty for user input
  const [code, setCode] = useState<string>('');
  const [sourceLanguage, setSourceLanguage] = useState<SourceLanguage>('auto');
  const [targetLanguage, setTargetLanguage] = useState<TargetLanguage>('python');
  const [activeMode, setActiveMode] = useState<AnalysisMode>('explain');
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const [explainResult, setExplainResult] = useState<ExplainResult | null>(null);
  const [auditResult, setAuditResult] = useState<AuditResult | null>(null);
  const [translateResult, setTranslateResult] = useState<TranslateResult | null>(null);

  const [activeStepIndex, setActiveStepIndex] = useState<number>(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState<boolean>(false);
  const [focusedDiagLine, setFocusedDiagLine] = useState<number | null>(null);

  const [llmConfig, setLlmConfig] = useState<LLMConfig>(getInitialLLMConfig);
  const [isApiModalOpen, setIsApiModalOpen] = useState<boolean>(false);

  // Split-pane ratio (45% editor / 55% inspector on desktop)
  const [splitPercent, setSplitPercent] = useState<number>(45);
  const containerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef<boolean>(false);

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

  const detectedLanguage = useMemo(
    () => detectLanguage(code, sourceLanguage),
    [code, sourceLanguage]
  );

  // Clear stale analysis highlights when code empties
  const handleCodeChange = (next: string) => {
    setCode(next);
    setFocusedDiagLine(null);
    if (!next.trim()) {
      setExplainResult(null);
      setAuditResult(null);
      setTranslateResult(null);
      setIsAutoPlaying(false);
    }
  };

  // Run analysis for the selected mode
  const runAnalysis = useCallback(
    async (mode: AnalysisMode, overrideTargetLang?: TargetLanguage) => {
      setActiveMode(mode);
      setIsAutoPlaying(false);
      setFocusedDiagLine(null);

      if (!code.trim()) return;

      setIsAnalyzing(true);
      setStatusNotice(null);

      const response = await analyzeCodeWithLLM({
        mode,
        code,
        sourceLanguage,
        targetLanguage: overrideTargetLang ?? targetLanguage,
        llmConfig,
      });

      if (response.warning) {
        setStatusNotice(response.warning);
      }

      if (response.mode === 'explain') {
        setExplainResult(response.result);
        setActiveStepIndex(0);
      } else if (response.mode === 'audit') {
        setAuditResult(response.result);
      } else {
        setTranslateResult(response.result);
      }

      setIsAnalyzing(false);
    },
    [code, sourceLanguage, targetLanguage, llmConfig]
  );

  // Auto-play step progression in Mode 1
  useEffect(() => {
    if (!isAutoPlaying || activeMode !== 'explain' || !explainResult) return;
    const total = explainResult.steps.length;
    if (total === 0) return;

    const timer = window.setInterval(() => {
      setActiveStepIndex((prev) => {
        if (prev + 1 >= total) {
          setIsAutoPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 1600);

    return () => window.clearInterval(timer);
  }, [isAutoPlaying, activeMode, explainResult]);

  // Apply one-click diagnostic fix to editor
  const handleApplyFix = (diag: DiagnosticItem) => {
    const lines = code.split('\n');
    const startIdx = Math.max(0, diag.lineStart - 1);
    const endIdx = Math.max(startIdx, diag.lineEnd - 1);
    const targetSlice = lines.slice(startIdx, endIdx + 1).join('\n');

    let nextCode = code;
    if (targetSlice.trim() === diag.beforeCode.trim()) {
      const replacementLines = diag.afterCode.split('\n');
      lines.splice(startIdx, endIdx - startIdx + 1, ...replacementLines);
      nextCode = lines.join('\n');
    } else if (code.includes(diag.beforeCode)) {
      nextCode = code.replace(diag.beforeCode, diag.afterCode);
    }

    setCode(nextCode);
    setFocusedDiagLine(diag.lineStart);
    setAuditResult((prev) =>
      prev
        ? {
            ...prev,
            diagnostics: prev.diagnostics.map((d) =>
              d.id === diag.id ? { ...d, applied: true } : d
            ),
          }
        : prev
    );
  };

  // Re-run translation immediately if user changes target language while code is present
  const handleChangeTargetLanguage = (nextLang: TargetLanguage) => {
    setTargetLanguage(nextLang);
    if (code.trim()) {
      void runAnalysis('translate', nextLang);
    }
  };

  // Resizable desktop divider drag handlers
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
    if (activeMode === 'explain' && explainResult && explainResult.steps[activeStepIndex]) {
      const step = explainResult.steps[activeStepIndex];
      return {
        start: step.lineStart,
        end: step.lineEnd,
        tone: step.highlightTone,
      };
    }
    if (activeMode === 'audit' && focusedDiagLine !== null) {
      return {
        start: focusedDiagLine,
        end: focusedDiagLine,
        tone: 'sand' as const,
      };
    }
    return null;
  }, [activeMode, explainResult, activeStepIndex, focusedDiagLine]);

  return (
    <div className="flex min-h-screen flex-col bg-editorial-paper text-editorial-ink dark:bg-editorial-darkBg dark:text-editorial-darkText lg:h-screen lg:overflow-hidden">
      {/* Editorial Top Header */}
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
              Code Analysis, Visualization &amp; Translation Studio
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsApiModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-editorial-border bg-editorial-paper px-2.5 py-1.5 text-xs font-medium text-editorial-slate hover:bg-editorial-stone dark:border-editorial-darkBorder dark:bg-editorial-darkBg dark:text-editorial-darkMuted dark:hover:bg-editorial-darkElevated"
          >
            <KeyIcon className="h-3.5 w-3.5" />
            <span>
              {llmConfig.enabled && llmConfig.apiKey
                ? `${llmConfig.provider === 'openai' ? 'OpenAI' : 'Gemini'} Connected`
                : 'Local Engine'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center gap-1.5 rounded-md border border-editorial-border bg-editorial-surface px-2.5 py-1.5 text-xs font-medium text-editorial-slate hover:bg-editorial-stone dark:border-editorial-darkBorder dark:bg-editorial-darkSurface dark:text-editorial-darkMuted dark:hover:bg-editorial-darkElevated"
          >
            {darkMode ? <SunIcon className="h-3.5 w-3.5" /> : <MoonIcon className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{darkMode ? 'Paper Light' : 'Slate Dark'}</span>
          </button>
        </div>
      </header>

      {/* Optional Warning / Fallback Banner */}
      {statusNotice && (
        <div className="border-b border-amber-200 bg-accent-ochreBg px-5 py-2 text-xs text-accent-ochre dark:border-amber-900/60 dark:bg-amber-950/35 dark:text-amber-300">
          {statusNotice}
        </div>
      )}

      {/* Main Split-Pane Workspace */}
      <main
        ref={containerRef}
        className="flex flex-1 flex-col gap-3 p-3 sm:p-4 lg:flex-row lg:gap-0 lg:overflow-hidden"
      >
        {/* Left / Top Pane: Code Workspace */}
        <div
          className="flex min-h-[380px] flex-col lg:h-full lg:min-h-0"
          style={{ flexBasis: `${splitPercent}%` }}
        >
          <CodeEditorPane
            code={code}
            onChangeCode={handleCodeChange}
            sourceLanguage={sourceLanguage}
            detectedLanguage={detectedLanguage}
            onChangeLanguage={setSourceLanguage}
            activeMode={activeMode}
            onRunMode={(mode) => void runAnalysis(mode)}
            isAnalyzing={isAnalyzing}
            activeHighlightRange={activeHighlightRange}
            diagnostics={auditResult?.diagnostics ?? []}
            onSelectDiagnosticLine={(ln) => setFocusedDiagLine(ln)}
          />
        </div>

        {/* Desktop Resizable Divider */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize editor and inspector panes"
          onMouseDown={() => {
            draggingRef.current = true;
          }}
          className="hidden w-3 shrink-0 cursor-col-resize items-center justify-center lg:flex"
        >
          <div className="h-10 w-1 rounded-full bg-editorial-border transition-colors hover:bg-editorial-muted dark:bg-editorial-darkBorder dark:hover:bg-editorial-darkMuted" />
        </div>

        {/* Right / Bottom Pane: Visual Inspector */}
        <section
          aria-label="Visual Inspector"
          className="flex min-h-[420px] flex-1 flex-col overflow-hidden rounded-lg border border-editorial-border bg-editorial-surface shadow-flat dark:border-editorial-darkBorder dark:bg-editorial-darkSurface lg:h-full lg:min-h-0"
        >
          {/* Inspector Mode Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-editorial-border px-4 py-2 dark:border-editorial-darkBorder">
            <div className="flex items-center gap-1" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={activeMode === 'explain'}
                onClick={() => (code.trim() ? void runAnalysis('explain') : setActiveMode('explain'))}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  activeMode === 'explain'
                    ? 'bg-editorial-stone text-editorial-ink dark:bg-editorial-darkElevated dark:text-editorial-darkText'
                    : 'text-editorial-muted hover:text-editorial-ink dark:text-editorial-darkMuted dark:hover:text-editorial-darkText'
                }`}
              >
                <SparkFlowIcon className="h-3.5 w-3.5" />
                <span>Execution &amp; Flow</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeMode === 'audit'}
                onClick={() => (code.trim() ? void runAnalysis('audit') : setActiveMode('audit'))}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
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
                onClick={() =>
                  code.trim() ? void runAnalysis('translate') : setActiveMode('translate')
                }
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  activeMode === 'translate'
                    ? 'bg-editorial-stone text-editorial-ink dark:bg-editorial-darkElevated dark:text-editorial-darkText'
                    : 'text-editorial-muted hover:text-editorial-ink dark:text-editorial-darkMuted dark:hover:text-editorial-darkText'
                }`}
              >
                <TranslateIcon className="h-3.5 w-3.5" />
                <span>Translate</span>
              </button>
            </div>

            {isAnalyzing && (
              <span className="font-mono text-[11px] text-editorial-muted dark:text-editorial-darkMuted">
                Analyzing...
              </span>
            )}
          </div>

          {/* Active Inspector Panel */}
          <div className="flex-1 overflow-hidden">
            {activeMode === 'explain' && (
              <ExplainInspector
                result={explainResult}
                activeStepIndex={activeStepIndex}
                onSelectStep={(idx) => {
                  setIsAutoPlaying(false);
                  setActiveStepIndex(idx);
                }}
                isAutoPlaying={isAutoPlaying}
                onToggleAutoPlay={() => setIsAutoPlaying((p) => !p)}
              />
            )}

            {activeMode === 'audit' && (
              <AuditInspector
                result={auditResult}
                onApplyFix={handleApplyFix}
                onFocusLine={(ln) => setFocusedDiagLine(ln)}
              />
            )}

            {activeMode === 'translate' && (
              <TranslateInspector
                result={translateResult}
                targetLanguage={targetLanguage}
                onChangeTargetLanguage={handleChangeTargetLanguage}
                hasSourceCode={Boolean(code.trim())}
              />
            )}
          </div>
        </section>
      </main>

      <ApiKeyModal
        open={isApiModalOpen}
        config={llmConfig}
        onClose={() => setIsApiModalOpen(false)}
        onSave={setLlmConfig}
      />
    </div>
  );
}

export default App;
