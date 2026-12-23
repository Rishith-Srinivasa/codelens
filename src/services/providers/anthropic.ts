import type {
  GenerateRequest,
  GenerateResult,
  ProviderAdapter,
  ProviderModel,
} from '../../types/codelens';
import { ProviderError } from './errors';
import { fetchJsonWithRetry } from './http';

const ANTHROPIC_BASE_URL = 'https://api.anthropic.com/v1';
const ANTHROPIC_VERSION = '2023-06-01';

interface AnthropicModelsResponse {
  data?: Array<{
    id?: string;
    display_name?: string;
  }>;
  has_more?: boolean;
  last_id?: string;
}

interface AnthropicMessagesResponse {
  content?: Array<{
    type?: string;
    text?: string;
  }>;
  stop_reason?: string | null;
}

export function createAnthropicAdapter(apiKey: string, model: string): ProviderAdapter {
  const cleanKey = apiKey.trim();
  const cleanModel = model.trim();

  const headers = (includeJsonContentType: boolean): Record<string, string> => ({
    ...(includeJsonContentType ? { 'Content-Type': 'application/json' } : {}),
    'x-api-key': cleanKey,
    'anthropic-version': ANTHROPIC_VERSION,
    'anthropic-dangerous-direct-browser-access': 'true',
  });

  return {
    id: 'anthropic',

    async listModels(signal?: AbortSignal): Promise<ProviderModel[]> {
      const models: ProviderModel[] = [];
      let afterId: string | undefined;

      for (let page = 0; page < 5; page++) {
        const query = afterId
          ? `?limit=100&after_id=${encodeURIComponent(afterId)}`
          : '?limit=100';

        const data = await fetchJsonWithRetry<AnthropicModelsResponse>({
          provider: 'anthropic',
          url: `${ANTHROPIC_BASE_URL}/models${query}`,
          init: {
            method: 'GET',
            headers: headers(false),
          },
          signal,
        });

        for (const item of data.data ?? []) {
          if (!item.id) continue;
          models.push({
            id: item.id,
            label: item.display_name ? `${item.display_name} (${item.id})` : item.id,
          });
        }

        if (!data.has_more || !data.last_id) break;
        afterId = data.last_id;
      }

      models.sort((a, b) => a.id.localeCompare(b.id));
      return models;
    },

    async generate(request: GenerateRequest): Promise<GenerateResult> {
      if (!cleanModel) {
        throw new ProviderError({
          kind: 'model',
          title: 'No model selected',
          message: 'Select or enter an Anthropic model ID in Settings before running analysis.',
        });
      }

      // Note: temperature is omitted for compatibility with newer Anthropic API versions.
      const data = await fetchJsonWithRetry<AnthropicMessagesResponse>({
        provider: 'anthropic',
        url: `${ANTHROPIC_BASE_URL}/messages`,
        init: {
          method: 'POST',
          headers: headers(true),
          body: JSON.stringify({
            model: cleanModel,
            max_tokens: request.maxOutputTokens ?? 8192,
            system: request.system,
            messages: [{ role: 'user', content: request.user }],
          }),
        },
        signal: request.signal,
      });

      const stopReason = data.stop_reason ?? undefined;
      if (stopReason === 'refusal') {
        throw new ProviderError({
          kind: 'unknown',
          title: 'Request refused by model',
          message: 'Anthropic returned stop_reason "refusal" for this input.',
          providerMessage: 'refusal',
        });
      }

      const text = (data.content ?? [])
        .filter((block) => block.type === 'text' && typeof block.text === 'string')
        .map((block) => block.text)
        .join('');

      const truncated = stopReason === 'max_tokens';

      if (!text.trim() && !truncated) {
        throw new ProviderError({
          kind: 'unknown',
          title: 'Empty response from Anthropic',
          message: stopReason
            ? `Anthropic stopped with reason "${stopReason}" and returned no text.`
            : 'Anthropic returned no text content.',
          providerMessage: stopReason,
        });
      }

      return { text, truncated, finishReason: stopReason };
    },
  };
}
