import { ApiError } from './client';

/**
 * Retries `409 IDEMPOTENCY_IN_PROGRESS` with the SAME Idempotency-Key after a short wait (booking-spec.md 6.4).
 * Every other error (including IDEMPOTENCY_MISMATCH, which needs a new key) is rethrown to the caller.
 */
export async function retryWhileInProgress<T>(
  call: () => Promise<T>,
  { retries = 3, delayMs = 1500 }: { retries?: number; delayMs?: number } = {},
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await call();
    } catch (err) {
      if (!(err instanceof ApiError) || err.code !== 'IDEMPOTENCY_IN_PROGRESS' || attempt >= retries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}
