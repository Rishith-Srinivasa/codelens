import type { ProviderErrorKind, ProviderId } from '../../types/codelens';

export class ProviderError extends Error {
  readonly kind: ProviderErrorKind;
  readonly title: string;
  readonly status?: number;
  readonly providerMessage?: string;
  readonly isRetryable: boolean;
  readonly retryAfterMs?: number;

  constructor(params: {
    kind: ProviderErrorKind;
    title: string;
    message: string;
    status?: number;
    providerMessage?: string;
    isRetryable?: boolean;
    retryAfterMs?: number;
  }) {
    super(params.message);
    this.name = 'ProviderError';
    this.kind = params.kind;
    this.title = params.title;
    this.status = params.status;
    this.providerMessage = params.providerMessage;
    this.isRetryable = Boolean(params.isRetryable);
    this.retryAfterMs = params.retryAfterMs;
  }
}

export function extractProviderErrorMessage(bodyText: string): string | undefined {
  const trimmed = bodyText.trim();
  if (!trimmed) return undefined;

  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    // OpenAI / OpenRouter / Anthropic / Gemini common shapes
    const errObj = parsed.error as Record<string, unknown> | string | undefined;
    if (typeof errObj === 'string' && errObj.trim()) return errObj.trim();
    if (errObj && typeof errObj === 'object') {
      if (typeof errObj.message === 'string' && errObj.message.trim()) {
        return errObj.message.trim();
      }
      if (typeof errObj.status === 'string' && errObj.status.trim()) {
        return errObj.status.trim();
      }
    }
    if (typeof parsed.message === 'string' && parsed.message.trim()) {
      return parsed.message.trim();
    }
    if (typeof parsed.detail === 'string' && parsed.detail.trim()) {
      return parsed.detail.trim();
    }
  } catch {
    // Non-JSON error body
  }

  return trimmed.slice(0, 400);
}

function parseRetryAfterMs(headers: Headers): number | undefined {
  const raw = headers.get('retry-after');
  if (!raw) return undefined;
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(seconds * 1000, 15_000);
  }
  const dateMs = Date.parse(raw);
  if (Number.isFinite(dateMs)) {
    return Math.min(Math.max(0, dateMs - Date.now()), 15_000);
  }
  return undefined;
}

export function classifyHttpError(
  provider: ProviderId,
  status: number,
  bodyText: string,
  headers: Headers
): ProviderError {
  const providerMessage = extractProviderErrorMessage(bodyText);
  const lower = (providerMessage ?? '').toLowerCase();
  const suffix = providerMessage ? ` Provider message: ${providerMessage}` : '';

  if (
    status === 401 ||
    status === 403 ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key') ||
    lower.includes('incorrect api key') ||
    lower.includes('authentication')
  ) {
    return new ProviderError({
      kind: 'auth',
      title: 'Invalid API key or permission denied',
      message: `The provider rejected your API key (HTTP ${status}). Verify the key and provider selection in Settings.${suffix}`,
      status,
      providerMessage,
      isRetryable: false,
    });
  }

  if (
    status === 402 ||
    lower.includes('insufficient_quota') ||
    lower.includes('quota') ||
    lower.includes('billing') ||
    lower.includes('credit') ||
    lower.includes('exceeded your current')
  ) {
    return new ProviderError({
      kind: 'quota',
      title: 'Quota or billing limit exceeded',
      message: `Your account has insufficient quota or credits for this request (HTTP ${status}). Check billing on your provider dashboard.${suffix}`,
      status,
      providerMessage,
      isRetryable: false,
    });
  }

  if (status === 429) {
    return new ProviderError({
      kind: 'rate_limit',
      title: 'Rate limit reached',
      message: `The provider rate-limited this request (HTTP 429). Wait a moment and try again.${suffix}`,
      status,
      providerMessage,
      isRetryable: true,
      retryAfterMs: parseRetryAfterMs(headers),
    });
  }

  if (
    status === 404 ||
    (status === 400 &&
      (lower.includes('model') ||
        lower.includes('not found') ||
        lower.includes('no longer available') ||
        lower.includes('deprecated') ||
        lower.includes('retired')))
  ) {
    return new ProviderError({
      kind: 'model',
      title: 'Unknown or unavailable model',
      message: `The selected model could not be used (HTTP ${status}). Refresh the model list in Settings or choose a different model ID.${suffix}`,
      status,
      providerMessage,
      isRetryable: false,
    });
  }

  if (status >= 500 && status <= 599) {
    return new ProviderError({
      kind: 'server',
      title: 'Provider server error',
      message: `The provider returned a server error (HTTP ${status}).${suffix}`,
      status,
      providerMessage,
      isRetryable: true,
      retryAfterMs: parseRetryAfterMs(headers),
    });
  }

  return new ProviderError({
    kind: 'unknown',
    title: `Request failed (HTTP ${status})`,
    message: `Unexpected error from ${provider} (HTTP ${status}).${suffix}`,
    status,
    providerMessage,
    isRetryable: false,
  });
}

export function classifyFetchError(
  provider: ProviderId,
  err: unknown,
  timedOut: boolean,
  userAborted: boolean
): ProviderError {
  if (err instanceof ProviderError) return err;

  if (userAborted) {
    return new ProviderError({
      kind: 'aborted',
      title: 'Request cancelled',
      message: 'The analysis request was cancelled before it finished.',
      isRetryable: false,
    });
  }

  if (timedOut) {
    return new ProviderError({
      kind: 'timeout',
      title: 'Request timed out',
      message: `The ${provider} API did not respond in time. Try again, switch to a faster model, or reduce the input size.`,
      isRetryable: false,
    });
  }

  const rawMsg = err instanceof Error ? err.message : String(err);
  const corsHint =
    provider === 'openai'
      ? ' OpenAI’s API does not send browser CORS headers for direct frontend calls; consider using OpenRouter, Gemini, Anthropic, or a CORS-enabled proxy via Custom.'
      : provider === 'custom'
        ? ' Ensure your custom server is reachable and sends Access-Control-Allow-Origin and Access-Control-Allow-Headers CORS headers.'
        : ' This may be a network issue, offline connection, or browser CORS block.';

  return new ProviderError({
    kind: 'network_cors',
    title: 'Network or CORS failure',
    message: `Could not reach the ${provider} API from the browser.${corsHint}`,
    providerMessage: rawMsg,
    isRetryable: false,
  });
}
