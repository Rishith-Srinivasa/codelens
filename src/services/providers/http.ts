import type { ProviderId } from '../../types/codelens';
import { classifyFetchError, classifyHttpError, ProviderError } from './errors';

export const DEFAULT_TIMEOUT_MS = 60_000;
export const MAX_RETRIES = 2;

export interface RequestOptions {
  provider: ProviderId;
  url: string;
  init: RequestInit;
  signal?: AbortSignal;
  timeoutMs?: number;
  maxRetries?: number;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function computeBackoffMs(attempt: number, retryAfterMs?: number): number {
  if (retryAfterMs !== undefined) return retryAfterMs;
  const base = 700 * Math.pow(2, attempt); // 700ms, 1400ms
  const jitter = Math.floor(Math.random() * 250);
  return base + jitter;
}

/**
 * Executes a fetch request with a per-attempt timeout, caller AbortSignal propagation,
 * and up to 2 retries with exponential backoff on HTTP 429 and 5xx responses.
 */
export async function fetchJsonWithRetry<T>(options: RequestOptions): Promise<T> {
  const {
    provider,
    url,
    init,
    signal: outerSignal,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    maxRetries = MAX_RETRIES,
  } = options;

  let lastError: ProviderError | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (outerSignal?.aborted) {
      throw classifyFetchError(provider, new Error('Aborted'), false, true);
    }

    const controller = new AbortController();
    let timedOut = false;

    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    const onOuterAbort = () => {
      controller.abort();
    };
    outerSignal?.addEventListener('abort', onOuterAbort, { once: true });

    try {
      const response = await fetch(url, {
        ...init,
        signal: controller.signal,
      });

      const bodyText = await response.text();
      if (!response.ok) {
        const err = classifyHttpError(provider, response.status, bodyText, response.headers);
        if (err.isRetryable && attempt < maxRetries) {
          lastError = err;
          clearTimeout(timeoutId);
          outerSignal?.removeEventListener('abort', onOuterAbort);
          await sleep(computeBackoffMs(attempt, err.retryAfterMs), outerSignal);
          continue;
        }
        throw err;
      }

      if (!bodyText.trim()) {
        throw new ProviderError({
          kind: 'unknown',
          title: 'Empty response from provider',
          message: `The ${provider} API returned an empty HTTP ${response.status} body.`,
          status: response.status,
        });
      }

      return JSON.parse(bodyText) as T;
    } catch (err) {
      if (err instanceof ProviderError) {
        throw err;
      }
      const userAborted = Boolean(outerSignal?.aborted);
      throw classifyFetchError(provider, err, timedOut && !userAborted, userAborted);
    } finally {
      clearTimeout(timeoutId);
      outerSignal?.removeEventListener('abort', onOuterAbort);
    }
  }

  throw (
    lastError ??
    new ProviderError({
      kind: 'unknown',
      title: 'Request failed after retries',
      message: `The ${provider} API request did not succeed after ${maxRetries + 1} attempts.`,
    })
  );
}
