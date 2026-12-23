import type {
  GenerateRequest,
  GenerateResult,
  ProviderAdapter,
  ProviderId,
  ProviderModel,
} from '../../types/codelens';
import { ProviderError } from './errors';
import { fetchJsonWithRetry } from './http';

interface OpenAIModelsResponse {
  data?: Array<{
    id?: string;
    name?: string;
    context_length?: number;
  }>;
}

interface OpenAIChatResponse {
  choices?: Array<{
    message?: {
      content?: string | Array<{ type?: string; text?: string }>;
    };
    finish_reason?: string | null;
  }>;
}

export function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

export function createOpenAICompatibleAdapter(params: {
  id: Extract<ProviderId, 'openai' | 'openrouter' | 'custom'>;
  baseUrl: string;
  apiKey: string;
  model: string;
}): ProviderAdapter {
  const { id } = params;
  const baseUrl = normalizeBaseUrl(params.baseUrl);
  const cleanKey = params.apiKey.trim();
  const cleanModel = params.model.trim();

  const authHeaders = (): Record<string, string> => {
    const h: Record<string, string> = {};
    if (cleanKey) {
      h.Authorization = `Bearer ${cleanKey}`;
    }
    return h;
  };

  const ensureValidBaseUrl = () => {
    if (!baseUrl) {
      throw new ProviderError({
        kind: 'network_cors',
        title: 'Missing base URL',
        message: 'Enter a valid OpenAI-compatible base URL (for example, http://localhost:11434/v1) in Settings.',
      });
    }
    try {
      const parsed = new URL(baseUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('Protocol must be http or https');
      }
    } catch {
      throw new ProviderError({
        kind: 'network_cors',
        title: 'Invalid base URL',
        message: `"${baseUrl}" is not a valid http:// or https:// URL.`,
      });
    }
  };

  const sendCompletion = async (
    request: GenerateRequest,
    includeJsonFormat: boolean
  ): Promise<OpenAIChatResponse> => {
    const payload: Record<string, unknown> = {
      model: cleanModel,
      messages: [
        { role: 'system', content: request.system },
        { role: 'user', content: request.user },
      ],
      max_tokens: request.maxOutputTokens ?? 8192,
      ...(includeJsonFormat ? { response_format: { type: 'json_object' } } : {}),
    };

    return fetchJsonWithRetry<OpenAIChatResponse>({
      provider: id,
      url: `${baseUrl}/chat/completions`,
      init: {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders(),
        },
        body: JSON.stringify(payload),
      },
      signal: request.signal,
    });
  };

  return {
    id,

    async listModels(signal?: AbortSignal): Promise<ProviderModel[]> {
      ensureValidBaseUrl();
      const data = await fetchJsonWithRetry<OpenAIModelsResponse>({
        provider: id,
        url: `${baseUrl}/models`,
        init: {
          method: 'GET',
          headers: authHeaders(),
        },
        signal,
      });

      const models: ProviderModel[] = (data.data ?? [])
        .filter((item): item is { id: string; name?: string; context_length?: number } =>
          Boolean(item.id && typeof item.id === 'string')
        )
        .map((item) => ({
          id: item.id,
          label: item.name && item.name !== item.id ? `${item.name} (${item.id})` : item.id,
          contextLength: item.context_length,
        }));

      models.sort((a, b) => a.id.localeCompare(b.id));
      return models;
    },

    async generate(request: GenerateRequest): Promise<GenerateResult> {
      ensureValidBaseUrl();
      if (!cleanModel) {
        throw new ProviderError({
          kind: 'model',
          title: 'No model selected',
          message: 'Select or enter a model ID in Settings before running analysis.',
        });
      }

      let data: OpenAIChatResponse;
      if (request.jsonMode) {
        try {
          data = await sendCompletion(request, true);
        } catch (err) {
          // Some OpenAI-compatible servers or models reject response_format: json_object with HTTP 400.
          if (
            err instanceof ProviderError &&
            err.status === 400 &&
            /response_format|json_object|json mode/i.test(err.providerMessage ?? '')
          ) {
            data = await sendCompletion(request, false);
          } else {
            throw err;
          }
        }
      } else {
        data = await sendCompletion(request, false);
      }

      const choice = data.choices?.[0];
      if (!choice) {
        throw new ProviderError({
          kind: 'unknown',
          title: 'No response choice returned',
          message: `The ${id} API returned an empty choices array.`,
        });
      }

      const rawContent = choice.message?.content;
      const text =
        typeof rawContent === 'string'
          ? rawContent
          : Array.isArray(rawContent)
            ? rawContent
                .filter((part) => typeof part.text === 'string')
                .map((part) => part.text)
                .join('')
            : '';

      const finishReason = choice.finish_reason ?? undefined;
      const truncated = finishReason === 'length';

      if (!text.trim() && !truncated) {
        throw new ProviderError({
          kind: 'unknown',
          title: `Empty response from ${id}`,
          message: finishReason
            ? `Model stopped with reason "${finishReason}" and returned no text.`
            : 'The model returned empty content.',
          providerMessage: finishReason,
        });
      }

      return { text, truncated, finishReason };
    },
  };
}
