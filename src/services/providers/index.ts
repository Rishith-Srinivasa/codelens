import type { ProviderAdapter, ProviderConfig, ProviderId, ProviderModel } from '../../types/codelens';
import { createAnthropicAdapter } from './anthropic';
import { createGeminiAdapter } from './gemini';
import { createOpenAICompatibleAdapter } from './openaiCompatible';

export interface ProviderMeta {
  id: ProviderId;
  label: string;
  keyPlaceholder: string;
  keyDocsUrl: string;
  baseUrl?: string;
  browserNote?: string;
  requiresKey: boolean;
}

export const PROVIDER_LIST: ProviderMeta[] = [
  {
    id: 'gemini',
    label: 'Google Gemini',
    keyPlaceholder: 'AIza...',
    keyDocsUrl: 'https://aistudio.google.com/apikey',
    requiresKey: true,
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    keyPlaceholder: 'sk-or-v1-...',
    keyDocsUrl: 'https://openrouter.ai/keys',
    baseUrl: 'https://openrouter.ai/api/v1',
    requiresKey: true,
  },
  {
    id: 'anthropic',
    label: 'Anthropic',
    keyPlaceholder: 'sk-ant-...',
    keyDocsUrl: 'https://console.anthropic.com/settings/keys',
    browserNote: 'Sends anthropic-dangerous-direct-browser-access: true for direct browser calls.',
    requiresKey: true,
  },
  {
    id: 'openai',
    label: 'OpenAI',
    keyPlaceholder: 'sk-...',
    keyDocsUrl: 'https://platform.openai.com/api-keys',
    baseUrl: 'https://api.openai.com/v1',
    browserNote:
      'Note: api.openai.com may block direct browser requests via CORS. If blocked, use OpenRouter or a CORS-enabled proxy via Custom.',
    requiresKey: true,
  },
  {
    id: 'custom',
    label: 'Custom (OpenAI-compatible)',
    keyPlaceholder: 'Optional or provider key',
    keyDocsUrl: '',
    browserNote:
      'Your server must allow browser (CORS) requests with Access-Control-Allow-Origin and Access-Control-Allow-Headers (Content-Type, Authorization).',
    requiresKey: false,
  },
];

export const PROVIDER_META: Record<ProviderId, ProviderMeta> = Object.fromEntries(
  PROVIDER_LIST.map((p) => [p.id, p])
) as Record<ProviderId, ProviderMeta>;

export function suggestProviderFromKey(apiKey: string): ProviderId | null {
  const key = apiKey.trim();
  if (!key) return null;
  if (key.startsWith('AIza')) return 'gemini';
  if (key.startsWith('sk-ant-')) return 'anthropic';
  if (key.startsWith('sk-or-')) return 'openrouter';
  if (key.startsWith('sk-')) return 'openai';
  return null;
}

export function createProviderAdapter(config: ProviderConfig): ProviderAdapter {
  switch (config.provider) {
    case 'gemini':
      return createGeminiAdapter(config.apiKey, config.model);
    case 'anthropic':
      return createAnthropicAdapter(config.apiKey, config.model);
    case 'openai':
      return createOpenAICompatibleAdapter({
        id: 'openai',
        baseUrl: PROVIDER_META.openai.baseUrl!,
        apiKey: config.apiKey,
        model: config.model,
      });
    case 'openrouter':
      return createOpenAICompatibleAdapter({
        id: 'openrouter',
        baseUrl: PROVIDER_META.openrouter.baseUrl!,
        apiKey: config.apiKey,
        model: config.model,
      });
    case 'custom':
      return createOpenAICompatibleAdapter({
        id: 'custom',
        baseUrl: config.customBaseUrl,
        apiKey: config.apiKey,
        model: config.model,
      });
  }
}

export function isConfigReady(config: ProviderConfig): boolean {
  if (!config.model.trim()) return false;
  if (config.provider === 'custom') {
    return Boolean(config.customBaseUrl.trim());
  }
  return Boolean(config.apiKey.trim());
}

export async function testProviderConnection(
  config: ProviderConfig,
  signal?: AbortSignal
): Promise<{ models: ProviderModel[]; message: string }> {
  const adapter = createProviderAdapter(config);
  const models = await adapter.listModels(signal);
  if (config.model.trim()) {
    const res = await adapter.generate({
      system: 'Reply with the single word OK.',
      user: 'ping',
      signal,
      jsonMode: false,
      maxOutputTokens: 16,
    });
    return {
      models,
      message: `Connected successfully (${models.length} model${models.length === 1 ? '' : 's'} available). Test reply: "${res.text.trim().slice(0, 40)}"`,
    };
  }
  return {
    models,
    message: `Connected successfully. Loaded ${models.length} model${models.length === 1 ? '' : 's'}. Select a model to run analysis.`,
  };
}

const STORAGE_KEY = 'codelens_provider_config_v2';
const LEGACY_STORAGE_KEY = 'codelens_llm_config';

export function getEmptyConfig(): ProviderConfig {
  return {
    provider: 'gemini',
    apiKey: '',
    model: '',
    customBaseUrl: '',
    rememberOnDevice: false,
  };
}

export function loadSavedProviderConfig(): ProviderConfig {
  try {
    // Clean up old v1 config that persisted keys automatically without opt-in
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getEmptyConfig();
    const parsed = JSON.parse(raw) as Partial<ProviderConfig>;
    if (!parsed.rememberOnDevice) return getEmptyConfig();

    const validProvider: ProviderId =
      parsed.provider && parsed.provider in PROVIDER_META ? parsed.provider : 'gemini';

    return {
      provider: validProvider,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      model: typeof parsed.model === 'string' ? parsed.model : '',
      customBaseUrl: typeof parsed.customBaseUrl === 'string' ? parsed.customBaseUrl : '',
      rememberOnDevice: true,
    };
  } catch {
    return getEmptyConfig();
  }
}

export function saveProviderConfig(config: ProviderConfig): void {
  try {
    if (config.rememberOnDevice) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Ignore storage unavailability (e.g., private browsing quota)
  }
}

export function clearSavedProviderConfig(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
