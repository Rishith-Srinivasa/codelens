import { z } from 'zod';
import { resolveLanguageLabel } from '../data/languages';
import type {
  AnalysisMode,
  AuditResult,
  ExplainResult,
  ProviderConfig,
  TranslateResult,
} from '../types/codelens';
import { buildAuditPrompts, buildExplainPrompts, buildTranslatePrompts } from './prompts';
import { createProviderAdapter } from './providers';
import { ProviderError } from './providers/errors';
import { parseAndValidateJson, verifyDiagnosticSnippet } from './responseParser';
import { auditResultSchema, explainResultSchema, translateResultSchema } from './schemas';

export interface AnalyzeCodeParams {
  mode: AnalysisMode;
  code: string;
  sourceLanguageId: string;
  customSourceLanguage: string;
  targetLanguageId: string;
  customTargetLanguage: string;
  config: ProviderConfig;
  signal?: AbortSignal;
}

export type AnalyzeCodeResponse =
  | { mode: 'explain'; result: ExplainResult }
  | { mode: 'audit'; result: AuditResult }
  | { mode: 'translate'; result: TranslateResult };

async function generateAndValidate<T>(params: {
  config: ProviderConfig;
  system: string;
  user: string;
  schema: z.ZodType<T>;
  signal?: AbortSignal;
}): Promise<T> {
  const adapter = createProviderAdapter(params.config);

  const attemptCall = async (userPrompt: string): Promise<string> => {
    const res = await adapter.generate({
      system: params.system,
      user: userPrompt,
      signal: params.signal,
      jsonMode: true,
      maxOutputTokens: 8192,
    });

    if (res.truncated) {
      throw new ProviderError({
        kind: 'truncated',
        title: 'Response was cut off',
        message:
          'The model stopped because it hit the output token limit before finishing. Try analyzing a smaller snippet or switching to a model with a larger output limit.',
        providerMessage: res.finishReason,
      });
    }

    return res.text;
  };

  const firstRaw = await attemptCall(params.user);
  const firstParsed = parseAndValidateJson(firstRaw, params.schema);
  if (firstParsed.ok) {
    return firstParsed.data;
  }

  // Retry ONCE with the exact validation error.
  const repairUserPrompt = `${params.user}\n\nYour previous response could not be accepted because:\n${firstParsed.error}\n\nReturn ONLY a corrected, complete JSON object matching the required schema with no markdown fences or extra commentary.`;

  const secondRaw = await attemptCall(repairUserPrompt);
  const secondParsed = parseAndValidateJson(secondRaw, params.schema);
  if (secondParsed.ok) {
    return secondParsed.data;
  }

  throw new ProviderError({
    kind: 'validation',
    title: 'Invalid structured response from model',
    message:
      'The model returned malformed or schema-invalid JSON even after one repair retry. No partial or fabricated results were shown. Try again or switch models.',
    providerMessage: secondParsed.error,
  });
}

function clampLineRange(
  start: number,
  end: number,
  maxLine: number
): { lineStart: number; lineEnd: number } {
  const lineStart = Math.max(1, Math.min(start, maxLine));
  const lineEnd = Math.max(lineStart, Math.min(end, maxLine));
  return { lineStart, lineEnd };
}

export async function analyzeCode(params: AnalyzeCodeParams): Promise<AnalyzeCodeResponse> {
  const {
    mode,
    code,
    sourceLanguageId,
    customSourceLanguage,
    targetLanguageId,
    customTargetLanguage,
    config,
    signal,
  } = params;

  const sourceLanguageLabel = resolveLanguageLabel(sourceLanguageId, customSourceLanguage);
  const targetLanguageLabel = resolveLanguageLabel(targetLanguageId, customTargetLanguage);
  const lineCount = Math.max(1, code.replace(/\r\n/g, '\n').split('\n').length);

  if (mode === 'audit') {
    const prompts = buildAuditPrompts({ code, sourceLanguageId, sourceLanguageLabel });
    const parsed = await generateAndValidate({
      config,
      system: prompts.system,
      user: prompts.user,
      schema: auditResultSchema,
      signal,
    });

    const diagnostics = parsed.diagnostics.map((d, idx) => ({
      ...d,
      id: d.id || `diag-${idx + 1}`,
      snippetMatches: verifyDiagnosticSnippet(code, d),
      applied: false,
    }));

    return {
      mode: 'audit',
      result: {
        ...parsed,
        diagnostics,
      },
    };
  }

  if (mode === 'translate') {
    const prompts = buildTranslatePrompts({
      code,
      sourceLanguageId,
      sourceLanguageLabel,
      targetLanguageLabel,
    });
    const parsed = await generateAndValidate({
      config,
      system: prompts.system,
      user: prompts.user,
      schema: translateResultSchema,
      signal,
    });

    return {
      mode: 'translate',
      result: {
        sourceLanguage: parsed.sourceLanguage,
        targetLanguage: targetLanguageLabel,
        translatedCode: parsed.translatedCode,
        notes: parsed.notes,
      },
    };
  }

  const prompts = buildExplainPrompts({ code, sourceLanguageId, sourceLanguageLabel });
  const parsed = await generateAndValidate({
    config,
    system: prompts.system,
    user: prompts.user,
    schema: explainResultSchema,
    signal,
  });

  const nodeIds = new Set(parsed.flowGraph.nodes.map((n) => n.id));
  const sanitizedNodes = parsed.flowGraph.nodes.map((n) => ({
    ...n,
    ...clampLineRange(n.lineStart, n.lineEnd, lineCount),
  }));
  const sanitizedEdges = parsed.flowGraph.edges.filter(
    (e) => nodeIds.has(e.from) && nodeIds.has(e.to)
  );
  const sanitizedSteps = parsed.steps.map((s) => ({
    ...s,
    ...clampLineRange(s.lineStart, s.lineEnd, lineCount),
  }));

  return {
    mode: 'explain',
    result: {
      detectedLanguage: parsed.detectedLanguage,
      overview: parsed.overview,
      complexity: parsed.complexity,
      steps: sanitizedSteps,
      flowGraph: {
        nodes: sanitizedNodes,
        edges: sanitizedEdges,
      },
    },
  };
}
