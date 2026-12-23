export type ProviderId = 'gemini' | 'openai' | 'anthropic' | 'openrouter' | 'custom';

export type AnalysisMode = 'explain' | 'audit' | 'translate';

export interface ProviderConfig {
  provider: ProviderId;
  apiKey: string;
  model: string;
  customBaseUrl: string;
  rememberOnDevice: boolean;
}

export interface ProviderModel {
  id: string;
  label: string;
  contextLength?: number;
}

export interface GenerateRequest {
  system: string;
  user: string;
  signal?: AbortSignal;
  jsonMode?: boolean;
  maxOutputTokens?: number;
}

export interface GenerateResult {
  text: string;
  truncated: boolean;
  finishReason?: string;
}

export interface ProviderAdapter {
  readonly id: ProviderId;
  generate(request: GenerateRequest): Promise<GenerateResult>;
  listModels(signal?: AbortSignal): Promise<ProviderModel[]>;
}

export type ProviderErrorKind =
  | 'auth'
  | 'quota'
  | 'model'
  | 'rate_limit'
  | 'network_cors'
  | 'timeout'
  | 'aborted'
  | 'truncated'
  | 'validation'
  | 'server'
  | 'unknown';

export interface VariableState {
  name: string;
  type: string;
  value: string;
  changed?: boolean;
}

export type FlowNodeKind =
  | 'start'
  | 'process'
  | 'condition'
  | 'loop'
  | 'call'
  | 'return'
  | 'end';

export interface FlowNode {
  id: string;
  label: string;
  kind: FlowNodeKind;
  lineStart: number;
  lineEnd: number;
}

export interface FlowEdge {
  from: string;
  to: string;
  label?: string;
}

export interface FlowGraph {
  nodes: FlowNode[];
  edges: FlowEdge[];
}

export interface ExecutionStep {
  stepNumber: number;
  title: string;
  summary: string;
  detail: string;
  lineStart: number;
  lineEnd: number;
  variables: VariableState[];
  activeNodeId?: string;
}

export interface ExplainResult {
  detectedLanguage: string;
  overview: string;
  complexity: string;
  steps: ExecutionStep[];
  flowGraph: FlowGraph;
}

export type DiagnosticSeverity = 'syntax' | 'logic' | 'performance';
export type DiagnosticConfidence = 'high' | 'medium' | 'low';

export interface DiagnosticItem {
  id: string;
  severity: DiagnosticSeverity;
  confidence: DiagnosticConfidence;
  title: string;
  lineStart: number;
  lineEnd: number;
  originalSnippet: string;
  cause: string;
  replacement: string;
  explanation: string;
  snippetMatches?: boolean;
  applied?: boolean;
}

export interface AuditResult {
  detectedLanguage: string;
  healthSummary: string;
  uncertaintyNote?: string;
  diagnostics: DiagnosticItem[];
}

export interface TranslateResult {
  sourceLanguage: string;
  targetLanguage: string;
  translatedCode: string;
  notes: string[];
}

export interface ModeState<T> {
  result: T | null;
  stale: boolean;
  error: {
    kind: ProviderErrorKind;
    title: string;
    message: string;
    providerMessage?: string;
  } | null;
}

export interface UndoEntry {
  previousCode: string;
  diagnosticId: string;
  diagnosticTitle: string;
}
