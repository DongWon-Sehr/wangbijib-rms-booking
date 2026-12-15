import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, clearStoredBookingSession, getStoredBookingSession, setStoredBookingSession } from '../../src/api/client';
import { useBookingSession } from '../../src/api/useBookingSession';
import { TurnstileBox } from '../../src/components/ui/TurnstileBox';

const createBookingSession = vi.fn<(token: string) => Promise<string>>();
vi.mock('../../src/api/queries', () => ({
  createBookingSession: (token: string) => createBookingSession(token),
}));

let session: ReturnType<typeof useBookingSession>;
function Harness({ autoStart }: { autoStart: boolean }) {
  session = useBookingSession(autoStart);
  return (
    <>
      {!session.ready && <TurnstileBox onToken={session.onToken} resetSignal={session.resetSignal} />}
      <span data-testid="ready">{String(session.ready)}</span>
    </>
  );
}

let issued = 0;
function succeed() {
  createBookingSession.mockImplementation(async () => {
    issued += 1;
    const token = `sess-${issued}`;
    setStoredBookingSession(token, new Date(Date.now() + 30 * 60_000).toISOString());
    return token;
  });
}

describe('useBookingSession', () => {
  beforeEach(() => {
    clearStoredBookingSession();
    createBookingSession.mockReset();
    issued = 0;
  });

  it('creates the session from the real Turnstile token on start (no fake manage-/refresh- tokens)', async () => {
    succeed();
    render(<Harness autoStart />);
    await waitFor(() => expect(screen.getByTestId('ready')).toHaveTextContent('true'));
    expect(createBookingSession).toHaveBeenCalledTimes(1);
    expect(createBookingSession).toHaveBeenCalledWith('local-turnstile-token-0');
    expect(getStoredBookingSession()).toBe('sess-1');
  });

  it('does not start until asked when autoStart is false, and reuses a stored session', async () => {
    succeed();
    setStoredBookingSession('existing', new Date(Date.now() + 30 * 60_000).toISOString());
    render(<Harness autoStart={false} />);
    expect(screen.getByTestId('ready')).toHaveTextContent('true');
    await expect(session.ensure()).resolves.toBe('existing');
    expect(createBookingSession).not.toHaveBeenCalled();
  });

  it('refresh() (401) re-runs Turnstile and issues a new session', async () => {
    succeed();
    render(<Harness autoStart />);
    await waitFor(() => expect(screen.getByTestId('ready')).toHaveTextContent('true'));

    // Sync act flushes the re-render that mounts a fresh widget, which then emits the new token.
    let pending!: Promise<string>;
    act(() => {
      pending = session.refresh();
    });
    await act(async () => {
      await expect(pending).resolves.toBe('sess-2');
    });
    expect(createBookingSession).toHaveBeenCalledTimes(2);
    for (const [token] of createBookingSession.mock.calls) {
      expect(token).toMatch(/^local-turnstile-token-/);
    }
    expect(screen.getByTestId('ready')).toHaveTextContent('true');
  });

  it('shares one in-flight request between concurrent callers', async () => {
    succeed();
    render(<Harness autoStart={false} />);
    clearStoredBookingSession();
    let all!: Promise<string[]>;
    act(() => {
      all = Promise.all([session.refresh(), session.ensure(), session.refresh()]);
    });
    let results: string[] = [];
    await act(async () => {
      results = await all;
    });
    expect(results).toEqual(['sess-1', 'sess-1', 'sess-1']);
    expect(createBookingSession).toHaveBeenCalledTimes(1);
  });

  it('exposes the error and retries with a reset widget token after a failure', async () => {
    createBookingSession.mockRejectedValueOnce(new ApiError(422, 'TURNSTILE_FAILED', 'bad'));
    render(<Harness autoStart />);
    await waitFor(() => expect(session.error).toBeInstanceOf(ApiError));
    expect(screen.getByTestId('ready')).toHaveTextContent('false');

    succeed();
    let pending!: Promise<string>;
    act(() => {
      pending = session.refresh();
    });
    await act(async () => {
      await pending;
    });
    expect(createBookingSession).toHaveBeenLastCalledWith('local-turnstile-token-1');
    expect(session.error).toBeNull();
    expect(screen.getByTestId('ready')).toHaveTextContent('true');
  });

  it('a widget error / expiry while waiting fails the call (error banner + retry) instead of loading forever', async () => {
    succeed();
    let bare!: ReturnType<typeof useBookingSession>;
    function NoWidget() {
      bare = useBookingSession(false);
      return null;
    }
    render(<NoWidget />);
    let pending!: Promise<string>;
    act(() => {
      pending = bare.refresh();
    });
    act(() => bare.onToken(''));
    await act(async () => {
      await expect(pending).rejects.toThrow('TURNSTILE_FAILED');
    });
    expect(bare.error).toBeInstanceOf(Error);
    expect(createBookingSession).not.toHaveBeenCalled();

    // The retry resets the failed widget and goes through with its next token.
    const resetBefore = bare.resetSignal;
    act(() => {
      pending = bare.refresh();
    });
    expect(bare.resetSignal).toBe(resetBefore + 1);
    act(() => bare.onToken('tok-2'));
    await act(async () => {
      await expect(pending).resolves.toBe('sess-1');
    });
    expect(createBookingSession).toHaveBeenCalledWith('tok-2');
    expect(bare.error).toBeNull();
  });
});
