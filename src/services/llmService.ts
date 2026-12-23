import { detectLanguage } from './languageDetector';
import {
  generateLocalAudit,
  generateLocalExplanation,
  generateLocalTranslation,
} from './localAnalyzer';
import {
  LANGUAGE_LABELS,
  type AnalysisMode,
  type AuditResult,
  type DetectedLanguage,
  type ExplainResult,
  type LLMConfig,
  type SourceLanguage,
  type TargetLanguage,
  type TranslateResult,
} from '../types/codelens';

export interface AnalyzeWithLLMParams {
  mode: AnalysisMode;
  code: string;
  sourceLanguage: SourceLanguage;
  targetLanguage: TargetLanguage;
  llmConfig: LLMConfig;
}

export type AnalyzeWithLLMResponse =
  | { mode: 'explain'; result: ExplainResult }
  | { mode: 'audit'; result: AuditResult }
  | { mode: 'translate'; result: TranslateResult };

const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';

export function getInitialLLMConfig(): LLMConfig {
  const envKey = import.meta.env.VITE_LLM_API_KEY as string | undefined;
  const envProvider = (import.meta.env.VITE_LLM_PROVIDER as 'gemini' | 'openai' | undefined) ?? 'gemini';

  try {
    const saved = localStorage.getItem('codelens_llm_config');
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<LLMConfig>;
      return {
        enabled: Boolean(parsed.enabled && (parsed.apiKey || envKey)),
        provider: parsed.provider === 'openai' ? 'openai' : 'gemini',
        apiKey: parsed.apiKey ?? envKey ?? '',
        model:
          parsed.model ??
          (parsed.provider === 'openai' ? DEFAULT_OPENAI_MODEL : DEFAULT_GEMINI_MODEL),
      };
    }
  } catch {
    // Ignore storage errors
  }

  return {
    enabled: Boolean(envKey),
    provider: envProvider,
    apiKey: envKey ?? '',
    model: envProvider === 'openai' ? DEFAULT_OPENAI_MODEL : DEFAULT_GEMINI_MODEL,
  };
}

function buildSystemPrompt(
  mode: AnalysisMode,
  detectedLang: DetectedLanguage,
  targetLang: TargetLanguage
): string {
  const langName = LANGUAGE_LABELS[detectedLang];
  if (mode === 'explain') {
    return `You are CodeLens, a senior systems engineer. Analyze the user's ${langName} code and return ONLY valid JSON with:
{
  "overview": "concise 1-2 sentence summary",
  "complexityNote": "time/space complexity note",
  "flowNodes": [{"id": "node-1", "label": "short label", "kind": "start|process|condition|loop|call|return|end", "lineRange": [1, 1], "branchLabel": "optional"}],
  "steps": [{"stepNumber": 1, "title": "short title", "summary": "1 sentence", "detail": "concise mechanism", "lineStart": 1, "lineEnd": 1, "highlightTone": "sand|sage", "variables": [{"name": "x", "type": "int", "value": "0", "changed": true}], "activeNodeId": "node-1"}]
}`;
  }
  if (mode === 'audit') {
    return `You are CodeLens, a senior static-analysis engineer. Audit the user's ${langName} code for syntax errors, logic bugs, infinite loops, and performance warnings. Return ONLY valid JSON with:
{
  "healthSummary": "1 sentence summary",
  "diagnostics": [{"id": "diag-1", "severity": "Critical Syntax|Logic Bug|Performance Warning", "title": "short title", "lineStart": 1, "lineEnd": 1, "snippet": "exact line", "rootCause": "plain-English cause", "beforeCode": "exact line(s) to replace", "afterCode": "fixed line(s)", "fixDescription": "short description"}]
}`;
  }
  return `You are CodeLens, an expert polyglot compiler engineer. Translate the user's ${langName} code into idiomatic ${LANGUAGE_LABELS[targetLang]}. Return ONLY valid JSON with:
{
  "translatedCode": "complete idiomatic target code",
  "notes": ["bullet 1 explaining idiomatic difference", "bullet 2", "bullet 3"]
}`;
}

async function callOpenAI(prompt: string, systemPrompt: string, config: LLMConfig): Promise<string> {
  const model = config.model.trim() || DEFAULT_OPENAI_MODEL;
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey.trim()}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: prompt },
      ],
    }),
  });
  if (!res.ok) {
    throw new Error(`OpenAI API returned HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error('Empty response from OpenAI');
  return content;
}

async function callGemini(prompt: string, systemPrompt: string, config: LLMConfig): Promise<string> {
  const model = config.model.trim() || DEFAULT_GEMINI_MODEL;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(config.apiKey.trim())}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
      },
    }),
  });
  if (!res.ok) {
    throw new Error(`Gemini API returned HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const content = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!content) throw new Error('Empty response from Gemini');
  return content;
}

function extractJsonObject(raw: string): Record<string, unknown> {
  const cleaned = raw.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  return JSON.parse(cleaned) as Record<string, unknown>;
}

/**
 * Primary abstracted analysis service.
 * Uses the user-configured LLM endpoint (Gemini or OpenAI) when enabled with a valid API key,
 * and falls back cleanly to the deterministic local static analyzer.
 */
export async function analyzeCodeWithLLM(
  params: AnalyzeWithLLMParams
): Promise<AnalyzeWithLLMResponse & { warning?: string }> {
  const { mode, code, sourceLanguage, targetLanguage, llmConfig } = params;
  const detectedLang = detectLanguage(code, sourceLanguage);

  const runLocal = (): AnalyzeWithLLMResponse => {
    if (mode === 'explain') {
      return { mode: 'explain', result: generateLocalExplanation(code, detectedLang) };
    }
    if (mode === 'audit') {
      return { mode: 'audit', result: generateLocalAudit(code, detectedLang) };
    }
    return {
      mode: 'translate',
      result: generateLocalTranslation(code, detectedLang, targetLanguage),
    };
  };

  if (!llmConfig.enabled || !llmConfig.apiKey.trim()) {
    return runLocal();
  }

  try {
    const systemPrompt = buildSystemPrompt(mode, detectedLang, targetLanguage);
    const numberedCode = code
      .split('\n')
      .map((line, i) => `${i + 1}: ${line}`)
      .join('\n');
    const userPrompt = `Analyze this ${LANGUAGE_LABELS[detectedLang]} code:\n\n${numberedCode}`;

    const rawText =
      llmConfig.provider === 'openai'
        ? await callOpenAI(userPrompt, systemPrompt, llmConfig)
        : await callGemini(userPrompt, systemPrompt, llmConfig);

    const parsed = extractJsonObject(rawText);

    if (mode === 'explain') {
      const steps = Array.isArray(parsed.steps) ? (parsed.steps as ExplainResult['steps']) : [];
      const flowNodes = Array.isArray(parsed.flowNodes)
        ? (parsed.flowNodes as ExplainResult['flowNodes'])
        : [];
      if (steps.length === 0) throw new Error('LLM returned no steps');
      return {
        mode: 'explain',
        result: {
          detectedLanguage: detectedLang,
          overview: String(parsed.overview ?? ''),
          complexityNote: String(parsed.complexityNote ?? ''),
          flowNodes,
          steps,
          engine: 'llm',
        },
      };
    }

    if (mode === 'audit') {
      const diagnostics = Array.isArray(parsed.diagnostics)
        ? (parsed.diagnostics as AuditResult['diagnostics'])
        : [];
      return {
        mode: 'audit',
        result: {
          detectedLanguage: detectedLang,
          healthSummary: String(parsed.healthSummary ?? 'Analysis complete.'),
          diagnostics,
          engine: 'llm',
        },
      };
    }

    return {
      mode: 'translate',
      result: {
        sourceLanguage: detectedLang,
        targetLanguage,
        translatedCode: String(parsed.translatedCode ?? ''),
        notes: Array.isArray(parsed.notes) ? parsed.notes.map(String) : [],
        engine: 'llm',
      },
    };
  } catch (err) {
    const local = runLocal();
    const message = err instanceof Error ? err.message : 'LLM request failed';
    return {
      ...local,
      warning: `LLM unavailable (${message}) — switched to deterministic local analyzer.`,
    };
  }
}

