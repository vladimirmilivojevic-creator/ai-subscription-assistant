export type RetryResult<T> = { value: T; attempts: number };

/**
 * Exponential backoff (300 ms, 600 ms, ...). Web flows fail for boring reasons
 * (slow render, a toast over the button), so every step gets a few tries
 * before the run counts as failed.
 */
export async function withRetry<T>(
  fn: (attempt: number) => Promise<T>,
  { attempts = 3, baseMs = 300 }: { attempts?: number; baseMs?: number } = {},
): Promise<RetryResult<T>> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return { value: await fn(attempt), attempts: attempt };
    } catch (err) {
      lastError = err;
      if (attempt < attempts) await new Promise((r) => setTimeout(r, baseMs * 2 ** (attempt - 1)));
    }
  }
  throw lastError;
}
