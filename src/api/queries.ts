import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  apiClient,
  clearStoredBookingSession,
  getStoredBookingSession,
  setStoredBookingSession,
  toApiError,
} from './client';
import { API_ROOT_URL } from '../config/env';
import type { paths } from './schema';
import { DEFAULT_DEPOSIT_TIERS, type DepositTier } from '../utils/policy';

export type PublicBranch =
  paths['/api/v1/public/branches']['get']['responses'][200]['content']['application/json']['data'][number];
export type AvailabilityData =
  paths['/api/v1/public/branches/{slug}/availability']['get']['responses'][200]['content']['application/json']['data'];
export type CreateReservationBody =
  paths['/api/v1/public/reservations']['post']['requestBody']['content']['application/json'];
export type CreateReservationData =
  paths['/api/v1/public/reservations']['post']['responses'][201]['content']['application/json']['data'];
export type ManageDetail =
  paths['/api/v1/public/manage/{token}']['get']['responses'][200]['content']['application/json']['data'];
export type PatchManageBody =
  paths['/api/v1/public/manage/{token}']['patch']['requestBody']['content']['application/json'];
export type PatchManageData =
  paths['/api/v1/public/manage/{token}']['patch']['responses'][200]['content']['application/json']['data'];
export type ReauthorizationData = Extract<PatchManageData, { requiresAdditionalDeposit: true }>;
export type CancelManageData =
  paths['/api/v1/public/manage/{token}/cancel']['post']['responses'][200]['content']['application/json']['data'];

function unwrap<T>(res: { data?: { data: T }; error?: unknown; response: Response }): T {
  if (!res.data || res.error !== undefined) {
    throw toApiError(res.response.status, res.error);
  }
  return res.data.data;
}

export async function fetchBranches(): Promise<PublicBranch[]> {
  return unwrap(await apiClient.GET('/api/v1/public/branches'));
}

export async function createBookingSession(turnstileToken: string): Promise<string> {
  const data = unwrap(
    await apiClient.POST('/api/v1/public/booking-session', {
      body: { turnstileToken },
    }),
  );
  setStoredBookingSession(data.bookingSessionToken, data.expiresAt);
  return data.bookingSessionToken;
}

export async function fetchAvailability(
  slug: string,
  date: string,
  pax: number,
  refreshSession?: () => Promise<string>,
  manageToken?: string,
): Promise<AvailabilityData> {
  let token = getStoredBookingSession();
  if (!token && refreshSession) {
    token = await refreshSession();
  }

  const call = (sessionToken: string | null) =>
    apiClient.GET('/api/v1/public/branches/{slug}/availability', {
      params: {
        path: { slug },
        query: { date, pax },
        // The manage token lets the server open the booking's own date beyond a shortened window.
        header: { ...(sessionToken ? { 'x-booking-session': sessionToken } : {}), ...(manageToken ? { 'x-manage-token': manageToken } : {}) },
      },
    });

  let res = await call(token);
  if (res.response.status === 401 && refreshSession) {
    clearStoredBookingSession();
    const renewed = await refreshSession();
    res = await call(renewed);
  }
  return unwrap(res);
}

export async function createReservation(
  body: CreateReservationBody,
  idempotencyKey: string,
  refreshSession?: () => Promise<string>,
): Promise<CreateReservationData & { clockOffsetMs: number }> {
  let token = getStoredBookingSession();
  if (!token && refreshSession) {
    token = await refreshSession();
  }

  const call = (sessionToken: string | null) =>
    apiClient.POST('/api/v1/public/reservations', {
      params: {
        header: {
          'idempotency-key': idempotencyKey,
          ...(sessionToken ? { 'x-booking-session': sessionToken } : {}),
        },
      },
      body,
    });

  let res = await call(token);
  if (res.response.status === 401 && refreshSession) {
    clearStoredBookingSession();
    const renewed = await refreshSession();
    res = await call(renewed);
  }
  return { ...unwrap(res), clockOffsetMs: clockOffsetFrom(res.response) };
}

/**
 * Server clock minus device clock from the HTTP Date header (booking-spec.md Step 4 "3.").
 * Cross-origin the header is only readable if the API lists it in Access-Control-Expose-Headers; otherwise 0.
 */
export function clockOffsetFrom(response: Response, now = Date.now()): number {
  const serverMs = Date.parse(response.headers.get('date') ?? '');
  return Number.isNaN(serverMs) ? 0 : serverMs - now;
}

export async function fetchManageDetail(token: string): Promise<ManageDetail> {
  return unwrap(
    await apiClient.GET('/api/v1/public/manage/{token}', {
      params: { path: { token } },
    }),
  );
}

export async function patchManageReservation(
  token: string,
  body: PatchManageBody,
): Promise<PatchManageData & { clockOffsetMs: number }> {
  const res = await apiClient.PATCH('/api/v1/public/manage/{token}', {
    params: { path: { token } },
    body,
  });
  // Clock offset corrects the 10-minute re-authorization timer like Step 4.
  return { ...unwrap(res), clockOffsetMs: clockOffsetFrom(res.response) };
}

export async function authorizeAdditionalDeposit(token: string, orderId: string, idempotencyKey: string) {
  return unwrap(
    await apiClient.POST('/api/v1/public/manage/{token}/payment/authorize-additional', {
      params: { path: { token } },
      headers: { 'Idempotency-Key': idempotencyKey },
      body: { orderId },
    }),
  );
}

export async function cancelManageReservation(
  token: string,
  idempotencyKey: string,
  reason?: string,
): Promise<CancelManageData> {
  return unwrap(
    await apiClient.POST('/api/v1/public/manage/{token}/cancel', {
      params: {
        path: { token },
        header: { 'idempotency-key': idempotencyKey },
      },
      body: reason ? { reason } : {},
    }),
  );
}

export async function lookupReservation(body: {
  reservationCode: string;
  guestEmail?: string;
  guestPhone?: string;
  turnstileToken: string;
}) {
  return unwrap(
    await apiClient.POST('/api/v1/public/manage/lookup', {
      body,
    }),
  );
}

export async function resendManageLinks(body: { guestEmail: string; turnstileToken: string }) {
  return unwrap(
    await apiClient.POST('/api/v1/public/manage/resend-link', {
      body,
    }),
  );
}

export async function authorizeDeposit(
  reservationCode: string,
  orderId: string,
  idempotencyKey: string,
) {
  return unwrap(
    await apiClient.POST('/api/v1/public/reservations/{code}/payment/authorize', {
      params: { path: { code: reservationCode } },
      headers: { 'Idempotency-Key': idempotencyKey },
      body: { orderId },
    }),
  );
}

/**
 * Frees a PENDING_PAYMENT hold early (Step 4 left). Best effort: every error is ignored, including an
 * API without this route yet. `keepalive` lets the request outlive the page on pagehide.
 */
export function releasePendingHold(reservationCode: string, pendingToken: string, keepalive = false): void {
  // Plain fetch, called synchronously: openapi-fetch starts the request a tick later, too late inside pagehide.
  fetch(`${API_ROOT_URL}/api/v1/public/reservations/${encodeURIComponent(reservationCode)}/release`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ pendingToken }),
    keepalive,
  }).catch(() => undefined);
}

export function useBranches() {
  return useQuery({
    queryKey: ['public-branches'],
    queryFn: fetchBranches,
    staleTime: 5 * 60_000,
  });
}

export async function fetchBookingPolicy() {
  return unwrap(await apiClient.GET('/api/v1/public/booking-policy'));
}

/** Deposit tiers for estimates; defaults until loaded (the server's depositAmountUsd stays authoritative). */
export function useDepositPolicy(): DepositTier[] {
  const { data } = useQuery({ queryKey: ['public-booking-policy'], queryFn: fetchBookingPolicy, staleTime: 5 * 60_000 });
  return data?.depositTiers ?? DEFAULT_DEPOSIT_TIERS;
}

export function useAvailability(
  slug: string | null,
  date: string,
  pax: number,
  enabled: boolean,
  refreshSession?: () => Promise<string>,
  manageToken?: string,
) {
  return useQuery({
    queryKey: ['public-availability', slug, date, pax, manageToken ?? null],
    queryFn: () => fetchAvailability(slug!, date, pax, refreshSession, manageToken),
    enabled: Boolean(slug && date && pax >= 1 && enabled),
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
}

export function useManageDetail(token: string | undefined) {
  return useQuery({
    queryKey: ['public-manage', token],
    queryFn: () => fetchManageDetail(token!),
    enabled: Boolean(token),
    retry: false,
  });
}

export type PaymentProviderCode =
  paths['/api/v1/public/payment-providers']['get']['responses'][200]['content']['application/json']['data']['providers'][number];

/** Display switches set in the console (the all-branches map on Step 1). */
export async function fetchSiteSettings() {
  return unwrap(await apiClient.GET('/api/v1/public/site-settings'));
}

/** Deposit providers switched on in the console; Step 3 offers a choice when there are two. */
export async function fetchPaymentProviders(): Promise<PaymentProviderCode[]> {
  return unwrap(await apiClient.GET('/api/v1/public/payment-providers')).providers;
}
