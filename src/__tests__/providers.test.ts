import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAnthropicAdapter } from '../services/providers/anthropic';
import { createGeminiAdapter } from '../services/providers/gemini';
import { createOpenAICompatibleAdapter } from '../services/providers/openaiCompatible';
import {
  classifyFetchError,
  classifyHttpError,
  ProviderError,
} from '../services/providers/errors';
import {
  clearSavedProviderConfig,
  loadSavedProviderConfig,
  saveProviderConfig,
  suggestProviderFromKey,
} from '../services/providers';

const jsonResponse = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('suggestProviderFromKey', () => {
  it('suggests the right provider from key prefix without enforcing it', () => {
    expect(suggestProviderFromKey('AIzaSyTest123')).toBe('gemini');
    expect(suggestProviderFromKey('sk-ant-api03-test')).toBe('anthropic');
    expect(suggestProviderFromKey('sk-or-v1-test')).toBe('openrouter');
    expect(suggestProviderFromKey('sk-proj-test')).toBe('openai');
    expect(suggestProviderFromKey('custom-token')).toBeNull();
    expect(suggestProviderFromKey('')).toBeNull();
  });
});

describe('Gemini adapter', () => {
  it('sends API key in x-goog-api-key header and never in the URL', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse({
        candidates: [
          {
            content: { parts: [{ text: '{"ok":true}' }] },
            finishReason: 'STOP',
          },
        ],
      })
    );

    const adapter = createGeminiAdapter('AIza-secret-key', 'gemini-pro-latest');
    const result = await adapter.generate({
      system: 'sys',
      user: 'usr',
      jsonMode: true,
    });

    expect(result).toEqual({ text: '{"ok":true}', truncated: false, finishReason: 'STOP' });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(String(url)).not.toContain('key=');
    expect(String(url)).not.toContain('AIza-secret-key');
    expect((init?.headers as Record<string, string>)['x-goog-api-key']).toBe('AIza-secret-key');
  });

  it('lists models using x-goog-api-key header and filters non-generateContent models', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse({
        models: [
          {
            name: 'models/gemini-model-a',
            displayName: 'Gemini A',
            supportedGenerationMethods: ['generateContent'],
          },
          {
            name: 'models/embedding-001',
            displayName: 'Embedding',
            supportedGenerationMethods: ['embedContent'],
          },
        ],
      })
    );

    const adapter = createGeminiAdapter('AIza-test', '');
    const models = await adapter.listModels();

    expect(models).toHaveLength(1);
    expect(models[0].id).toBe('gemini-model-a');
    expect(String(fetchSpy.mock.calls[0][0])).not.toContain('AIza-test');
  });

  it('flags MAX_TOKENS responses as truncated', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse({
        candidates: [
          {
            content: { parts: [{ text: '{"partial":' }] },
            finishReason: 'MAX_TOKENS',
          },
        ],
      })
    );

    const adapter = createGeminiAdapter('AIza-test', 'gemini-model-a');
    const result = await adapter.generate({ system: 's', user: 'u' });
    expect(result.truncated).toBe(true);
    expect(result.finishReason).toBe('MAX_TOKENS');
  });
});

describe('Anthropic adapter', () => {
  it('sends required browser access, version, and x-api-key headers', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse({
        content: [{ type: 'text', text: '{"ok":true}' }],
        stop_reason: 'end_turn',
      })
    );

    const adapter = createAnthropicAdapter('sk-ant-secret', 'claude-sonnet-test');
    const result = await adapter.generate({ system: 'sys', user: 'usr', jsonMode: true });

    expect(result.text).toBe('{"ok":true}');
    expect(result.truncated).toBe(false);

    const headers = fetchSpy.mock.calls[0][1]?.headers as Record<string, string>;
    expect(headers['x-api-key']).toBe('sk-ant-secret');
    expect(headers['anthropic-version']).toBe('2023-06-01');
    expect(headers['anthropic-dangerous-direct-browser-access']).toBe('true');

    const body = JSON.parse(String(fetchSpy.mock.calls[0][1]?.body)) as Record<string, unknown>;
    expect(body.max_tokens).toBeGreaterThan(0);
    expect(body.temperature).toBeUndefined();
  });

  it('flags max_tokens stop_reason as truncated', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse({
        content: [{ type: 'text', text: '{"cut":' }],
        stop_reason: 'max_tokens',
      })
    );

    const adapter = createAnthropicAdapter('sk-ant-secret', 'claude-sonnet-test');
    const result = await adapter.generate({ system: 's', user: 'u' });
    expect(result.truncated).toBe(true);
  });

  it('throws on refusal stop_reason', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse({
        content: [],
        stop_reason: 'refusal',
      })
    );

    const adapter = createAnthropicAdapter('sk-ant-secret', 'claude-sonnet-test');
    await expect(adapter.generate({ system: 's', user: 'u' })).rejects.toThrow(/refusal/i);
  });
});

describe('OpenAI-compatible adapter (OpenAI / OpenRouter / Custom)', () => {
  it('calls chat/completions with Bearer auth and json_object response_format', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse({
        choices: [{ message: { content: '{"ok":true}' }, finish_reason: 'stop' }],
      })
    );

    const adapter = createOpenAICompatibleAdapter({
      id: 'openrouter',
      baseUrl: 'https://openrouter.ai/api/v1/',
      apiKey: 'sk-or-test',
      model: 'test/model',
    });

    const result = await adapter.generate({ system: 'sys', user: 'usr', jsonMode: true });
    expect(result).toEqual({ text: '{"ok":true}', truncated: false, finishReason: 'stop' });

    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer sk-or-test');
    const body = JSON.parse(String(init?.body)) as { response_format?: { type: string } };
    expect(body.response_format?.type).toBe('json_object');
  });

  it('retries without response_format if a custom server rejects it with HTTP 400', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        jsonResponse({ error: { message: 'response_format json_object not supported' } }, 400)
      )
      .mockResolvedValueOnce(
        jsonResponse({
          choices: [{ message: { content: '{"ok":true}' }, finish_reason: 'stop' }],
        })
      );

    const adapter = createOpenAICompatibleAdapter({
      id: 'custom',
      baseUrl: 'http://localhost:11434/v1',
      apiKey: '',
      model: 'local-model',
    });

    const result = await adapter.generate({ system: 's', user: 'u', jsonMode: true });
    expect(result.text).toBe('{"ok":true}');
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    const secondBody = JSON.parse(String(fetchSpy.mock.calls[1][1]?.body)) as Record<string, unknown>;
    expect(secondBody.response_format).toBeUndefined();
  });

  it('flags length finish_reason as truncated', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse({
        choices: [{ message: { content: '{"a":1' }, finish_reason: 'length' }],
      })
    );

    const adapter = createOpenAICompatibleAdapter({
      id: 'openai',
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'sk-test',
      model: 'gpt-test',
    });

    const result = await adapter.generate({ system: 's', user: 'u' });
    expect(result.truncated).toBe(true);
  });

  it('retries 429/5xx at most twice (3 total attempts) before throwing', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() =>
      Promise.resolve(
        jsonResponse({ error: { message: 'Rate limit exceeded' } }, 429, { 'retry-after': '0' })
      )
    );

    const adapter = createOpenAICompatibleAdapter({
      id: 'openrouter',
      baseUrl: 'https://openrouter.ai/api/v1',
      apiKey: 'sk-or-test',
      model: 'test/model',
    });

    await expect(adapter.generate({ system: 's', user: 'u' })).rejects.toMatchObject({
      kind: 'rate_limit',
    });
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });
});

describe('Error classification', () => {
  const headers = new Headers();

  it('distinguishes auth, quota, model, rate_limit, server, timeout, and network/CORS errors', () => {
    expect(
      classifyHttpError('gemini', 401, JSON.stringify({ error: { message: 'API key not valid' } }), headers).kind
    ).toBe('auth');

    expect(
      classifyHttpError('openai', 429, JSON.stringify({ error: { message: 'Rate limit' } }), headers).kind
    ).toBe('rate_limit');

    expect(
      classifyHttpError('openai', 402, JSON.stringify({ error: { message: 'insufficient_quota' } }), headers).kind
    ).toBe('quota');

    expect(
      classifyHttpError('gemini', 404, JSON.stringify({ error: { message: 'model not found' } }), headers).kind
    ).toBe('model');

    expect(
      classifyHttpError('anthropic', 503, JSON.stringify({ error: { message: 'Overloaded' } }), headers).kind
    ).toBe('server');

    expect(classifyFetchError('openai', new TypeError('Failed to fetch'), false, false).kind).toBe(
      'network_cors'
    );
    expect(classifyFetchError('openai', new Error('Abort'), true, false).kind).toBe('timeout');
    expect(classifyFetchError('openai', new Error('Abort'), false, true).kind).toBe('aborted');
  });

  it('includes provider message in the thrown ProviderError', () => {
    const err = classifyHttpError(
      'gemini',
      404,
      JSON.stringify({ error: { message: 'models/retired-model is not found' } }),
      headers
    );
    expect(err).toBeInstanceOf(ProviderError);
    expect(err.providerMessage).toContain('models/retired-model is not found');
    expect(err.message).toContain('models/retired-model is not found');
  });
});

describe('Provider config persistence', () => {
  it('does not persist keys when rememberOnDevice is false', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });

    saveProviderConfig({
      provider: 'gemini',
      apiKey: 'AIza-ephemeral',
      model: 'm1',
      customBaseUrl: '',
      rememberOnDevice: false,
    });
    expect(store.size).toBe(0);
    expect(loadSavedProviderConfig().apiKey).toBe('');

    saveProviderConfig({
      provider: 'gemini',
      apiKey: 'AIza-saved',
      model: 'm1',
      customBaseUrl: '',
      rememberOnDevice: true,
    });
    expect(loadSavedProviderConfig().apiKey).toBe('AIza-saved');

    clearSavedProviderConfig();
    expect(loadSavedProviderConfig().apiKey).toBe('');
    vi.unstubAllGlobals();
  });
});
