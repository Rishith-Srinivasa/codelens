export type SourceLanguage =
  | 'auto'
  | 'c'
  | 'cpp'
  | 'python'
  | 'javascript'
  | 'typescript'
  | 'java'
  | 'go'
  | 'rust'
  | 'sql';

export type DetectedLanguage = Exclude<SourceLanguage, 'auto'>;

export type TargetLanguage =
  | 'c'
  | 'cpp'
  | 'python'
  | 'javascript'
  | 'typescript'
  | 'java'
  | 'go'
  | 'rust'
  | 'csharp';

export type AnalysisMode = 'explain' | 'audit' | 'translate';

export interface VariableState {
  name: string;
  type: string;
  value: string;
  changed?: boolean;
}

export interface FlowNode {
  id: string;
  label: string;
  kind: 'start' | 'process' | 'condition' | 'loop' | 'call' | 'return' | 'end';
  lineRange: [number, number];
  branchLabel?: string;
}

export interface ExecutionStep {
  stepNumber: number;
  title: string;
  summary: string;
  detail: string;
  lineStart: number;
  lineEnd: number;
  highlightTone: 'sand' | 'sage';
  variables: VariableState[];
  activeNodeId: string;
}

export interface ExplainResult {
  detectedLanguage: DetectedLanguage;
  overview: string;
  complexityNote: string;
  flowNodes: FlowNode[];
  steps: ExecutionStep[];
  engine: 'local' | 'llm';
}

export type DiagnosticSeverity =
  | 'Critical Syntax'
  | 'Logic Bug'
  | 'Performance Warning';

export interface DiagnosticItem {
  id: string;
  severity: DiagnosticSeverity;
  title: string;
  lineStart: number;
  lineEnd: number;
  snippet: string;
  rootCause: string;
  beforeCode: string;
  afterCode: string;
  fixDescription: string;
  applied?: boolean;
}

export interface AuditResult {
  detectedLanguage: DetectedLanguage;
  healthSummary: string;
  diagnostics: DiagnosticItem[];
  engine: 'local' | 'llm';
}

export interface TranslateResult {
  sourceLanguage: DetectedLanguage;
  targetLanguage: TargetLanguage;
  translatedCode: string;
  notes: string[];
  engine: 'local' | 'llm';
}

export interface LLMConfig {
  enabled: boolean;
  provider: 'gemini' | 'openai';
  apiKey: string;
  model: string;
}

export const SOURCE_LANGUAGES: { value: SourceLanguage; label: string }[] = [
  { value: 'auto', label: 'Auto-Detect' },
  { value: 'c', label: 'C' },
  { value: 'cpp', label: 'C++' },
  { value: 'python', label: 'Python' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'java', label: 'Java' },
  { value: 'go', label: 'Go' },
  { value: 'rust', label: 'Rust' },
  { value: 'sql', label: 'SQL' },
];

export const TARGET_LANGUAGES: { value: TargetLanguage; label: string }[] = [
  { value: 'python', label: 'Python' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'c', label: 'C' },
  { value: 'cpp', label: 'C++' },
  { value: 'java', label: 'Java' },
  { value: 'go', label: 'Go' },
  { value: 'rust', label: 'Rust' },
  { value: 'csharp', label: 'C#' },
];

export const LANGUAGE_LABELS: Record<DetectedLanguage | TargetLanguage, string> = {
  c: 'C',
  cpp: 'C++',
  python: 'Python',
  javascript: 'JavaScript',
  typescript: 'TypeScript',
  java: 'Java',
  go: 'Go',
  rust: 'Rust',
  sql: 'SQL',
  csharp: 'C#',
};

