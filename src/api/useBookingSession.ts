import { useCallback, useEffect, useRef, useState } from 'react';
import { clearStoredBookingSession, getStoredBookingSession } from './client';
import { createBookingSession } from './queries';

/**
 * Booking session backed by a real Turnstile token (booking-spec.md Step 2 "0) 봇 검증 및 예약 세션").
 * Render `<TurnstileBox onToken={session.onToken} resetSignal={session.resetSignal} />` while `!session.ready`.
 * `ensure()` returns the stored session or waits for a fresh Turnstile token and creates one;
 * `refresh()` (401 BOOKING_SESSION_REQUIRED) always re-runs Turnstile. Concurrent calls share one request.
 */
export function useBookingSession(autoStart: boolean) {
  const [ready, setReady] = useState(() => Boolean(getStoredBookingSession()));
  const [resetSignal, setResetSignal] = useState(0);
  const [error, setError] = useState<unknown>(null);
  const readyRef = useRef(ready);
  const unusedTokenRef = useRef('');
  const waitersRef = useRef<Array<{ resolve: (token: string) => void; reject: (err: Error) => void }>>([]);
  const inFlightRef = useRef<Promise<string> | null>(null);
  // Whether the mounted widget already handed out its token (Turnstile tokens are single-use).
  const consumedRef = useRef(false);

  const markReady = (value: boolean) => {
    readyRef.current = value;
    setReady(value);
  };

  const onToken = useCallback((token: string) => {
    const waiters = waitersRef.current.splice(0);
    if (!token) {
      // Widget error / expiry: fail the waiting call so the TURNSTILE_FAILED banner + retry shows, not endless loading.
      unusedTokenRef.current = '';
      if (waiters.length > 0) consumedRef.current = true; // the retry must reset the widget
      waiters.forEach((w) => w.reject(new Error('TURNSTILE_FAILED')));
      return;
    }
    if (waiters.length === 0) {
      unusedTokenRef.current = token;
      return;
    }
    waiters.forEach((w) => w.resolve(token));
  }, []);

  const nextTurnstileToken = useCallback((): Promise<string> => {
    if (unusedTokenRef.current) {
      const token = unusedTokenRef.current;
      unusedTokenRef.current = '';
      consumedRef.current = true;
      return Promise.resolve(token);
    }
    const promise = new Promise<string>((resolve, reject) =>
      waitersRef.current.push({
        resolve: (token) => {
          consumedRef.current = true;
          resolve(token);
        },
        reject,
      }),
    );
    if (readyRef.current) {
      // Mounting the widget runs a fresh challenge.
      consumedRef.current = false;
      markReady(false);
    } else if (consumedRef.current) {
      // Widget is mounted but its token was already used: reset it for a new one.
      setResetSignal((n) => n + 1);
    }
    // Otherwise the freshly mounted widget is still producing its first token.
    return promise;
  }, []);

  const refresh = useCallback((): Promise<string> => {
    if (inFlightRef.current) return inFlightRef.current;
    const run = (async () => {
      clearStoredBookingSession();
      setError(null);
      try {
        const turnstileToken = await nextTurnstileToken();
        const sessionToken = await createBookingSession(turnstileToken);
        markReady(true);
        return sessionToken;
      } catch (err) {
        markReady(false);
        setError(err);
        throw err;
      } finally {
        inFlightRef.current = null;
      }
    })();
    inFlightRef.current = run;
    return run;
  }, [nextTurnstileToken]);

  const ensure = useCallback(
    async (): Promise<string> => getStoredBookingSession() ?? refresh(),
    [refresh],
  );

  useEffect(() => {
    if (autoStart && !getStoredBookingSession()) {
      ensure().catch(() => {
        // Surfaced through `error`.
      });
    }
  }, [autoStart, ensure]);

  return { ready, error, resetSignal, onToken, ensure, refresh };
}
