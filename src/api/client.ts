import createClient from 'openapi-fetch';
import { API_ROOT_URL } from '../config/env';
import type { paths } from './schema';

export interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
    details?: Record<string, unknown>;
    requestId?: string;
  };
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const apiClient = createClient<paths>({
  baseUrl: API_ROOT_URL,
});

export function toApiError(status: number, errorBody: unknown): ApiError {
  const payload = errorBody as ApiErrorPayload | undefined;
  const code = payload?.error?.code ?? 'INTERNAL_ERROR';
  const message = payload?.error?.message ?? 'Unexpected error occurred.';
  return new ApiError(status, code, message, payload?.error?.details);
}

const SESSION_KEY = 'wbj_booking_session';

export function getStoredBookingSession(): string | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { token: string; expiresAt: string };
    if (Date.parse(parsed.expiresAt) <= Date.now() + 30_000) {
      sessionStorage.removeItem(SESSION_KEY);
      return null;
    }
    return parsed.token;
  } catch {
    return null;
  }
}

export function setStoredBookingSession(token: string, expiresAt: string): void {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token, expiresAt }));
  } catch {
    // Ignore storage quota / private mode failures.
  }
}

export function clearStoredBookingSession(): void {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore
  }
}
