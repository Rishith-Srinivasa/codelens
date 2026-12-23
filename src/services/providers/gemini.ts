import type {
  GenerateRequest,
  GenerateResult,
  ProviderAdapter,
  ProviderModel,
} from '../../types/codelens';
import { ProviderError } from './errors';
import { fetchJsonWithRetry } from './http';

const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';

interface GeminiModelsResponse {
  models?: Array<{
    name?: string;
    displayName?: string;
    inputTokenLimit?: number;
    supportedGenerationMethods?: string[];
  }>;
  nextPageToken?: string;
}

interface GeminiGenerateResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string; thought?: boolean }>;
    };
    finishReason?: string;
  }>;
  promptFeedback?: {
    blockReason?: string;
  };
}

export function createGeminiAdapter(apiKey: string, model: string): ProviderAdapter {
  const cleanKey = apiKey.trim();
  const cleanModel = model.trim().replace(/^models\//, '');

  const headers = (): Record<string, string> => ({
    'Content-Type': 'application/json',
    'x-goog-api-key': cleanKey,
  });

  return {
    id: 'gemini',

    async listModels(signal?: AbortSignal): Promise<ProviderModel[]> {
      const models: ProviderModel[] = [];
      let pageToken: string | undefined;

      for (let page = 0; page < 5; page++) {
        const query = pageToken
          ? `?pageSize=100&pageToken=${encodeURIComponent(pageToken)}`
          : '?pageSize=100';

        const data = await fetchJsonWithRetry<GeminiModelsResponse>({
          provider: 'gemini',
          url: `${GEMINI_BASE_URL}/models${query}`,
          init: {
            method: 'GET',
            headers: {
              'x-goog-api-key': cleanKey,
            },
          },
          signal,
        });

        for (const item of data.models ?? []) {
          if (!item.name) continue;
          const methods = item.supportedGenerationMethods ?? [];
          if (methods.length > 0 && !methods.includes('generateContent')) {
            continue;
          }
          const id = item.name.replace(/^models\//, '');
          models.push({
            id,
            label: item.displayName ? `${item.displayName} (${id})` : id,
            contextLength: item.inputTokenLimit,
          });
        }

        if (!data.nextPageToken) break;
        pageToken = data.nextPageToken;
      }

      models.sort((a, b) => a.id.localeCompare(b.id));
      return models;
    },

    async generate(request: GenerateRequest): Promise<GenerateResult> {
      if (!cleanModel) {
        throw new ProviderError({
          kind: 'model',
          title: 'No model selected',
          message: 'Select or enter a Google Gemini model ID in Settings before running analysis.',
        });
      }

      const body: Record<string, unknown> = {
        systemInstruction: {
          parts: [{ text: request.system }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: request.user }],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: request.maxOutputTokens ?? 8192,
          ...(request.jsonMode ? { responseMimeType: 'application/json' } : {}),
        },
      };

      const data = await fetchJsonWithRetry<GeminiGenerateResponse>({
        provider: 'gemini',
        url: `${GEMINI_BASE_URL}/models/${encodeURIComponent(cleanModel)}:generateContent`,
        init: {
          method: 'POST',
          headers: headers(),
          body: JSON.stringify(body),
        },
        signal: request.signal,
      });

      const candidate = data.candidates?.[0];
      if (!candidate) {
        const blockReason = data.promptFeedback?.blockReason;
        throw new ProviderError({
          kind: 'unknown',
          title: 'No response candidate returned',
          message: blockReason
            ? `Gemini blocked or returned no output (reason: ${blockReason}).`
            : 'Gemini returned an empty candidates array.',
          providerMessage: blockReason,
        });
      }

      const finishReason = candidate.finishReason;
      const text = (candidate.content?.parts ?? [])
        .filter((p) => !p.thought && typeof p.text === 'string')
        .map((p) => p.text)
        .join('');

      const truncated = finishReason === 'MAX_TOKENS';

      if (!text.trim() && !truncated) {
        throw new ProviderError({
          kind: 'unknown',
          title: 'Empty response from Gemini',
          message: finishReason
            ? `Gemini finished with reason "${finishReason}" and returned no text.`
            : 'Gemini returned no text content.',
          providerMessage: finishReason,
        });
      }

      return { text, truncated, finishReason };
    },
  };
}
