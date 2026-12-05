import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/api/client';
import { retryWhileInProgress } from '../../src/api/idempotency';

const inProgress = () => new ApiError(409, 'IDEMPOTENCY_IN_PROGRESS', 'busy');

describe('retryWhileInProgress', () => {
  it('retries IDEMPOTENCY_IN_PROGRESS and returns the eventual result', async () => {
    const call = vi.fn().mockRejectedValueOnce(inProgress()).mockRejectedValueOnce(inProgress()).mockResolvedValue('ok');
    await expect(retryWhileInProgress(call, { delayMs: 0 })).resolves.toBe('ok');
    expect(call).toHaveBeenCalledTimes(3);
  });

  it('gives up after the retry budget', async () => {
    const call = vi.fn().mockRejectedValue(inProgress());
    await expect(retryWhileInProgress(call, { retries: 2, delayMs: 0 })).rejects.toMatchObject({
      code: 'IDEMPOTENCY_IN_PROGRESS',
    });
    expect(call).toHaveBeenCalledTimes(3);
  });

  it('does not retry other errors such as IDEMPOTENCY_MISMATCH', async () => {
    const call = vi.fn().mockRejectedValue(new ApiError(409, 'IDEMPOTENCY_MISMATCH', 'changed'));
    await expect(retryWhileInProgress(call, { delayMs: 0 })).rejects.toMatchObject({ code: 'IDEMPOTENCY_MISMATCH' });
    expect(call).toHaveBeenCalledTimes(1);
  });
});
